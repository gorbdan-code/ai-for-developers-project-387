import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import type { Hono } from "hono";

const addFormats = createRequire(import.meta.url)("ajv-formats") as (ajv: Ajv2020) => Ajv2020;

interface OpenApiOperation {
  operationId?: string;
  responses: Record<string, { content?: Record<string, { schema?: unknown }> }>;
  requestBody?: { content?: Record<string, { schema?: unknown }> };
}

interface OpenApiDocument {
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: { schemas: Record<string, unknown> };
}

const openapi = JSON.parse(
  readFileSync(new URL("../../openapi.json", import.meta.url), "utf8"),
) as OpenApiDocument;

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(openapi as object, "openapi.json");

const validators = new Map<string, ValidateFunction>();
const validatedResponsePairs = new Set<string>();

function escapePointer(segment: string): string {
  return segment.replaceAll("~", "~0").replaceAll("/", "~1");
}

function compileRef(ref: string): ValidateFunction {
  const cached = validators.get(ref);
  if (cached !== undefined) return cached;
  const validate = ajv.compile({ $ref: ref });
  validators.set(ref, validate);
  return validate;
}

function formatErrors(errors: ErrorObject[] | null | undefined): string[] {
  return (errors ?? []).map((error) => {
    const location = error.instancePath === "" ? "/" : error.instancePath;
    return `${location} ${error.message ?? "invalid"}`;
  });
}

export function responseValidationErrors(
  method: string,
  path: string,
  status: number,
  body: unknown,
): string[] {
  const normalizedMethod = method.toLowerCase();
  const operation = openapi.paths[path]?.[normalizedMethod];
  if (operation === undefined) {
    return [`Unexpected route ${method.toUpperCase()} ${path}`];
  }
  const response = operation.responses[String(status)];
  if (response === undefined) {
    return [`Undeclared status ${status} for ${method.toUpperCase()} ${path}`];
  }
  if (response.content?.["application/json"]?.schema === undefined) {
    return [`No application/json schema for ${method.toUpperCase()} ${path} ${status}`];
  }
  const ref = `openapi.json#/paths/${escapePointer(path)}/${normalizedMethod}/responses/${status}/content/application~1json/schema`;
  const validate = compileRef(ref);
  if (validate(body)) return [];
  return formatErrors(validate.errors);
}

export function assertValidResponseBody(
  method: string,
  path: string,
  status: number,
  body: unknown,
): void {
  const errors = responseValidationErrors(method, path, status, body);
  if (errors.length > 0) {
    const label = `Response ${method.toUpperCase()} ${path} ${status}`;
    throw new Error(`${label} does not match the contract: ${errors.join("; ")}`);
  }
}

export function componentValidationErrors(name: string, body: unknown): string[] {
  const ref = `openapi.json#/components/schemas/${escapePointer(name)}`;
  const validate = compileRef(ref);
  if (validate(body)) return [];
  return formatErrors(validate.errors);
}

export function assertValidComponent(name: string, body: unknown): void {
  const errors = componentValidationErrors(name, body);
  if (errors.length > 0) {
    throw new Error(`Body does not match component ${name}: ${errors.join("; ")}`);
  }
}

export function requestBodyIsValid(method: string, path: string, body: unknown): boolean {
  const normalizedMethod = method.toLowerCase();
  const operation = openapi.paths[path]?.[normalizedMethod];
  if (operation?.requestBody?.content?.["application/json"]?.schema === undefined) {
    throw new Error(`No request body schema for ${method.toUpperCase()} ${path}`);
  }
  const ref = `openapi.json#/paths/${escapePointer(path)}/${normalizedMethod}/requestBody/content/application~1json/schema`;
  return compileRef(ref)(body) === true;
}

export function declaredPairs(): string[] {
  const pairs: string[] = [];
  for (const [path, pathItem] of Object.entries(openapi.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      for (const status of Object.keys(operation.responses)) {
        pairs.push(`${method.toUpperCase()} ${path} ${status}`);
      }
    }
  }
  return pairs;
}

export function validatedResponsePairKeys(): string[] {
  return [...validatedResponsePairs].sort();
}

export function resetValidatedResponsePairs(): void {
  validatedResponsePairs.clear();
}

export function openApiPaths(): Map<string, Set<string>> {
  const paths = new Map<string, Set<string>>();
  for (const [path, pathItem] of Object.entries(openapi.paths)) {
    paths.set(path, new Set(Object.keys(pathItem).map((method) => method.toLowerCase())));
  }
  return paths;
}

export async function contractRequest(
  app: Hono,
  method: string,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const response = await app.request(url, { ...init, method });
  const path = url.startsWith("/api") ? url.slice("/api".length) : url;
  const body: unknown = await response.clone().json();
  assertValidResponseBody(method, path, response.status, body);
  validatedResponsePairs.add(`${method.toUpperCase()} ${path} ${response.status}`);
  return response;
}
