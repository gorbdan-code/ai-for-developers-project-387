import { formatMeetingInterval } from "../formatMeetingInterval";

const MOSCOW_TIME_ZONE = "Europe/Moscow";

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MOSCOW_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatMeetingTime(startsAt: string, durationMinutes: number): string {
  const parts = dateFormatter.formatToParts(new Date(startsAt));
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  return `${day} ${month} ${year}, ${formatMeetingInterval(startsAt, durationMinutes)}`;
}
