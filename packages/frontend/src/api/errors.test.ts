import { describe, expect, it } from "vitest";
import type { ApiError, ErrorCode } from "./generated";
import { classifyApiFailure, getHandledApiError, isApiError } from "./errors";

const responseWithStatus = (status: number) => ({ status }) as Response;

const apiError: ApiError = {
  code: "validation_error",
  message: "Запрос не прошёл проверку",
  details: [{ field: "guestName", message: "Минимум 1 символ" }],
};

const notTriggerableCodes: ErrorCode[] = [
  "meeting_type_not_found",
  "slot_not_on_grid",
  "slot_outside_schedule",
  "slot_outside_window",
];

describe("isApiError", () => {
  it("accepts a valid ApiError body with optional details", () => {
    expect(isApiError(apiError)).toBe(true);
    expect(isApiError({ code: "slot_taken", message: "Слот уже занят" })).toBe(true);
  });

  it.each([
    ["null", null],
    ["a string", "Bad Gateway"],
    ["missing code", { message: "Слот уже занят" }],
    ["unknown code", { code: "conflict", message: "Конфликт" }],
    ["non-string message", { code: "slot_taken", message: 42 }],
    ["non-array details", { code: "validation_error", message: "Ошибка", details: "guestName" }],
    [
      "malformed details item",
      { code: "validation_error", message: "Ошибка", details: [{ field: "guestName" }] },
    ],
  ])("rejects %s", (_name, value) => {
    expect(isApiError(value)).toBe(false);
  });
});

describe("classifyApiFailure", () => {
  it("recognises a business ApiError with status 400", () => {
    expect(classifyApiFailure(apiError, responseWithStatus(400))).toEqual({
      kind: "api",
      error: apiError,
    });
  });

  it("treats a 5xx body even in ApiError shape as a generic failure", () => {
    const internalError: ApiError = { code: "internal_error", message: "Внутренняя ошибка" };
    expect(classifyApiFailure(internalError, responseWithStatus(500))).toEqual({
      kind: "generic",
      status: 500,
    });
  });

  it("treats a body that is not ApiError as a generic failure", () => {
    expect(classifyApiFailure("<html>Bad Gateway</html>", responseWithStatus(400))).toEqual({
      kind: "generic",
      status: 400,
    });
  });

  it("treats a network error without a response as a generic failure", () => {
    expect(classifyApiFailure(new TypeError("Failed to fetch"), undefined)).toEqual({
      kind: "generic",
      status: undefined,
    });
  });
});

describe("getHandledApiError", () => {
  it("returns the ApiError when its code is handled by the caller", () => {
    expect(getHandledApiError(apiError, responseWithStatus(400), ["validation_error"])).toEqual(
      apiError,
    );
  });

  it("returns null when the ApiError code is not handled by the caller", () => {
    const error: ApiError = { code: "slot_taken", message: "Слот уже занят" };
    expect(getHandledApiError(error, responseWithStatus(400), ["validation_error"])).toBeNull();
  });

  it.each(notTriggerableCodes)(
    "treats the code %s as a common error even when passed as handled",
    (code) => {
      const error: ApiError = { code, message: "Ошибка" };
      expect(getHandledApiError(error, responseWithStatus(400), [code])).toBeNull();
    },
  );

  it("returns null for 5xx and non-ApiError bodies", () => {
    const internalError: ApiError = { code: "internal_error", message: "Внутренняя ошибка" };
    expect(
      getHandledApiError(internalError, responseWithStatus(500), ["internal_error"]),
    ).toBeNull();
    expect(
      getHandledApiError("<html>Bad Gateway</html>", responseWithStatus(400), ["validation_error"]),
    ).toBeNull();
    expect(
      getHandledApiError(new TypeError("Failed to fetch"), undefined, ["slot_taken"]),
    ).toBeNull();
  });
});
