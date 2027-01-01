import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const packageJson = JSON.parse(readFileSync(join(repositoryRoot, "package.json"), "utf8"));
const temporaryRoot = mkdtempSync(join(tmpdir(), "accounting-engine-packed-"));
const linkType = process.platform === "win32" ? "junction" : "dir";
const npmCli = process.env.npm_execpath;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    windowsHide: true,
    ...options,
  });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + " " + args.join(" ") + " failed (exit " + result.status + ").\n" +
      result.stdout + "\n" + result.stderr);
  }
  return result.stdout;
}

try {
  if (typeof npmCli !== "string" || npmCli.length === 0) {
    throw new Error("Run this script through npm so npm_execpath is available.");
  }

  // Avoid depending on npm --json fields, which vary across CLI versions.
  // The pack destination is the authoritative location of the generated artifact.
  run(process.execPath, [
    npmCli, "pack", "--ignore-scripts", "--pack-destination", temporaryRoot,
  ]);

  const tarballNames = readdirSync(temporaryRoot, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".tgz"))
    .map((entry) => entry.name);

  if (tarballNames.length !== 1) {
    throw new Error("npm pack must create exactly one .tgz archive; found " + tarballNames.length + ".");
  }

  const tarballPath = join(temporaryRoot, tarballNames[0]);
  const archiveEntries = run("tar", ["-tzf", tarballPath])
    .split(/\r?\n/)
    .map((entry) => entry.replace(/\\/g, "/"))
    .filter((entry) => entry.startsWith("package/"))
    .map((entry) => entry.slice("package/".length).replace(/\/$/, ""))
    .filter((entry) => entry.length > 0);

  const unsafeArchiveEntries = archiveEntries.filter((path) =>
    path.split("/").some((segment) => segment === "..") || path.startsWith("/"));
  if (unsafeArchiveEntries.length > 0) {
    throw new Error("npm pack produced unsafe archive paths: " + unsafeArchiveEntries.join(", "));
  }

  run("tar", ["-xzf", tarballPath, "-C", temporaryRoot]);

  const extractedPackage = join(temporaryRoot, "package");
  const temporaryNodeModules = join(temporaryRoot, "node_modules");
  const consumerRoot = join(temporaryRoot, "consumer");
  const consumerNodeModules = join(consumerRoot, "node_modules");
  const scopeDirectory = join(consumerNodeModules, "@thezelijah");

  mkdirSync(consumerRoot, { recursive: true });
  mkdirSync(temporaryNodeModules, { recursive: true });
  mkdirSync(consumerNodeModules, { recursive: true });
  mkdirSync(scopeDirectory, { recursive: true });

  // Copy only the package's declared runtime dependency graph. Do not link
  // the repository's full development node_modules: symlinked dependencies may
  // resolve their own imports from the repository's node_modules and bypass
  // the isolated consumer boundary.
  const runtimeModules = [
    ["@thezelijah/majik-money", join(repositoryRoot, "node_modules", "@thezelijah", "majik-money")],
    ["@thezelijah/quanti-fi", join(repositoryRoot, "node_modules", "@thezelijah", "quanti-fi")],
    ["decimal.js", join(repositoryRoot, "node_modules", "decimal.js")],
    ["commander", join(repositoryRoot, "node_modules", "commander")],
  ];
  for (const [name, sourcePath] of runtimeModules) {
    if (!existsSync(sourcePath)) {
      throw new Error("Cannot prepare packed consumer runtime dependency " + name + "; install the package's declared dependencies first.");
    }
    const destination = join(temporaryNodeModules, name);
    mkdirSync(resolve(destination, ".."), { recursive: true });
    cpSync(sourcePath, destination, { recursive: true, dereference: true });
  }

  if (existsSync(join(temporaryNodeModules, "pg"))) {
    throw new Error("Packed consumer isolation must not include the optional pg peer dependency.");
  }
  symlinkSync(extractedPackage, join(scopeDirectory, packageJson.name.split("/")[1]), linkType);

  const importSpecifiers = Object.keys(packageJson.exports ?? {}).map((key) =>
    key === "." ? packageJson.name : packageJson.name + "/" + key.slice(2));
  const probe = [
    "const modules = " + JSON.stringify(importSpecifiers) + ";",
    "for (const specifier of modules) {",
    "  await import(specifier);",
    "  console.log('verified ' + specifier);",
    "}",
  ].join("\n");
  writeFileSync(join(consumerRoot, "verify.mjs"), probe, "utf8");
  run(process.execPath, [join(consumerRoot, "verify.mjs")], { cwd: consumerRoot });

  const forbidden = archiveEntries.filter((path) =>
    path.startsWith("tests/") || path.startsWith(".github/") ||
    path.startsWith("scripts/") || path.startsWith("node_modules/"));
  if (forbidden.length > 0) {
    throw new Error("Development-only files were included in the package: " + forbidden.join(", "));
  }

  console.log("Packed consumer verification passed for " + importSpecifiers.length + " public entrypoints.");
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
