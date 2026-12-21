import { readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { Context } from "hono";

const STATIC_CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function isWithinDirectory(rootDir: string, candidate: string): boolean {
  return candidate === rootDir || candidate.startsWith(`${rootDir}${sep}`);
}

function decodeRequestPath(requestPath: string): string | null {
  try {
    return decodeURIComponent(requestPath).replace(/^\/+/, "");
  } catch {
    return null;
  }
}

async function resolveFileOrIndex(
  rootDir: string,
  realRoot: string,
  relativePath: string,
): Promise<string> {
  const candidate = resolve(rootDir, relativePath);
  if (isWithinDirectory(rootDir, candidate)) {
    try {
      const realCandidate = await realpath(candidate);
      if (isWithinDirectory(realRoot, realCandidate) && (await stat(realCandidate)).isFile()) {
        return realCandidate;
      }
    } catch {
      // Missing or unreadable file falls back to index.html.
    }
  }
  return resolve(realRoot, "index.html");
}

export async function serveStatic(c: Context, distDir: string): Promise<Response | null> {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") return null;
  const relativePath = decodeRequestPath(c.req.path);
  if (relativePath === null) return c.text("Bad Request", 400);

  let filePath: string;
  try {
    const rootDir = resolve(distDir);
    const realRoot = await realpath(rootDir);
    filePath = await resolveFileOrIndex(rootDir, realRoot, relativePath);
  } catch {
    return c.text("404 Not Found", 404);
  }

  let body: Buffer;
  try {
    body = await readFile(filePath);
  } catch {
    return c.text("404 Not Found", 404);
  }
  const contentType = STATIC_CONTENT_TYPES[extname(filePath)] ?? "application/octet-stream";
  return new Response(c.req.method === "HEAD" ? null : new Uint8Array(body), {
    status: 200,
    headers: { "content-type": contentType },
  });
}
