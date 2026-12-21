import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import type { ApiError, Meeting, MeetingType } from "./generated/zod/schemas.gen.ts";
import { assertValidComponent, contractRequest } from "./testing/openapi.ts";

const NOW = new Date("2026-12-15T12:00:00+03:00");
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UNKNOWN_MEETING_TYPE_ID = "00000000-0000-4000-8000-000000000000";
const MEETING_TYPE_BODY = {
  name: "Знакомство",
  description: "Короткий созвон, чтобы познакомиться и обсудить задачу",
  durationMinutes: 30,
};
const EXPECTED_DAYS = [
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
];
const EXPECTED_35_SLOTS = [
  "2026-12-21T09:00:00+03:00",
  "2026-12-21T09:15:00+03:00",
  "2026-12-21T09:30:00+03:00",
  "2026-12-21T09:45:00+03:00",
  "2026-12-21T10:00:00+03:00",
  "2026-12-21T10:15:00+03:00",
  "2026-12-21T10:30:00+03:00",
  "2026-12-21T10:45:00+03:00",
  "2026-12-21T11:00:00+03:00",
  "2026-12-21T11:15:00+03:00",
  "2026-12-21T11:30:00+03:00",
  "2026-12-21T11:45:00+03:00",
  "2026-12-21T12:00:00+03:00",
  "2026-12-21T12:15:00+03:00",
  "2026-12-21T12:30:00+03:00",
  "2026-12-21T12:45:00+03:00",
  "2026-12-21T13:00:00+03:00",
  "2026-12-21T13:15:00+03:00",
  "2026-12-21T13:30:00+03:00",
  "2026-12-21T13:45:00+03:00",
  "2026-12-21T14:00:00+03:00",
  "2026-12-21T14:15:00+03:00",
  "2026-12-21T14:30:00+03:00",
  "2026-12-21T14:45:00+03:00",
  "2026-12-21T15:00:00+03:00",
  "2026-12-21T15:15:00+03:00",
  "2026-12-21T15:30:00+03:00",
  "2026-12-21T15:45:00+03:00",
  "2026-12-21T16:00:00+03:00",
  "2026-12-21T16:15:00+03:00",
  "2026-12-21T16:30:00+03:00",
  "2026-12-21T16:45:00+03:00",
  "2026-12-21T17:00:00+03:00",
  "2026-12-21T17:15:00+03:00",
  "2026-12-21T17:30:00+03:00",
];

function appAt(now: Date | (() => Date) = NOW) {
  const clock = typeof now === "function" ? now : () => now;
  return createApp({ now: clock });
}

function jsonBody(body: unknown, headers: Record<string, string> = {}): RequestInit {
  return {
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  };
}

function meetingBody(meetingTypeId: string, overrides: Record<string, unknown> = {}) {
  return {
    meetingTypeId,
    startsAt: "2026-12-21T10:00:00+03:00",
    guestName: "Иван Петров",
    guestEmail: "ivan@example.com",
    ...overrides,
  };
}

async function createMeetingType(
  app: ReturnType<typeof appAt>,
  body: Record<string, unknown> = MEETING_TYPE_BODY,
): Promise<MeetingType> {
  const response = await contractRequest(app, "POST", "/api/owner/meeting-types", jsonBody(body));
  expect(response.status).toBe(200);
  return (await response.json()) as MeetingType;
}

