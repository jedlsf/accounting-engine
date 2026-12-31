import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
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
    throw new Error(`${command} ${args.join(" ")} failed (exit ${result.status}).\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}

try {
  if (typeof npmCli !== "string" || npmCli.length === 0) {
    throw new Error("Run this script through npm so npm_execpath is available.");
  }
  const packedOutput = run(process.execPath, [
    npmCli, "pack", "--ignore-scripts", "--json", "--pack-destination", temporaryRoot,
  ]);
  const packed = JSON.parse(packedOutput);
  const tarballName = packed[0]?.filename;
  if (typeof tarballName !== "string") throw new Error("npm pack did not return a tarball filename.");

  run("tar", ["-xzf", join(temporaryRoot, tarballName), "-C", temporaryRoot]);
  const extractedPackage = join(temporaryRoot, "package");
  const temporaryNodeModules = join(temporaryRoot, "node_modules");
  const consumerRoot = join(temporaryRoot, "consumer");
  const consumerNodeModules = join(consumerRoot, "node_modules");
  const scopeDirectory = join(consumerNodeModules, "@thezelijah");

  mkdirSync(consumerRoot, { recursive: true });
  mkdirSync(consumerNodeModules, { recursive: true });
  mkdirSync(scopeDirectory, { recursive: true });
  symlinkSync(join(repositoryRoot, "node_modules"), temporaryNodeModules, linkType);
  symlinkSync(extractedPackage, join(scopeDirectory, packageJson.name.split("/")[1]), linkType);

  const importSpecifiers = Object.keys(packageJson.exports ?? {}).map((key) =>
    key === "." ? packageJson.name : `${packageJson.name}/${key.slice(2)}`);
  const probe = [
    "const modules = " + JSON.stringify(importSpecifiers) + ";",
    "for (const specifier of modules) {",
    "  await import(specifier);",
    "  console.log(`verified ${specifier}`);",
    "}",
  ].join("\n");
  writeFileSync(join(consumerRoot, "verify.mjs"), probe, "utf8");
  run(process.execPath, [join(consumerRoot, "verify.mjs")], { cwd: consumerRoot });

  const packedFiles = Array.isArray(packed[0]?.files) ? packed[0].files.map((file) => file.path) : [];
  const forbidden = packedFiles.filter((path) =>
    path.startsWith("tests/") || path.startsWith(".github/") ||
    path.startsWith("scripts/") || path.startsWith("node_modules/"));
  if (forbidden.length > 0) {
    throw new Error(`Development-only files were included in the package: ${forbidden.join(", ")}`);
  }
  console.log(`Packed consumer verification passed for ${importSpecifiers.length} public entrypoints.`);
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
