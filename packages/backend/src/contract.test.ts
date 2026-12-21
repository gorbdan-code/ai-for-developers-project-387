import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import type { MeetingType } from "./generated/zod/schemas.gen.ts";
import {
  assertValidResponseBody,
  contractRequest,
  declaredPairs,
  openApiPaths,
  requestBodyIsValid,
  resetValidatedResponsePairs,
  responseValidationErrors,
  validatedResponsePairKeys,
} from "./testing/openapi.ts";
import {
  createMeetingBodySchema,
  createMeetingTypeBodySchema,
  listFreeSlotsBodySchema,
} from "./validation.ts";

const NOW = new Date("2026-12-15T12:00:00+03:00");
const UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const UNKNOWN_MEETING_TYPE_ID = "00000000-0000-4000-8000-000000000000";

function jsonBody(body: unknown): RequestInit {
  return {
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

function meetingType(overrides: Record<string, unknown> = {}) {
  return {
    name: "Знакомство",
    description: "Описание",
    durationMinutes: 30,
    ...overrides,
  };
}

function meetingBody(overrides: Record<string, unknown> = {}) {
  return {
    meetingTypeId: UUID,
    startsAt: "2026-12-21T10:00:00+03:00",
    guestName: "Иван Петров",
    guestEmail: "ivan@example.com",
    ...overrides,
  };
}

function slotsBody(overrides: Record<string, unknown> = {}) {
  return { meetingTypeId: UUID, date: "2026-12-21", ...overrides };
}

interface RequestCase {
  label: string;
  method: string;
  path: string;
  schema: { safeParse(input: unknown): { success: boolean } };
  body: unknown;
}

const VALID_254_EMAIL = `${"a".repeat(249)}@b.co`;
const VALID_255_EMAIL = `${"a".repeat(250)}@b.co`;
const FAMILY_EMOJI = "👨‍👩‍👧‍👦";
const FLAG_EMOJI = "🇷🇺";

const MEETING_TYPE_CASES: Array<[string, unknown]> = [
  ["valid", meetingType()],
  ["minimum duration 15", meetingType({ durationMinutes: 15 })],
  ["maximum duration 540", meetingType({ durationMinutes: 540 })],
  ["duration 16 not multiple of 15", meetingType({ durationMinutes: 16 })],
  ["duration 14 too small", meetingType({ durationMinutes: 14 })],
  ["duration 541 too big", meetingType({ durationMinutes: 541 })],
  ["duration 30.5 not integer", meetingType({ durationMinutes: 30.5 })],
  ["duration string", meetingType({ durationMinutes: "30" })],
  ["duration null", meetingType({ durationMinutes: null })],
  ["missing durationMinutes", { name: "Знакомство", description: "Описание" }],
  ["missing name", { description: "Описание", durationMinutes: 30 }],
  ["missing description", { name: "Знакомство", durationMinutes: 30 }],
  ["empty name", meetingType({ name: "" })],
  ["whitespace-only name", meetingType({ name: "   " })],
  ["leading space name", meetingType({ name: " Знакомство" })],
  ["trailing space name", meetingType({ name: "Знакомство " })],
  ["name number", meetingType({ name: 42 })],
  ["name null", meetingType({ name: null })],
  ["name 100 chars", meetingType({ name: "я".repeat(100) })],
  ["name 101 chars", meetingType({ name: "я".repeat(101) })],
  ["name 100 astral code points", meetingType({ name: "😀".repeat(100) })],
  ["name 101 astral code points", meetingType({ name: "😀".repeat(101) })],
  [
    "name 100 mixed astral code points",
    meetingType({ name: `${"😀".repeat(60)}${"я".repeat(40)}` }),
  ],
  [
    "name 101 mixed astral code points",
    meetingType({ name: `${"😀".repeat(60)}${"я".repeat(41)}` }),
  ],
  [
    "name 100 code points with ZWJ family",
    meetingType({ name: `${FAMILY_EMOJI.repeat(14)}${"я".repeat(2)}` }),
  ],
  [
    "name 101 code points with ZWJ family",
    meetingType({ name: `${FAMILY_EMOJI.repeat(14)}${"я".repeat(3)}` }),
  ],
  ["name 50 flags", meetingType({ name: FLAG_EMOJI.repeat(50) })],
  ["name 51 flags", meetingType({ name: FLAG_EMOJI.repeat(51) })],
  ["description 1000 chars", meetingType({ description: "я".repeat(1000) })],
  ["description 1001 chars", meetingType({ description: "я".repeat(1001) })],
  ["description 1000 astral code points", meetingType({ description: "😀".repeat(1000) })],
  ["description 1001 astral code points", meetingType({ description: "😀".repeat(1001) })],
  ["description empty", meetingType({ description: "" })],
  ["description trailing space", meetingType({ description: "Описание " })],
  ["extra field", meetingType({ extra: true })],
  ["empty object", {}],
  ["null body", null],
  ["array body", []],
];

const SLOTS_CASES: Array<[string, unknown]> = [
  ["valid", slotsBody()],
  ["date last day of month", slotsBody({ date: "2026-12-31" })],
  ["uppercase uuid", slotsBody({ meetingTypeId: UUID.toUpperCase() })],
  ["uuid v1", slotsBody({ meetingTypeId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301" })],
  ["uuid wrong variant", slotsBody({ meetingTypeId: "3f2504e0-4f89-41d3-0a0c-0305e82c3301" })],
  ["non-uuid", slotsBody({ meetingTypeId: "not-a-uuid" })],
  ["meetingTypeId number", slotsBody({ meetingTypeId: 42 })],
  ["meetingTypeId null", slotsBody({ meetingTypeId: null })],
  ["missing meetingTypeId", { date: "2026-12-21" }],
  ["missing date", { meetingTypeId: UUID }],
  ["date February 30", slotsBody({ date: "2026-02-30" })],
  ["date month 13", slotsBody({ date: "2026-13-01" })],
  ["date April 31", slotsBody({ date: "2026-04-31" })],
  ["date leap day non-leap year", slotsBody({ date: "2025-02-29" })],
  ["date leap day leap year", slotsBody({ date: "2024-02-29" })],
  ["date date-time", slotsBody({ date: "2026-12-21T10:00:00+03:00" })],
  ["date dotted", slotsBody({ date: "21.12.2026" })],
  ["date number", slotsBody({ date: 20261221 })],
  ["extra field", slotsBody({ extra: true })],
  ["empty object", {}],
  ["null body", null],
];

const MEETING_CASES: Array<[string, unknown]> = [
  ["valid", meetingBody()],
  ["valid at 09:00", meetingBody({ startsAt: "2026-12-21T09:00:00+03:00" })],
  ["valid leap day", meetingBody({ startsAt: "2024-02-29T10:00:00+03:00" })],
  ["startsAt Z offset", meetingBody({ startsAt: "2026-12-21T10:00:00Z" })],
  ["startsAt +00:00", meetingBody({ startsAt: "2026-12-21T10:00:00+00:00" })],
  ["startsAt non-zero seconds", meetingBody({ startsAt: "2026-12-21T10:00:30+03:00" })],
  ["startsAt without seconds", meetingBody({ startsAt: "2026-12-21T10:00+03:00" })],
  ["startsAt February 30", meetingBody({ startsAt: "2026-02-30T10:00:00+03:00" })],
  ["startsAt February 29 non-leap", meetingBody({ startsAt: "2026-02-29T10:00:00+03:00" })],
  ["startsAt hour 25", meetingBody({ startsAt: "2026-01-01T25:00:00+03:00" })],
  ["startsAt hour 24", meetingBody({ startsAt: "2026-12-21T24:00:00+03:00" })],
  ["startsAt minute 60", meetingBody({ startsAt: "2026-12-21T10:60:00+03:00" })],
  ["startsAt month 13", meetingBody({ startsAt: "2026-13-01T10:00:00+03:00" })],
  ["startsAt day 00", meetingBody({ startsAt: "2026-12-00T10:00:00+03:00" })],
  ["crossing midnight", meetingBody({ startsAt: "2026-12-21T00:00:00+03:00" })],
  ["startsAt number", meetingBody({ startsAt: 20261221 })],
  ["startsAt null", meetingBody({ startsAt: null })],
  ["missing startsAt", { ...meetingBody(), startsAt: undefined }],
  ["missing meetingTypeId", { ...meetingBody(), meetingTypeId: undefined }],
  ["missing guestName", { ...meetingBody(), guestName: undefined }],
  ["missing guestEmail", { ...meetingBody(), guestEmail: undefined }],
  ["guestName empty", meetingBody({ guestName: "" })],
  ["guestName leading space", meetingBody({ guestName: " Иван" })],
  ["guestName trailing space", meetingBody({ guestName: "Иван " })],
  ["guestName 100 chars", meetingBody({ guestName: "я".repeat(100) })],
  ["guestName 101 chars", meetingBody({ guestName: "я".repeat(101) })],
  ["guestName 100 astral code points", meetingBody({ guestName: "😀".repeat(100) })],
  ["guestName 101 astral code points", meetingBody({ guestName: "😀".repeat(101) })],
  [
    "guestName 100 code points with ZWJ family",
    meetingBody({ guestName: `${FAMILY_EMOJI.repeat(14)}${"я".repeat(2)}` }),
  ],
  [
    "guestName 101 code points with ZWJ family",
    meetingBody({ guestName: `${FAMILY_EMOJI.repeat(14)}${"я".repeat(3)}` }),
  ],
  ["guestName 50 flags", meetingBody({ guestName: FLAG_EMOJI.repeat(50) })],
  ["guestName 51 flags", meetingBody({ guestName: FLAG_EMOJI.repeat(51) })],
  ["guestName number", meetingBody({ guestName: 42 })],
  ["guestEmail uppercase", meetingBody({ guestEmail: "IVAN@EXAMPLE.COM" })],
  ["guestEmail Cyrillic local", meetingBody({ guestEmail: "иван@example.com" })],
  ["guestEmail Cyrillic domain", meetingBody({ guestEmail: "ivan@example.рф" })],
  ["guestEmail punycode", meetingBody({ guestEmail: "ivan@xn--e1afmkfd.xn--p1ai" })],
  ["guestEmail missing at", meetingBody({ guestEmail: "ivan.example.com" })],
  ["guestEmail short suffix", meetingBody({ guestEmail: "ivan@example.c" })],
  ["guestEmail space", meetingBody({ guestEmail: "ivan @example.com" })],
  ["guestEmail 254 chars", meetingBody({ guestEmail: VALID_254_EMAIL })],
  ["guestEmail 255 chars", meetingBody({ guestEmail: VALID_255_EMAIL })],
  ["extra field", meetingBody({ extra: true })],
  ["two extra fields", meetingBody({ phone: "1", company: "x" })],
  ["empty object", {}],
  ["null body", null],
];

const CORPUS: RequestCase[] = [
  ...MEETING_TYPE_CASES.map(([label, body]): RequestCase => ({
    label: `createMeetingType: ${label}`,
    method: "POST",
    path: "/owner/meeting-types",
    schema: createMeetingTypeBodySchema,
    body,
  })),
  ...SLOTS_CASES.map(([label, body]): RequestCase => ({
    label: `listFreeSlots: ${label}`,
    method: "POST",
    path: "/slots",
    schema: listFreeSlotsBodySchema,
    body,
  })),
  ...MEETING_CASES.map(([label, body]): RequestCase => ({
    label: `createMeeting: ${label}`,
    method: "POST",
    path: "/meetings",
    schema: createMeetingBodySchema,
    body,
  })),
];

async function exerciseAllResponses(
  app: ReturnType<typeof createApp>,
  onResponse: (pair: string) => void,
): Promise<void> {
  async function call(method: string, path: string, init?: RequestInit): Promise<Response> {
    const response = await contractRequest(app, method, `/api${path}`, init);
    onResponse(`${method.toUpperCase()} ${path} ${response.status}`);
    return response;
  }

  const createdResponse = await call("POST", "/owner/meeting-types", jsonBody(meetingType()));
  const created = (await createdResponse.json()) as MeetingType;

  await call("GET", "/meeting-types");
  await call("POST", "/owner/meeting-types", jsonBody(meetingType()));
  await call("GET", "/owner/meetings");
  await call("GET", "/days");
  await call("POST", "/slots", jsonBody(slotsBody({ meetingTypeId: created.id })));
  await call("POST", "/slots", jsonBody(slotsBody({ meetingTypeId: UNKNOWN_MEETING_TYPE_ID })));
  await call("POST", "/meetings", jsonBody(meetingBody({ meetingTypeId: created.id })));
  await call(
    "POST",
    "/meetings",
    jsonBody(meetingBody({ meetingTypeId: created.id, startsAt: "2026-12-21T10:11:00+03:00" })),
  );
  await call("GET", "/health");
}

describe("contract verification", () => {
  it("covers every declared (path, method, status) pair with contract-valid responses", async () => {
    const app = createApp({ now: () => NOW });
    const coverage = new Set<string>();

    await exerciseAllResponses(app, (pair) => coverage.add(pair));

    expect([...coverage].sort()).toEqual(declaredPairs().sort());
  });

  it("matches Hono routes with the paths and methods of the OpenAPI document", () => {
    const app = createApp();
    const actual = app.routes
      .map((route) => {
        const path = route.path.startsWith("/api") ? route.path.slice("/api".length) : route.path;
        return `${route.method.toLowerCase()} ${path}`;
      })
      .sort();
    const expected = [...openApiPaths()]
      .flatMap(([path, methods]) => [...methods].map((method) => `${method} ${path}`))
      .sort();

    expect(actual).toEqual(expected);
  });

  it("validates every response body against paths[path][method].responses[status]", async () => {
    resetValidatedResponsePairs();
    const app = createApp({ now: () => NOW });

    await exerciseAllResponses(app, () => undefined);

    expect(validatedResponsePairKeys()).toEqual(declaredPairs().sort());
  });

  it("rejects a corrupted response body and an undeclared status", async () => {
    const app = createApp();
    const response = await app.request("/api/health");
    const body = (await response.json()) as { status: string };

    expect(responseValidationErrors("GET", "/health", 200, body)).toEqual([]);
    expect(() => assertValidResponseBody("GET", "/health", 200, { status: "not-ok" })).toThrow(
      /does not match the contract/,
    );
    expect(() =>
      assertValidResponseBody("GET", "/health", 500, {
        code: "internal_error",
        message: "Внутренняя ошибка сервера",
      }),
    ).toThrow(/Undeclared status 500/);
  });

  it("agrees with Ajv on the request body corpus (zod vs OpenAPI)", () => {
    for (const testCase of CORPUS) {
      const ajvValid = requestBodyIsValid(testCase.method, testCase.path, testCase.body);
      const zodValid = testCase.schema.safeParse(testCase.body).success;

      expect(zodValid, `${testCase.label}: zod=${zodValid} ajv=${ajvValid}`).toBe(ajvValid);
    }
  });

  it("reports too_small and too_big issues for code point length violations", () => {
    const tooSmall = createMeetingTypeBodySchema.safeParse(meetingType({ name: "" }));
    expect(tooSmall.success).toBe(false);
    expect(tooSmall.error?.issues).toContainEqual(
      expect.objectContaining({ code: "too_small", origin: "string", path: ["name"], minimum: 1 }),
    );

    const tooBig = createMeetingTypeBodySchema.safeParse(meetingType({ name: "😀".repeat(101) }));
    expect(tooBig.success).toBe(false);
    expect(tooBig.error?.issues).toContainEqual(
      expect.objectContaining({ code: "too_big", origin: "string", path: ["name"], maximum: 100 }),
    );

    const meetingTooBig = createMeetingBodySchema.safeParse(
      meetingBody({ guestName: "😀".repeat(101) }),
    );
    expect(meetingTooBig.success).toBe(false);
    expect(meetingTooBig.error?.issues).toContainEqual(
      expect.objectContaining({
        code: "too_big",
        origin: "string",
        path: ["guestName"],
        maximum: 100,
      }),
    );
  });
});
