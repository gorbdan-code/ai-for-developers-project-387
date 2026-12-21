import type { Meeting, MeetingType } from "./generated/zod/schemas.gen.ts";

// In-memory calendar storage. The process holds all data; a new instance starts empty.
export class CalendarStorage {
  readonly #meetingTypes: MeetingType[] = [];
  readonly #meetings: Meeting[] = [];

  listMeetingTypes(): MeetingType[] {
    return [...this.#meetingTypes];
  }

  findMeetingType(id: string): MeetingType | undefined {
    return this.#meetingTypes.find((meetingType) => meetingType.id === id);
  }

  hasMeetingType(name: string, durationMinutes: number): boolean {
    return this.#meetingTypes.some(
      (meetingType) => meetingType.name === name && meetingType.durationMinutes === durationMinutes,
    );
  }

  addMeetingType(meetingType: MeetingType): void {
    this.#meetingTypes.push(meetingType);
  }

  listMeetings(): Meeting[] {
    return [...this.#meetings];
  }

  addMeeting(meeting: Meeting): void {
    this.#meetings.push(meeting);
  }
}
