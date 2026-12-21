import { describe, expect, it } from "vitest";
import { CallCalendar } from "./calendar.ts";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NOW = new Date("2026-12-15T12:00:00+03:00");

function calendarAt(now: Date = NOW): CallCalendar {
  return new CallCalendar({ now: () => now });
}

function addMeetingType(calendar: CallCalendar, durationMinutes = 30) {
  const result = calendar.createMeetingType({
    name: `Тип на ${durationMinutes} минут`,
    description: "Описание типа",
    durationMinutes,
  });
  if (!result.ok) throw new Error(`failed to create meeting type: ${result.error}`);
  return result.value;
}

function book(calendar: CallCalendar, meetingTypeId: string, startsAt: string) {
  return calendar.createMeeting({
    meetingTypeId,
    startsAt,
    guestName: "Иван Петров",
    guestEmail: "ivan@example.com",
  });
}

function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(`expected ok result, got ${result.error}`);
  return result.value;
}

describe("meeting types", () => {
  it("starts with an empty storage", () => {
    const calendar = calendarAt();

    expect(calendar.listMeetingTypes()).toEqual([]);
    expect(calendar.listUpcomingMeetings()).toEqual([]);
  });

  it("creates meeting types in creation order with server UUID v4 ids", () => {
    const calendar = calendarAt();

    const first = calendar.createMeetingType({
      name: "Знакомство",
      description: "Короткий созвон",
      durationMinutes: 30,
    });
    const second = calendar.createMeetingType({
      name: "Разбор",
      description: "Подробный разбор задачи",
      durationMinutes: 60,
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value).toMatchObject({
      name: "Знакомство",
      description: "Короткий созвон",
      durationMinutes: 30,
    });
    expect(first.value.id).toMatch(UUID_V4);
    expect(second.value.id).toMatch(UUID_V4);
    expect(second.value.id).not.toBe(first.value.id);
    expect(calendar.listMeetingTypes()).toEqual([first.value, second.value]);
  });

  it("rejects a duplicate of the name and duration pair without details", () => {
    const calendar = calendarAt();
    calendar.createMeetingType({
      name: "Знакомство",
      description: "Короткий созвон",
      durationMinutes: 30,
    });

    const duplicate = calendar.createMeetingType({
      name: "Знакомство",
      description: "Другое описание",
      durationMinutes: 30,
    });

    expect(duplicate).toEqual({ ok: false, error: "meeting_type_already_exists" });
    expect(calendar.listMeetingTypes()).toHaveLength(1);
  });

  it("compares names case-sensitively without Unicode normalization", () => {
    const calendar = calendarAt();
    const base = { description: "Описание", durationMinutes: 30 };
    calendar.createMeetingType({ ...base, name: "Café" });

    expect(calendar.createMeetingType({ ...base, name: "café" }).ok).toBe(true);
    expect(calendar.createMeetingType({ ...base, name: "Cafe\u0301" }).ok).toBe(true);

    const duplicate = calendar.createMeetingType({ ...base, name: "Café" });
    expect(duplicate).toEqual({ ok: false, error: "meeting_type_already_exists" });
  });

  it("treats the same name with a different duration as another type", () => {
    const calendar = calendarAt();
    const base = { name: "Знакомство", description: "Короткий созвон" };
    calendar.createMeetingType({ ...base, durationMinutes: 30 });

    const otherDuration = calendar.createMeetingType({ ...base, durationMinutes: 45 });

    expect(otherDuration.ok).toBe(true);
    expect(calendar.listMeetingTypes()).toHaveLength(2);
  });
});

describe("booking days", () => {
  it("lists 14 Moscow days from today in ascending order", () => {
    const calendar = calendarAt();

    expect(calendar.listBookingDays()).toEqual([
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
    ]);
  });

  it("uses the Moscow calendar day even when UTC is still on the previous day", () => {
    const calendar = calendarAt(new Date("2026-12-15T22:30:00Z"));

    expect(calendar.listBookingDays().slice(0, 2)).toEqual(["2026-12-16", "2026-12-17"]);
  });
});

describe("free slots", () => {
  it("returns 35 starts from 09:00 to 17:30 for a 30 minute type", () => {
    const calendar = calendarAt();
    const meetingType = addMeetingType(calendar, 30);

    const result = calendar.listFreeSlots({
      meetingTypeId: meetingType.id,
      date: "2026-12-21",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(35);
    expect(result.value[0]).toBe("2026-12-21T09:00:00+03:00");
    expect(result.value[1]).toBe("2026-12-21T09:15:00+03:00");
    expect(result.value.at(-1)).toBe("2026-12-21T17:30:00+03:00");
  });

  it("fits the slot inside the schedule with inclusive boundaries", () => {
    const calendar = calendarAt();

    const type15 = addMeetingType(calendar, 15);
    const type45 = addMeetingType(calendar, 45);

    const slots15 = calendar.listFreeSlots({
      meetingTypeId: type15.id,
      date: "2026-12-21",
    });
    const slots45 = calendar.listFreeSlots({
      meetingTypeId: type45.id,
      date: "2026-12-21",
    });

    expect(slots15.ok && slots15.value).toHaveLength(36);
    expect(slots15.ok && slots15.value.at(-1)).toBe("2026-12-21T17:45:00+03:00");
    expect(slots45.ok && slots45.value.at(-1)).toBe("2026-12-21T17:15:00+03:00");
  });

  it("includes today+13 and returns [] outside the booking window", () => {
    const calendar = calendarAt();
    const meetingType = addMeetingType(calendar);

    const lastDay = calendar.listFreeSlots({
      meetingTypeId: meetingType.id,
      date: "2026-12-28",
    });
    const dayAfter = calendar.listFreeSlots({
      meetingTypeId: meetingType.id,
      date: "2026-12-29",
    });
    const pastDay = calendar.listFreeSlots({
      meetingTypeId: meetingType.id,
      date: "2026-12-14",
    });

    expect(lastDay.ok && lastDay.value).toHaveLength(35);
    expect(dayAfter).toEqual({ ok: true, value: [] });
    expect(pastDay).toEqual({ ok: true, value: [] });
  });

  it("excludes starts that are already in the past or equal to now", () => {
    const calendar = calendarAt(new Date("2026-12-15T12:00:00+03:00"));
    const meetingType = addMeetingType(calendar);

    const result = calendar.listFreeSlots({
      meetingTypeId: meetingType.id,
      date: "2026-12-15",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]).toBe("2026-12-15T12:15:00+03:00");
    expect(result.value).not.toContain("2026-12-15T12:00:00+03:00");
    expect(result.value).not.toContain("2026-12-15T11:45:00+03:00");
    expect(result.value.at(-1)).toBe("2026-12-15T17:30:00+03:00");
  });

  it("rejects an unknown meeting type", () => {
    const calendar = calendarAt();

    const result = calendar.listFreeSlots({
      meetingTypeId: "00000000-0000-4000-8000-000000000000",
      date: "2026-12-21",
    });

    expect(result).toEqual({ ok: false, error: "meeting_type_not_found" });
  });
});

describe("booking a meeting", () => {
  it("creates a meeting with a nested meeting type and a server UUID v4 id", () => {
    const calendar = calendarAt();
    const meetingType = addMeetingType(calendar);

    const result = book(calendar, meetingType.id, "2026-12-21T10:00:00+03:00");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      meetingType,
      startsAt: "2026-12-21T10:00:00+03:00",
      guestName: "Иван Петров",
      guestEmail: "ivan@example.com",
    });
    expect(result.value.id).toMatch(UUID_V4);
    expect(calendar.listUpcomingMeetings()).toEqual([result.value]);
  });

  it("checks conditions in the contract order and returns the first failed code", () => {
    const calendar = calendarAt(new Date("2026-12-15T12:00:00+03:00"));
    const meetingType = addMeetingType(calendar);

    expect(
      book(calendar, "00000000-0000-4000-8000-000000000000", "2026-12-21T10:11:00+03:00"),
    ).toEqual({ ok: false, error: "meeting_type_not_found" });
    expect(book(calendar, meetingType.id, "2026-12-21T10:11:00+03:00")).toEqual({
      ok: false,
      error: "slot_not_on_grid",
    });
    expect(book(calendar, meetingType.id, "2026-12-21T08:31:00+03:00")).toEqual({
      ok: false,
      error: "slot_not_on_grid",
    });
    expect(book(calendar, meetingType.id, "2026-12-21T08:30:00+03:00")).toEqual({
      ok: false,
      error: "slot_outside_schedule",
    });
    expect(book(calendar, meetingType.id, "2026-12-14T08:30:00+03:00")).toEqual({
      ok: false,
      error: "slot_outside_schedule",
    });
    expect(book(calendar, meetingType.id, "2026-12-15T12:00:00+03:00")).toEqual({
      ok: false,
      error: "slot_in_past",
    });
    expect(book(calendar, meetingType.id, "2026-12-14T10:00:00+03:00")).toEqual({
      ok: false,
      error: "slot_in_past",
    });
    expect(book(calendar, meetingType.id, "2026-12-29T10:00:00+03:00")).toEqual({
      ok: false,
      error: "slot_outside_window",
    });
  });

  it("rejects a 30 minute slot at 17:45 and accepts it at 17:30", () => {
    const calendar = calendarAt();
    const meetingType = addMeetingType(calendar, 30);

    expect(book(calendar, meetingType.id, "2026-12-21T17:45:00+03:00")).toEqual({
      ok: false,
      error: "slot_outside_schedule",
    });
    expect(book(calendar, meetingType.id, "2026-12-21T17:30:00+03:00").ok).toBe(true);
  });

  it("closes matching starts for any type and keeps 10:30 free after 10:00-10:30", () => {
    const calendar = calendarAt();
    const type30 = addMeetingType(calendar, 30);
    const type60 = addMeetingType(calendar, 60);
    const booked = book(calendar, type30.id, "2026-12-21T10:00:00+03:00");
    expect(booked.ok).toBe(true);

    const slots = calendar.listFreeSlots({
      meetingTypeId: type30.id,
      date: "2026-12-21",
    });
    expect(slots.ok).toBe(true);
    if (!slots.ok) return;
    expect(slots.value).toHaveLength(32);
    expect(slots.value).not.toContain("2026-12-21T09:45:00+03:00");
    expect(slots.value).not.toContain("2026-12-21T10:00:00+03:00");
    expect(slots.value).not.toContain("2026-12-21T10:15:00+03:00");
    expect(slots.value).toContain("2026-12-21T09:30:00+03:00");
    expect(slots.value).toContain("2026-12-21T10:30:00+03:00");

    expect(book(calendar, type60.id, "2026-12-21T10:15:00+03:00")).toEqual({
      ok: false,
      error: "slot_taken",
    });
    expect(book(calendar, type60.id, "2026-12-21T10:30:00+03:00").ok).toBe(true);
  });

  it("accepts a slot later today", () => {
    const calendar = calendarAt(new Date("2026-12-15T12:00:00+03:00"));
    const meetingType = addMeetingType(calendar, 30);

    const result = book(calendar, meetingType.id, "2026-12-15T12:15:00+03:00");

    expect(unwrap(result).startsAt).toBe("2026-12-15T12:15:00+03:00");
  });

  it("rejects a second booking of an overlapping slot as slot_taken", () => {
    const calendar = calendarAt();
    const meetingType = addMeetingType(calendar);
    expect(book(calendar, meetingType.id, "2026-12-21T10:00:00+03:00").ok).toBe(true);

    const conflict = book(calendar, meetingType.id, "2026-12-21T10:15:00+03:00");
    const repeat = book(calendar, meetingType.id, "2026-12-21T10:00:00+03:00");

    expect(conflict).toEqual({ ok: false, error: "slot_taken" });
    expect(repeat).toEqual({ ok: false, error: "slot_taken" });
    expect(calendar.listUpcomingMeetings()).toHaveLength(1);
  });
});

describe("upcoming meetings", () => {
  it("lists meetings with startsAt > now sorted by ascending startsAt", () => {
    let now = new Date("2026-12-15T12:00:00+03:00");
    const calendar = new CallCalendar({ now: () => now });
    const meetingType = addMeetingType(calendar);
    const laterMeeting = unwrap(book(calendar, meetingType.id, "2026-12-21T10:00:00+03:00"));
    const soonerMeeting = unwrap(book(calendar, meetingType.id, "2026-12-16T09:00:00+03:00"));
    const todayMeeting = unwrap(book(calendar, meetingType.id, "2026-12-15T15:00:00+03:00"));

    expect(calendar.listUpcomingMeetings()).toEqual([todayMeeting, soonerMeeting, laterMeeting]);

    now = new Date("2026-12-15T15:00:00+03:00");
    expect(calendar.listUpcomingMeetings()).toEqual([soonerMeeting, laterMeeting]);

    now = new Date("2026-12-16T09:15:00+03:00");
    expect(calendar.listUpcomingMeetings()).toEqual([laterMeeting]);
  });
});
