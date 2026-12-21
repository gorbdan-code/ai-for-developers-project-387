import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";

const INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';
const APP_JS = "console.log('app');";

describe("static frontend serving", () => {
  let tempRoot: string;
  let distDir: string;

  beforeEach(() => {
    tempRoot = mkdtempSync(join(tmpdir(), "call-calendar-static-"));
    distDir = join(tempRoot, "dist");
    mkdirSync(join(distDir, "assets"), { recursive: true });
    writeFileSync(join(distDir, "index.html"), INDEX_HTML);
    writeFileSync(join(distDir, "assets", "app.js"), APP_JS);
    writeFileSync(join(tempRoot, "secret.txt"), "outside the dist directory");
    vi.stubEnv("FRONTEND_DIST_DIR", distDir);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("serves index.html for GET / from FRONTEND_DIST_DIR", async () => {
    const response = await createApp().request("/");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toBe(INDEX_HTML);
  });

  it("serves nested static files with their content type and supports HEAD", async () => {
    const app = createApp();

    const getResponse = await app.request("/assets/app.js");
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("content-type")).toContain("text/javascript");
    expect(await getResponse.text()).toBe(APP_JS);

    const headResponse = await app.request("/assets/app.js", { method: "HEAD" });
    expect(headResponse.status).toBe(200);
    expect(headResponse.headers.get("content-type")).toContain("text/javascript");
    expect(await headResponse.text()).toBe("");
  });

  it("falls back to index.html for SPA routes /booking and /owner", async () => {
    const app = createApp();

    for (const path of ["/booking", "/owner", "/booking/unknown"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(await response.text()).toBe(INDEX_HTML);
    }
  });

  it("never serves files outside FRONTEND_DIST_DIR", async () => {
    const app = createApp();

    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/%2e%2e%2fsecret.txt",
      "/assets/%2e%2e/%2e%2e/secret.txt",
    ]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toBe(INDEX_HTML);
      expect(body).not.toContain("outside the dist directory");
    }
  });

  it("keeps non-API non-GET/HEAD 404 text and /api JSON errors when dist is set", async () => {
    const app = createApp();

    const postResponse = await app.request("/unknown", { method: "POST" });
    expect(postResponse.status).toBe(404);
    expect(postResponse.headers.get("content-type")).toContain("text/plain");
    expect(await postResponse.text()).toBe("404 Not Found");

    for (const path of ["/api/unknown", "/api"]) {
      const response = await app.request(path);
      expect(response.status).toBe(404);
      const body = (await response.json()) as { code: string };
      expect(body.code).toBe("not_found");
    }
  });

  it("keeps plain-text 404 when FRONTEND_DIST_DIR does not exist", async () => {
    const app = createApp({ frontendDistDir: join(tempRoot, "missing") });

    const response = await app.request("/booking");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toBe("404 Not Found");
  });

  it("keeps plain-text 404 for non-API routes when FRONTEND_DIST_DIR is unset or empty", async () => {
    for (const value of [undefined, ""]) {
      vi.stubEnv("FRONTEND_DIST_DIR", value);
      const response = await createApp().request("/booking");
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toBe("404 Not Found");
    }
  });
});
