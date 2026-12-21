import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";
import { CallCalendar, type DomainResult } from "./calendar.ts";
import type { ApiError, ErrorCode, ErrorDetail } from "./generated/zod/schemas.gen.ts";
import { serveStatic } from "./static.ts";
import {
  createMeetingBodySchema,
  createMeetingTypeBodySchema,
  listFreeSlotsBodySchema,
  validateBody,
} from "./validation.ts";

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  validation_error: "Запрос не прошёл проверку",
  meeting_type_not_found: "Тип встречи не найден",
  meeting_type_already_exists: "Тип встречи уже существует",
  slot_not_on_grid: "Начало слота должно быть кратно 15 минутам",
  slot_outside_schedule: "Слот не помещается в расписание",
  slot_in_past: "Слот уже начался",
  slot_outside_window: "Слот вне окна записи",
  slot_taken: "Слот уже занят",
  not_found: "Маршрут не найден",
  internal_error: "Внутренняя ошибка сервера",
};

function errorBody(code: ErrorCode, details?: ErrorDetail[]): ApiError {
  const body: ApiError = { code, message: ERROR_MESSAGES[code] };
  if (details !== undefined) body.details = details;
  return body;
}

function validationFailure(c: Context, details?: ErrorDetail[]) {
  return c.json(errorBody("validation_error", details), 400);
}

type JsonObjectResult = { ok: true; value: Record<string, unknown> } | { ok: false };

function isApplicationJson(header: string | undefined): boolean {
  if (header === undefined) return false;
  const mediaType = header.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

async function readJsonObject(c: Context): Promise<JsonObjectResult> {
  if (!isApplicationJson(c.req.header("content-type"))) return { ok: false };
  const text = await c.req.text();
  if (text.length === 0) return { ok: false };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false };
  }
  return { ok: true, value: parsed as Record<string, unknown> };
}

function jsonRoute<TInput, TOutput>(
  schema: z.ZodType<TInput>,
  handle: (input: TInput) => DomainResult<TOutput>,
) {
  return async (c: Context) => {
    const body = await readJsonObject(c);
    if (!body.ok) return validationFailure(c);
    const parsed = validateBody(schema, body.value);
    if (!parsed.ok) return validationFailure(c, parsed.details);
    const result = handle(parsed.value);
    if (!result.ok) return c.json(errorBody(result.error), 400);
    return c.json(result.value, 200);
  };
}

export interface AppOptions {
  now?: () => Date;
  frontendDistDir?: string;
}

function createApi(options: AppOptions = {}): Hono {
  const calendar = new CallCalendar({ now: options.now });
  const api = new Hono();

  api.get("/meeting-types", (c) => c.json(calendar.listMeetingTypes(), 200));

  api.post(
    "/owner/meeting-types",
    jsonRoute(createMeetingTypeBodySchema, (input) => calendar.createMeetingType(input)),
  );

  api.get("/owner/meetings", (c) => c.json(calendar.listUpcomingMeetings(), 200));

  api.get("/days", (c) => c.json(calendar.listBookingDays(), 200));

  api.post(
    "/slots",
    jsonRoute(listFreeSlotsBodySchema, (input) => calendar.listFreeSlots(input)),
  );

  api.post(
    "/meetings",
    jsonRoute(createMeetingBodySchema, (input) => calendar.createMeeting(input)),
  );

  api.get("/health", (c) => c.json({ status: "ok" }, 200));

  return api;
}

function isApiPath(path: string): boolean {
  return path === "/api" || path.startsWith("/api/");
}

export function createApp(options: AppOptions = {}): Hono {
  const app = new Hono();
  app.notFound(async (c) => {
    if (isApiPath(c.req.path)) return c.json(errorBody("not_found"), 404);
    const frontendDistDir = options.frontendDistDir ?? process.env.FRONTEND_DIST_DIR;
    if (frontendDistDir !== undefined && frontendDistDir.length > 0) {
      const response = await serveStatic(c, frontendDistDir);
      if (response !== null) return response;
    }
    return c.text("404 Not Found", 404);
  });
  app.onError((error, c) => {
    if (!isApiPath(c.req.path)) {
      if (error instanceof HTTPException) {
        const response = error.getResponse();
        return c.newResponse(response.body, response);
      }
      console.error(error);
      return c.text("Internal Server Error", 500);
    }
    return c.json(errorBody("internal_error"), 500);
  });
  app.route("/api", createApi(options));
  return app;
}
