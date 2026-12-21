import { randomUUID } from "node:crypto";
import type {
  CreateMeetingRequest,
  CreateMeetingTypeRequest,
  ErrorCode,
  ListFreeSlotsRequest,
  Meeting,
  MeetingType,
} from "./generated/zod/schemas.gen.ts";
import { CalendarStorage } from "./storage.ts";

const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const SLOT_STEP_MINUTES = 15;
const SCHEDULE_START_MINUTES = 9 * 60;
const SCHEDULE_END_MINUTES = 18 * 60;
const BOOKING_WINDOW_DAYS = 14;
export const MOSCOW_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):00\+03:00$/u;

export type DomainResult<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

export interface CallCalendarOptions {
  /** Server clock; defaults to the real time. */
  now?: () => Date;
}

export class CallCalendar {
  readonly #storage: CalendarStorage;
  readonly #now: () => Date;

  constructor(options: CallCalendarOptions = {}) {
    this.#storage = new CalendarStorage();
    this.#now = options.now ?? (() => new Date());
  }

  listMeetingTypes(): MeetingType[] {
    return this.#storage.listMeetingTypes();
  }

  createMeetingType(input: CreateMeetingTypeRequest): DomainResult<MeetingType> {
    if (this.#storage.hasMeetingType(input.name, input.durationMinutes)) {
      return { ok: false, error: "meeting_type_already_exists" };
    }

    const meetingType: MeetingType = {
      id: randomUUID(),
      name: input.name,
      description: input.description,
      durationMinutes: input.durationMinutes,
    };
    this.#storage.addMeetingType(meetingType);
    return { ok: true, value: meetingType };
  }

  listBookingDays(): string[] {
    const today = moscowDate(this.#now().getTime());
    return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, index) => addDays(today, index));
  }

  listFreeSlots(input: ListFreeSlotsRequest): DomainResult<string[]> {
    const meetingType = this.#storage.findMeetingType(input.meetingTypeId);
    if (meetingType === undefined) {
      return { ok: false, error: "meeting_type_not_found" };
    }

    const nowMs = this.#now().getTime();
    if (!isInBookingWindow(input.date, nowMs)) {
      return { ok: true, value: [] };
    }

    const meetings = this.#storage.listMeetings();
    const slots: string[] = [];
    for (
      let minutes = SCHEDULE_START_MINUTES;
      minutes < SCHEDULE_END_MINUTES;
      minutes += SLOT_STEP_MINUTES
    ) {
      if (minutes + meetingType.durationMinutes > SCHEDULE_END_MINUTES) {
        continue;
      }
      const startMs = moscowDateTimeToMs(input.date, minutes);
      if (startMs <= nowMs) {
        continue;
      }
      if (meetings.some((meeting) => overlaps(startMs, meetingType.durationMinutes, meeting))) {
        continue;
      }
      slots.push(`${input.date}T${formatMinutes(minutes)}:00+03:00`);
    }
    return { ok: true, value: slots };
  }

  createMeeting(input: CreateMeetingRequest): DomainResult<Meeting> {
    const meetingType = this.#storage.findMeetingType(input.meetingTypeId);
    if (meetingType === undefined) {
      return { ok: false, error: "meeting_type_not_found" };
    }

    const start = parseStartsAt(input.startsAt);
    if (start.minutesOfDay % SLOT_STEP_MINUTES !== 0) {
      return { ok: false, error: "slot_not_on_grid" };
    }
    if (
      start.minutesOfDay < SCHEDULE_START_MINUTES ||
      start.minutesOfDay + meetingType.durationMinutes > SCHEDULE_END_MINUTES
    ) {
      return { ok: false, error: "slot_outside_schedule" };
    }

    const nowMs = this.#now().getTime();
    if (start.ms <= nowMs) {
      return { ok: false, error: "slot_in_past" };
    }
    if (!isInBookingWindow(start.date, nowMs)) {
      return { ok: false, error: "slot_outside_window" };
    }

    // The occupancy check and the insert run synchronously without yielding,
    // so no other request can take the slot in between.
    const meetings = this.#storage.listMeetings();
    if (meetings.some((meeting) => overlaps(start.ms, meetingType.durationMinutes, meeting))) {
      return { ok: false, error: "slot_taken" };
    }

    const meeting: Meeting = {
      id: randomUUID(),
      meetingType,
      startsAt: input.startsAt,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
    };
    this.#storage.addMeeting(meeting);
    return { ok: true, value: meeting };
  }

  listUpcomingMeetings(): Meeting[] {
    const nowMs = this.#now().getTime();
    return this.#storage
      .listMeetings()
      .filter((meeting) => parseStartsAt(meeting.startsAt).ms > nowMs)
      .sort((left, right) => parseStartsAt(left.startsAt).ms - parseStartsAt(right.startsAt).ms);
  }
}

function overlaps(startMs: number, durationMinutes: number, meeting: Meeting): boolean {
  const meetingStartMs = parseStartsAt(meeting.startsAt).ms;
  const meetingEndMs = meetingStartMs + meeting.meetingType.durationMinutes * MINUTE_MS;
  const slotEndMs = startMs + durationMinutes * MINUTE_MS;
  return startMs < meetingEndMs && meetingStartMs < slotEndMs;
}

interface ParsedStartsAt {
  ms: number;
  date: string;
  minutesOfDay: number;
}

function parseStartsAt(startsAt: string): ParsedStartsAt {
  const match = MOSCOW_DATE_TIME_PATTERN.exec(startsAt);
  if (match === null) {
    throw new Error(`Invalid Moscow date-time: ${startsAt}`);
  }
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const minutesOfDay = Number(match[4]) * 60 + Number(match[5]);
  return {
    ms: moscowDateTimeToMs(date, minutesOfDay),
    date,
    minutesOfDay,
  };
}

function moscowDate(instantMs: number): string {
  const shifted = new Date(instantMs + MOSCOW_OFFSET_MS);
  return formatDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function addDays(date: string, days: number): string {
  const { year, month, day } = parseDate(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function parseDate(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function formatDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function moscowDateTimeToMs(date: string, minutes: number): number {
  const { year, month, day } = parseDate(date);
  const moscowMidnightMs = Date.UTC(year, month - 1, day);
  return moscowMidnightMs + minutes * MINUTE_MS - MOSCOW_OFFSET_MS;
}

function isInBookingWindow(date: string, nowMs: number): boolean {
  const today = moscowDate(nowMs);
  const lastDay = addDays(today, BOOKING_WINDOW_DAYS - 1);
  return date >= today && date <= lastDay;
}
