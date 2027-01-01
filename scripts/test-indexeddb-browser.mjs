import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createReadStream } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const buildRoot = join(repositoryRoot, "dist");
const nodeModulesRoot = join(repositoryRoot, "node_modules");
const fixtureRoot = join(repositoryRoot, "tests", "browser", "fixtures");
const requestedBrowser = process.env.CHROME_BIN;
const browserCandidates = [
  requestedBrowser,
  process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe"),
  process.env["PROGRAMFILES(X86)"] && join(process.env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe"),
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((value) => typeof value === "string" && value.length > 0);
let browserPath = browserCandidates.find((candidate) => existsSync(candidate));
if (browserPath === undefined) {
  const command = process.platform === "win32" ? "where" : "which";
  for (const candidate of ["chrome", "google-chrome", "chromium", "chromium-browser"]) {
    const found = spawnSync(command, [candidate], { encoding: "utf8", windowsHide: true });
    if (found.status === 0) {
      browserPath = found.stdout.split(/\r?\n/).find((line) => line.trim().length > 0);
      if (browserPath !== undefined) break;
    }
  }
}
if (browserPath === undefined) {
  throw new Error("Chrome/Chromium was not found. Install Chromium or set CHROME_BIN to its executable path.");
}
if (!existsSync(join(buildRoot, "core", "persistence", "providers", "indexeddb", "database.js"))) {
  throw new Error("The built IndexedDB provider was not found. Run npm run build before npm run test:browser.");
}

const profile = mkdtempSync(join(tmpdir(), "accounting-engine-wave-j-chrome-"));
let resultReceived;
let rejectResult;
const resultPromise = new Promise((resolveResult, rejectResultPromise) => {
  resultReceived = resolveResult;
  rejectResult = rejectResultPromise;
});
let server;
let browser;

function contentType(path) {
  switch (extname(path)) {
    case ".html": return "text/html; charset=utf-8";
    case ".js":
    case ".mjs": return "text/javascript; charset=utf-8";
    case ".json": return "application/json; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    default: return "application/octet-stream";
  }
}

function resolveBrowserPackageEntry(packageName) {
  const packageDirectory = join(nodeModulesRoot, ...packageName.split("/"));
  const packageManifestPath = join(packageDirectory, "package.json");
  if (!existsSync(packageManifestPath)) {
    throw new Error("Browser test dependency is not installed: " + packageName);
  }
  const manifest = JSON.parse(readFileSync(packageManifestPath, "utf8"));
  const exportRoot = manifest.exports === undefined
    ? undefined
    : (typeof manifest.exports === "object" && manifest.exports !== null && "." in manifest.exports
      ? manifest.exports["."]
      : manifest.exports);
  const candidates = [
    manifest.module,
    exportRoot,
    manifest.browser,
    manifest.main,
  ];
  let entry;
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.startsWith(".")) {
      entry = candidate;
      break;
    }
    if (candidate !== null && typeof candidate === "object") {
      const selected = candidate.import ?? candidate.module ?? candidate.default ?? candidate.browser ?? candidate.node;
      if (typeof selected === "string" && selected.startsWith(".")) {
        entry = selected;
        break;
      }
    }
  }
  if (entry === undefined) {
    throw new Error("No browser/ESM entrypoint was found in " + packageName + "/package.json.");
  }
  const absoluteEntry = resolve(packageDirectory, entry);
  if (!absoluteEntry.startsWith(packageDirectory + sep) || !existsSync(absoluteEntry)) {
    throw new Error("The declared browser entrypoint for " + packageName + " is missing or escapes the package directory.");
  }
  return "/node_modules/" + relative(nodeModulesRoot, absoluteEntry).split(sep).join("/");
}

function serveFile(response, path) {
  const absolute = resolve(path);
  const allowedRoots = [buildRoot, fixtureRoot, nodeModulesRoot];
  if (!allowedRoots.some((root) => absolute === root || absolute.startsWith(root + sep))) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, { "content-type": contentType(absolute), "cache-control": "no-store" });
  createReadStream(absolute).pipe(response);
}

try {
  server = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/__wave-j-result") {
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => { body += chunk; });
      request.on("end", () => {
        try {
          const result = JSON.parse(body);
          response.writeHead(200, { "content-type": "application/json" }).end('{"accepted":true}');
          resultReceived(result);
        } catch (error) {
          response.writeHead(400).end("Invalid test result");
          rejectResult(error);
        }
      });
      return;
    }

    let filePath;
    if (request.url === "/" || request.url === "/index.html") {
      const page = readFileSync(join(fixtureRoot, "index.html"), "utf8")
        .replace("__MAJIK_MONEY_BROWSER_ENTRY__", resolveBrowserPackageEntry("@thezelijah/majik-money"))
        .replace("__QUANTI_FI_BROWSER_ENTRY__", resolveBrowserPackageEntry("@thezelijah/quanti-fi"))
        .replace("__DECIMAL_JS_BROWSER_ENTRY__", resolveBrowserPackageEntry("decimal.js"));
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      response.end(page);
      return;
    } else if (request.url?.startsWith("/dist/")) {
      filePath = join(repositoryRoot, normalize(request.url.slice(1)));
    } else if (request.url?.startsWith("/tests/browser/fixtures/")) {
      filePath = join(repositoryRoot, normalize(request.url.slice(1)));
    } else if (request.url?.startsWith("/node_modules/")) {
      filePath = join(repositoryRoot, normalize(request.url.slice(1)));
    }
    if (filePath === undefined) {
      response.writeHead(404).end("Not found");
      return;
    }
    serveFile(response, filePath);
  });
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Could not determine the browser test server port.");
  const url = "http://127.0.0.1:" + String(address.port) + "/";

  browser = spawn(browserPath, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-extensions",
    "--user-data-dir=" + profile,
    url,
  ], { stdio: "ignore", windowsHide: true });

  browser.once("error", (error) => rejectResult(error));
  browser.once("exit", (code, signal) => {
    if (code !== 0 && code !== null) rejectResult(new Error("Chrome exited with code " + code + "."));
    else if (signal !== null) rejectResult(new Error("Chrome exited from signal " + signal + "."));
  });

  const timeout = new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error("Browser conformance timed out after 45 seconds.")), 45_000);
    timer.unref();
  });
  const result = await Promise.race([resultPromise, timeout]);
  if (!result.ok) throw new Error("IndexedDB browser conformance failed:\n" + result.error);
  for (const check of result.checks) process.stdout.write("PASS " + check + "\n");
  process.stdout.write("Passed " + String(result.checks.length) + " native Chromium IndexedDB checks.\n");
} finally {
  if (browser !== undefined && browser.exitCode === null && browser.signalCode === null) {
    await new Promise((resolve) => {
      const finish = () => { resolve(); };
      browser.once("exit", finish);
      browser.once("close", finish);
      browser.kill();
      if (browser.exitCode !== null || browser.signalCode !== null) finish();
    });
  }
  if (server !== undefined) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  rmSync(profile, { recursive: true, force: true });
}
