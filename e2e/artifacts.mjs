import { mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";

// Каталог артефактов задаёт CI, чтобы забрать trace и проверенный SHA после
// прогона. Без переменной используется временный каталог. Playwright пишет в
// подкаталог: он очищает свой каталог перед запуском, а файлы в корне
// артефактов, например SHA, должны сохраниться.
export function resolveArtifacts(env, tmpRoot) {
  const artifactsRoot = env.E2E_ARTIFACTS_DIR;
  const artifactsDir = artifactsRoot
    ? resolve(artifactsRoot)
    : mkdtempSync(join(tmpRoot, "call-calendar-e2e-"));
  mkdirSync(artifactsDir, { recursive: true });
  return { artifactsDir, outputDir: join(artifactsDir, "playwright") };
}
