import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { resolveArtifacts } from "./artifacts.mjs";

test("заданный каталог артефактов сохраняет файлы в корне", () => {
  const root = mkdtempSync(join(tmpdir(), "call-calendar-artifacts-"));
  const artifactsDir = join(root, "pr-browser");
  try {
    const { outputDir } = resolveArtifacts({ E2E_ARTIFACTS_DIR: artifactsDir }, tmpdir());
    assert.equal(outputDir, join(artifactsDir, "playwright"));
    assert.ok(existsSync(artifactsDir));

    const sha = join(artifactsDir, "head-sha.txt");
    writeFileSync(sha, "0123456789abcdef\n");
    // Playwright очищает только свой каталог вывода.
    rmSync(outputDir, { recursive: true, force: true });
    assert.ok(existsSync(sha));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("без переменной окружения используется временный каталог", () => {
  const { artifactsDir, outputDir } = resolveArtifacts({}, tmpdir());
  try {
    assert.ok(artifactsDir.startsWith(tmpdir()));
    assert.ok(existsSync(artifactsDir));
    assert.equal(outputDir, join(artifactsDir, "playwright"));
  } finally {
    rmSync(artifactsDir, { recursive: true, force: true });
  }
});
