import { z } from "zod";
import {
  createMeetingRequestSchema,
  createMeetingTypeRequestSchema,
  listFreeSlotsRequestSchema,
} from "./generated/zod/schemas.gen.ts";
import type { ErrorDetail } from "./generated/zod/schemas.gen.ts";
import { MOSCOW_DATE_TIME_PATTERN } from "./calendar.ts";

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function isCalendarValidStartsAt(value: string): boolean {
  const match = MOSCOW_DATE_TIME_PATTERN.exec(value);
  if (match === null) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (month < 1 || month > 12) return false;
  const maxDay = month === 2 ? (isLeapYear(year) ? 29 : 28) : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return false;
  if (hour > 23 || minute > 59) return false;
  return true;
}

// The zod emitter does not carry @multipleOf, so the seam adds the 15-minute step.
export const createMeetingTypeBodySchema = createMeetingTypeRequestSchema.extend({
  durationMinutes: createMeetingTypeRequestSchema.shape.durationMinutes.multipleOf(15),
});

export const listFreeSlotsBodySchema = listFreeSlotsRequestSchema;

// The template checks only the shape; this seam rejects calendar-invalid instants.
export const createMeetingBodySchema = createMeetingRequestSchema.extend({
  startsAt: createMeetingRequestSchema.shape.startsAt.superRefine((value, context) => {
    if (!isCalendarValidStartsAt(value)) {
      context.addIssue({
        code: "custom",
        message: "Несуществующая дата или время",
      });
    }
  }),
});

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; details: ErrorDetail[] };

export function validateBody<T>(schema: z.ZodType<T>, body: unknown): ValidationResult<T> {
  const result = schema.safeParse(body);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, details: issuesToDetails(result.error.issues) };
}

function issuesToDetails(issues: readonly z.core.$ZodIssue[]): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  for (const issue of issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) {
        details.push({ field: key, message: "Лишнее поле" });
      }
      continue;
    }
    if (issue.path.length === 0) continue;
    details.push({
      field: issue.path.map(String).join("."),
      message: issueMessage(issue),
    });
  }
  return details;
}

function issueMessage(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return "Некорректное значение или отсутствующее поле";
    case "too_small":
      return issue.origin === "string"
        ? `Минимум ${String(issue.minimum)} символов`
        : `Минимум ${String(issue.minimum)}`;
    case "too_big":
      return issue.origin === "string"
        ? `Максимум ${String(issue.maximum)} символов`
        : `Максимум ${String(issue.maximum)}`;
    case "invalid_format":
      return "Неверный формат";
    case "not_multiple_of":
      return `Значение должно быть кратно ${String(issue.divisor)}`;
    case "unrecognized_keys":
      return "Лишнее поле";
    case "custom":
      return issue.message.length > 0 ? issue.message : "Некорректное значение";
    default:
      return "Некорректное значение";
  }
}
