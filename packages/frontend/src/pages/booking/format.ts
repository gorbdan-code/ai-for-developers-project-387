const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function parseDate(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

export function formatDayButton(date: string): string {
  const { year, month, day } = parseDate(date);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${day} ${MONTHS_GENITIVE[month - 1]}`;
}

export function formatDateLong(date: string): string {
  const { year, month, day } = parseDate(date);
  return `${day} ${MONTHS_GENITIVE[month - 1]} ${year}`;
}

export function formatTime(startsAt: string): string {
  return startsAt.slice(11, 16);
}

export const SLOT_TIMES: readonly string[] = Array.from({ length: 36 }, (_, index) => {
  const totalMinutes = 9 * 60 + index * 15;
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
});