async function bookMeeting(
  app: ReturnType<typeof appAt>,
  meetingTypeId: string,
  overrides: Record<string, unknown> = {},
): Promise<Meeting> {
  const response = await contractRequest(
    app,
    "POST",
    "/api/meetings",
    jsonBody(meetingBody(meetingTypeId, overrides)),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as Meeting;
}

async function expectError(
  response: Response,
  status: number,
  code: string,
  options: { details?: boolean } = {},
): Promise<ApiError> {
  expect(response.status).toBe(status);
  const body = (await response.json()) as ApiError;
  expect(body.code).toBe(code);
  expect(typeof body.message).toBe("string");
  expect(body.message.length).toBeGreaterThan(0);
  if (options.details === true) {
    expect(Array.isArray(body.details)).toBe(true);
    expect(body.details?.length).toBeGreaterThan(0);
  } else {
    expect(body).not.toHaveProperty("details");
  }
  return body;
}

async function expectValidationDetails(
  response: Response,
  expectedFields: string[],
): Promise<ApiError> {
  const body = await expectError(response, 400, "validation_error", { details: true });
  const fields = (body.details ?? []).map((detail) => detail.field);
  for (const field of expectedFields) {
    expect(fields).toContain(field);
  }
  for (const detail of body.details ?? []) {
    expect(typeof detail.field).toBe("string");
    expect(detail.field.length).toBeGreaterThan(0);
    expect(typeof detail.message).toBe("string");
    expect(detail.message.length).toBeGreaterThan(0);
  }
  return body;
}

describe("backend app", () => {
  it("responds to GET /api/health with status ok", async () => {
    const response = await contractRequest(appAt(), "GET", "/api/health");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("creates a fresh isolated app with an empty store on every createApp call", async () => {
    const first = createApp();
    const second = createApp();

    for (const app of [first, second]) {
      const typesResponse = await contractRequest(app, "GET", "/api/meeting-types");
      expect(await typesResponse.json()).toEqual([]);
      const meetingsResponse = await contractRequest(app, "GET", "/api/owner/meetings");
      expect(await meetingsResponse.json()).toEqual([]);
    }

    const created = await createMeetingType(first);
    const firstTypes = await contractRequest(first, "GET", "/api/meeting-types");
    expect(await firstTypes.json()).toEqual([created]);

    const secondTypes = await contractRequest(second, "GET", "/api/meeting-types");
    expect(await secondTypes.json()).toEqual([]);

    const secondCreated = await createMeetingType(second);
    expect(secondCreated.id).not.toBe(created.id);
  });

  it("scopes ApiError responses for unknown routes and methods to /api", async () => {
    const app = appAt();

    for (const [method, path] of [
      ["GET", "/api/unknown"],
      ["GET", "/api/meetings"],
    ]) {
      const response = await app.request(path, { method });
      expect(response.status).toBe(404);
      const body = (await response.json()) as ApiError;
      expect(body.code).toBe("not_found");
      expect(body).not.toHaveProperty("details");
    }

    for (const [method, path] of [
      ["GET", "/unknown"],
      ["POST", "/unknown"],
      ["POST", "/health"],
    ]) {
      const response = await app.request(path, { method });
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toBe("404 Not Found");
    }
  });

  it("uses the default error handler outside /api", async () => {
    const app = createApp();
    app.get("/boom", () => {
      throw new Error("boom");
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await app.request("/boom");
      expect(response.status).toBe(500);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toBe("Internal Server Error");
    } finally {
      consoleError.mockRestore();
    }
  });

  it("reproduces the successful path of example 4.1", async () => {
    const app = appAt();

    const createdResponse = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody(MEETING_TYPE_BODY),
    );
    expect(createdResponse.status).toBe(200);
    const created = (await createdResponse.json()) as MeetingType;
    expect(created.id).toMatch(UUID_V4);
    expect(created).toMatchObject(MEETING_TYPE_BODY);

    const typesResponse = await contractRequest(app, "GET", "/api/meeting-types");
    expect(typesResponse.status).toBe(200);
    expect(await typesResponse.json()).toEqual([created]);

    const daysResponse = await contractRequest(app, "GET", "/api/days");
    expect(daysResponse.status).toBe(200);
    expect(await daysResponse.json()).toEqual(EXPECTED_DAYS);

    const slotsResponse = await contractRequest(
      app,
      "POST",
      "/api/slots",
      jsonBody({ meetingTypeId: created.id, date: "2026-12-21" }),
    );
    expect(slotsResponse.status).toBe(200);
    expect(await slotsResponse.json()).toEqual(EXPECTED_35_SLOTS);

    const bookingResponse = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(created.id)),
    );
    expect(bookingResponse.status).toBe(200);
    const meeting = (await bookingResponse.json()) as Meeting;
    expect(meeting.id).toMatch(UUID_V4);
    expect(meeting).toMatchObject({
      meetingType: created,
      startsAt: "2026-12-21T10:00:00+03:00",
      guestName: "Иван Петров",
      guestEmail: "ivan@example.com",
    });

    const slotsAfterResponse = await contractRequest(
      app,
      "POST",
      "/api/slots",
      jsonBody({ meetingTypeId: created.id, date: "2026-12-21" }),
    );
    expect(slotsAfterResponse.status).toBe(200);
    const slotsAfter = (await slotsAfterResponse.json()) as string[];
    expect(slotsAfter).toHaveLength(32);
    expect(slotsAfter).toEqual(
      EXPECTED_35_SLOTS.filter(
        (slot) =>
          slot !== "2026-12-21T09:45:00+03:00" &&
          slot !== "2026-12-21T10:00:00+03:00" &&
          slot !== "2026-12-21T10:15:00+03:00",
      ),
    );

    const meetingsResponse = await contractRequest(app, "GET", "/api/owner/meetings");
    expect(meetingsResponse.status).toBe(200);
    expect(await meetingsResponse.json()).toEqual([meeting]);
  });

  it("reproduces the error table of example 4.2", async () => {
    const app = appAt();
    const type = await createMeetingType(app);

    const schemaError = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody({
        meetingTypeId: type.id,
        startsAt: "2026-12-21T11:00:00+03:00",
        guestName: "",
        guestEmail: "ivan@example.com",
        phone: "+79990000000",
      }),
    );
    const schemaBody = await expectValidationDetails(schemaError, ["guestName", "phone"]);

    const notJson = await contractRequest(app, "POST", "/api/meetings", {
      headers: { "content-type": "application/json" },
      body: "{",
    });
    const notJsonBody = await expectError(notJson, 400, "validation_error");

    const missingType = await contractRequest(
      app,
      "POST",
      "/api/slots",
      jsonBody({ meetingTypeId: UNKNOWN_MEETING_TYPE_ID, date: "2026-12-21" }),
    );
    await expectError(missingType, 400, "meeting_type_not_found");

    const duplicate = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody(MEETING_TYPE_BODY),
    );
    await expectError(duplicate, 400, "meeting_type_already_exists");

    const notOnGrid = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { startsAt: "2026-12-21T10:11:00+03:00" })),
    );
    await expectError(notOnGrid, 400, "slot_not_on_grid");

    const outsideSchedule = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { startsAt: "2026-12-21T17:45:00+03:00" })),
    );
    await expectError(outsideSchedule, 400, "slot_outside_schedule");

    const inPast = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { startsAt: "2026-12-15T10:00:00+03:00" })),
    );
    await expectError(inPast, 400, "slot_in_past");

    const outsideWindow = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { startsAt: "2026-12-29T10:00:00+03:00" })),
    );
    await expectError(outsideWindow, 400, "slot_outside_window");

    await bookMeeting(app, type.id);

    const taken = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { startsAt: "2026-12-21T10:00:00+03:00" })),
    );
    await expectError(taken, 400, "slot_taken");

    const unknownRoute = await app.request("/api/unknown");
    expect(unknownRoute.status).toBe(404);
    const unknownRouteBody = (await unknownRoute.json()) as ApiError;
    expect(unknownRouteBody.code).toBe("not_found");
    expect(unknownRouteBody).not.toHaveProperty("details");
    assertValidComponent("ApiError", unknownRouteBody);

    const unknownMethod = await app.request("/api/meetings");
    expect(unknownMethod.status).toBe(404);
    const unknownMethodBody = (await unknownMethod.json()) as ApiError;
    expect(unknownMethodBody.code).toBe("not_found");
    expect(unknownMethodBody).not.toHaveProperty("details");
    assertValidComponent("ApiError", unknownMethodBody);

    const failingApp = createApp({
      now: () => {
        throw new Error("clock failure");
      },
    });
    const internal = await failingApp.request("/api/days");
    expect(internal.status).toBeGreaterThanOrEqual(500);
    expect(internal.status).toBeLessThan(600);
    const internalBody = (await internal.json()) as ApiError;
    expect(internalBody.code).toBe("internal_error");
    expect(internalBody).not.toHaveProperty("details");
    assertValidComponent("ApiError", internalBody);

    expect(schemaBody.details?.some((detail) => detail.field === "phone")).toBe(true);
    expect(notJsonBody.code).toBe("validation_error");
  });

  it("rejects non-application/json media types, missing bodies and non-object JSON without details", async () => {
    const app = appAt();
    const validBody = JSON.stringify(meetingBody(UNKNOWN_MEETING_TYPE_ID));

    const missingBody = await contractRequest(app, "POST", "/api/meetings");
    await expectError(missingBody, 400, "validation_error");

    const noContentType = await contractRequest(app, "POST", "/api/meetings", {
      body: validBody,
    });
    await expectError(noContentType, 400, "validation_error");

    const textPlain = await contractRequest(app, "POST", "/api/meetings", {
      headers: { "content-type": "text/plain" },
      body: validBody,
    });
    await expectError(textPlain, 400, "validation_error");

    const vendorJson = await contractRequest(app, "POST", "/api/meetings", {
      headers: { "content-type": "application/json-patch+json" },
      body: validBody,
    });
    await expectError(vendorJson, 400, "validation_error");

    const emptyBody = await contractRequest(app, "POST", "/api/meetings", {
      headers: { "content-type": "application/json" },
      body: "",
    });
    await expectError(emptyBody, 400, "validation_error");

    for (const nonObject of [[], null, "text", 42, true]) {
      const response = await contractRequest(app, "POST", "/api/meetings", jsonBody(nonObject));
      await expectError(response, 400, "validation_error");
    }
  });

  it("accepts application/json with media type parameters", async () => {
    const app = appAt();
    const response = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody(MEETING_TYPE_BODY, { "content-type": "application/json; charset=utf-8" }),
    );
    expect(response.status).toBe(200);
  });

  it("applies the manual seams for duration multipleOf 15 and calendar-valid startsAt", async () => {
    const app = appAt();
    const type = await createMeetingType(app);

    const duration16 = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody({ ...MEETING_TYPE_BODY, name: "Другой тип", durationMinutes: 16 }),
    );
    await expectValidationDetails(duration16, ["durationMinutes"]);

    for (const startsAt of [
      "2026-02-30T10:00:00+03:00",
      "2026-01-01T25:00:00+03:00",
      "2026-02-29T10:00:00+03:00",
    ]) {
      const response = await contractRequest(
        app,
        "POST",
        "/api/meetings",
        jsonBody(meetingBody(type.id, { startsAt })),
      );
      await expectValidationDetails(response, ["startsAt"]);
    }

    const invalidDate = await contractRequest(
      app,
      "POST",
      "/api/slots",
      jsonBody({ meetingTypeId: type.id, date: "2026-02-30" }),
    );
    await expectValidationDetails(invalidDate, ["date"]);
  });

  it("reports one detail per extra field key", async () => {
    const app = appAt();
    const type = await createMeetingType(app);

    const response = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody({
        ...meetingBody(type.id),
        phone: "+79990000000",
        company: "Example",
      }),
    );
    const body = await expectValidationDetails(response, ["phone", "company"]);
    expect(body.details?.filter((detail) => detail.field === "phone")).toHaveLength(1);
    expect(body.details?.filter((detail) => detail.field === "company")).toHaveLength(1);
    expect(body.details?.map((detail) => detail.field).sort()).toEqual(["company", "phone"]);
  });

  it("counts string lengths in Unicode code points", async () => {
    const app = appAt();
    const astralName = "😀".repeat(100);

    const accepted = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody({ ...MEETING_TYPE_BODY, name: astralName }),
    );
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({ name: astralName });

    const rejected = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody({ ...MEETING_TYPE_BODY, name: "😀".repeat(101) }),
    );
    await expectValidationDetails(rejected, ["name"]);

    const type = await createMeetingType(app, {
      ...MEETING_TYPE_BODY,
      name: "Другой тип",
    });
    const acceptedGuest = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { guestName: "😀".repeat(100) })),
    );
    expect(acceptedGuest.status).toBe(200);
    expect(await acceptedGuest.json()).toMatchObject({ guestName: "😀".repeat(100) });

    const rejectedGuest = await contractRequest(
      app,
      "POST",
      "/api/meetings",
      jsonBody(meetingBody(type.id, { guestName: "😀".repeat(101) })),
    );
    await expectValidationDetails(rejectedGuest, ["guestName"]);
  });

  it("reports all schema violations from one safeParse", async () => {
    const app = appAt();

    const meetingResponse = await contractRequest(app, "POST", "/api/meetings", jsonBody({}));
    const meetingError = await expectValidationDetails(meetingResponse, [
      "meetingTypeId",
      "startsAt",
      "guestName",
      "guestEmail",
    ]);
    expect(new Set(meetingError.details?.map((detail) => detail.field))).toEqual(
      new Set(["meetingTypeId", "startsAt", "guestName", "guestEmail"]),
    );

    const typeResponse = await contractRequest(
      app,
      "POST",
      "/api/owner/meeting-types",
      jsonBody({ name: "", description: "", durationMinutes: 16 }),
    );
    const typeError = await expectValidationDetails(typeResponse, [
      "name",
      "description",
      "durationMinutes",
    ]);
    expect(new Set(typeError.details?.map((detail) => detail.field))).toEqual(
      new Set(["name", "description", "durationMinutes"]),
    );
  });

  it("checks createMeeting conditions in the 2.5 order and returns the first failure", async () => {
    const app = appAt();
    const type = await createMeetingType(app);
    await bookMeeting(app, type.id);

    const cases: Array<{ body: unknown; code: string }> = [
      {
        body: {
          meetingTypeId: UNKNOWN_MEETING_TYPE_ID,
          startsAt: "2026-12-21T10:11:00+03:00",
          guestName: "Иван",
          guestEmail: "not-an-email",
        },
        code: "validation_error",
      },
      {
        body: meetingBody(UNKNOWN_MEETING_TYPE_ID, {
          startsAt: "2026-12-21T10:11:00+03:00",
        }),
        code: "meeting_type_not_found",
      },
      {
        body: meetingBody(type.id, { startsAt: "2026-12-21T08:31:00+03:00" }),
        code: "slot_not_on_grid",
      },
      {
        body: meetingBody(type.id, { startsAt: "2026-12-14T08:30:00+03:00" }),
        code: "slot_outside_schedule",
      },
      {
        body: meetingBody(type.id, { startsAt: "2026-12-14T10:00:00+03:00" }),
        code: "slot_in_past",
      },
      {
        body: meetingBody(type.id, { startsAt: "2026-12-29T10:00:00+03:00" }),
        code: "slot_outside_window",
      },
      {
        body: meetingBody(type.id, { startsAt: "2026-12-21T10:00:00+03:00" }),
        code: "slot_taken",
      },
    ];

    for (const testCase of cases) {
      const response = await contractRequest(app, "POST", "/api/meetings", jsonBody(testCase.body));
      if (testCase.code === "validation_error") {
        await expectError(response, 400, testCase.code, { details: true });
      } else {
        await expectError(response, 400, testCase.code);
      }
    }
  });

  it("returns 200 [] for free slots outside the booking window", async () => {
    const app = appAt();
    const type = await createMeetingType(app);

    for (const date of ["2026-12-14", "2026-12-29"]) {
      const response = await contractRequest(
        app,
        "POST",
        "/api/slots",
        jsonBody({ meetingTypeId: type.id, date }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([]);
    }
  });

  it("lists only upcoming meetings with startsAt > now sorted ascending", async () => {
    let now = new Date("2026-12-15T12:00:00+03:00");
    const app = appAt(() => now);
    const type = await createMeetingType(app);

    const later = await bookMeeting(app, type.id, {
      startsAt: "2026-12-21T10:00:00+03:00",
    });
    const sooner = await bookMeeting(app, type.id, {
      startsAt: "2026-12-16T09:00:00+03:00",
    });
    const today = await bookMeeting(app, type.id, {
      startsAt: "2026-12-15T15:00:00+03:00",
    });

    const first = await contractRequest(app, "GET", "/api/owner/meetings");
    expect(await first.json()).toEqual([today, sooner, later]);

    now = new Date("2026-12-15T15:00:00+03:00");
    const second = await contractRequest(app, "GET", "/api/owner/meetings");
    expect(await second.json()).toEqual([sooner, later]);
  });

  it("allows exactly one winner among concurrent overlapping bookings", async () => {
    const app = appAt();
    const type = await createMeetingType(app);
    const startsAtList = [
      "2026-12-21T10:00:00+03:00",
      "2026-12-21T10:15:00+03:00",
      "2026-12-21T10:15:00+03:00",
      "2026-12-21T10:00:00+03:00",
      "2026-12-21T10:15:00+03:00",
    ];

    const responses = await Promise.all(
      startsAtList.map((startsAt, index) =>
        contractRequest(
          app,
          "POST",
          "/api/meetings",
          jsonBody(
            meetingBody(type.id, {
              startsAt,
              guestName: `Гость ${index}`,
            }),
          ),
        ),
      ),
    );

    const successes = responses.filter((response) => response.status === 200);
    const failures = responses.filter((response) => response.status !== 200);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(startsAtList.length - 1);
    for (const failure of failures) {
      await expectError(failure, 400, "slot_taken");
    }

    const meetings = await contractRequest(app, "GET", "/api/owner/meetings");
    expect(await meetings.json()).toHaveLength(1);
  });
});
