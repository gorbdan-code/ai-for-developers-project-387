function pluralize(value: number, forms: readonly [string, string, string]): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 19) {
    return forms[2];
  }
  const mod10 = mod100 % 10;
  if (mod10 === 1) {
    return forms[0];
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return forms[1];
  }
  return forms[2];
}

export function formatDurationWords(durationMinutes: number): string {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  const parts: string[] = [];
  if (hours > 0) {
    parts.push(`${hours} ${pluralize(hours, ["час", "часа", "часов"])}`);
  }
  if (minutes > 0) {
    parts.push(`${minutes} ${pluralize(minutes, ["минута", "минуты", "минут"])}`);
  }
  return parts.join(" ");
}
