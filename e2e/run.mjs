import { spawn } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveArtifacts } from "./artifacts.mjs";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDir = join(repoRoot, "packages/frontend/dist");

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".map", "application/json; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
]);

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function getFreePorts(count) {
  const servers = await Promise.all(
    Array.from({ length: count }, () => {
      const server = createNetServer();
      return new Promise((resolveListen, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => resolveListen(server));
      });
    }),
  );
  const ports = servers.map((server) => {
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("failed to allocate a free TCP port");
    }
    return address.port;
  });
  await Promise.all(
    servers.map(
      (server) =>
        new Promise((resolveClose, reject) => {
          server.close((error) => (error ? reject(error) : resolveClose()));
        }),
    ),
  );
  return ports;
}

async function waitForOk(url, backend, backendLogs) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (backend.exitCode !== null) {
      throw new Error(
        `backend exited with code ${String(backend.exitCode)}:\n${backendLogs.join("\n")}`,
      );
    }
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is not ready yet.
    }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${url}:\n${backendLogs.join("\n")}`);
}

function createStaticProxyServer(backendPort) {
  return createHttpServer((req, res) => {
    const requestUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    if (requestUrl.pathname === "/api" || requestUrl.pathname.startsWith("/api/")) {
      const proxy = httpRequest(
        {
          hostname: "127.0.0.1",
          port: backendPort,
          path: `${requestUrl.pathname}${requestUrl.search}`,
          method: req.method,
          headers: { ...req.headers, host: `127.0.0.1:${backendPort}` },
        },
        (proxyResponse) => {
          res.writeHead(proxyResponse.statusCode ?? 502, proxyResponse.headers);
          proxyResponse.pipe(res);
        },
      );
      proxy.on("error", () => {
        if (!res.headersSent) {
          res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
        }
        res.end('{"code":"internal_error","message":"Внутренняя ошибка сервера"}');
      });
      req.pipe(proxy);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }

    let relativePath;
    try {
      relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, "");
    } catch {
      res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      res.end("Bad Request");
      return;
    }
    const candidate = normalize(join(distDir, relativePath));
    const insideDist = candidate === distDir || candidate.startsWith(`${distDir}${sep}`);
    const filePath =
      insideDist && existsSync(candidate) && statSync(candidate).isFile()
        ? candidate
        : join(distDir, "index.html");
    res.writeHead(200, {
      "content-type": contentTypes.get(extname(filePath)) ?? "application/octet-stream",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath)
      .on("error", () => res.destroy())
      .pipe(res);
  });
}

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolveListen);
  });
}

async function main() {
  const [frontendPort, backendPort] = await getFreePorts(2);
  const backendLogs = [];
  const backend = spawn(process.execPath, ["packages/backend/src/index.ts"], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(backendPort) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [backend.stdout, backend.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      for (const line of String(chunk).split("\n")) {
        if (line.length > 0) {
          backendLogs.push(line);
          console.error(`[backend] ${line}`);
        }
      }
    });
  }

  const frontendServer = createStaticProxyServer(backendPort);
  const { artifactsDir, outputDir } = resolveArtifacts(process.env, tmpdir());
  const artifactsRoot = process.env.E2E_ARTIFACTS_DIR;
  let exitCode = 1;
  try {
    await listen(frontendServer, frontendPort);
    const apiUrl = `http://127.0.0.1:${backendPort}`;
    const baseUrl = `http://127.0.0.1:${frontendPort}`;
    await waitForOk(`${apiUrl}/api/health`, backend, backendLogs);
    await waitForOk(`${baseUrl}/api/health`, backend, backendLogs);
    console.log(`[e2e] backend at ${apiUrl}, frontend at ${baseUrl}`);

    exitCode = await new Promise((resolveRun) => {
      const child = spawn(
        "pnpm",
        ["exec", "playwright", "test", "--config", "e2e/playwright.config.ts"],
        {
          cwd: repoRoot,
          env: {
            ...process.env,
            E2E_BASE_URL: baseUrl,
            E2E_API_URL: apiUrl,
            E2E_OUTPUT_DIR: outputDir,
          },
          stdio: "inherit",
        },
      );
      child.on("error", (error) => {
        console.error(error);
        resolveRun(1);
      });
      child.on("exit", (code, signal) => {
        resolveRun(code ?? (signal === null ? 1 : 0));
      });
    });
  } finally {
    backend.kill("SIGTERM");
    await new Promise((resolveClose) => frontendServer.close(() => resolveClose()));
    if (exitCode !== 0) {
      console.error(`[e2e] failure artifacts: ${artifactsDir}`);
    } else if (artifactsRoot) {
      console.log(`[e2e] artifacts: ${artifactsDir}`);
    }
  }
  process.exitCode = exitCode;
}

await main();
