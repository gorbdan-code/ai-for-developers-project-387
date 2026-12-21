import type { ApiError, ErrorCode } from "./generated";

const ERROR_CODES: readonly ErrorCode[] = [
  "validation_error",
  "meeting_type_not_found",
  "meeting_type_already_exists",
  "slot_not_on_grid",
  "slot_outside_schedule",
  "slot_in_past",
  "slot_outside_window",
  "slot_taken",
  "not_found",
  "internal_error",
];

const CODES_NOT_TRIGGERED_BY_UI: ReadonlySet<ErrorCode> = new Set([
  "meeting_type_not_found",
  "slot_not_on_grid",
  "slot_outside_schedule",
  "slot_outside_window",
]);

export type ApiFailure =
  | { kind: "api"; error: ApiError }
  | { kind: "generic"; status: number | undefined };

function isErrorDetail(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const detail = value as Record<string, unknown>;
  return typeof detail.field === "string" && typeof detail.message === "string";
}

export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.code !== "string" || !ERROR_CODES.includes(candidate.code as ErrorCode)) {
    return false;
  }
  if (typeof candidate.message !== "string") {
    return false;
  }
  if (
    candidate.details !== undefined &&
    (!Array.isArray(candidate.details) || !candidate.details.every(isErrorDetail))
  ) {
    return false;
  }
  return true;
}

export function classifyApiFailure(error: unknown, response: Response | undefined): ApiFailure {
  if (response?.status === 400 && isApiError(error)) {
    return { kind: "api", error };
  }
  return { kind: "generic", status: response?.status };
}

export function getHandledApiError(
  error: unknown,
  response: Response | undefined,
  handledCodes: readonly ErrorCode[],
): ApiError | null {
  const failure = classifyApiFailure(error, response);
  if (failure.kind === "generic") {
    return null;
  }
  if (CODES_NOT_TRIGGERED_BY_UI.has(failure.error.code)) {
    return null;
  }
  return handledCodes.includes(failure.error.code) ? failure.error : null;
}
