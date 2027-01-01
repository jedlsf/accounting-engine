import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sourceRoot = join(root, "src");

interface PackageExportTarget {
  readonly types?: string;
  readonly import?: string;
  readonly default?: string;
}

interface PackageManifest {
  readonly exports: Readonly<Record<string, PackageExportTarget>>;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return listTypeScriptFiles(path);
    return path.endsWith(".ts") && !path.endsWith(".d.ts") ? [path] : [];
  });
}

function sourceImports(filePath: string): string[] {
  const text = readFileSync(filePath, "utf8");
  const imports: string[] = [];
  const staticImports = /^\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/gm;
  const dynamicImports = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const pattern of [staticImports, dynamicImports]) {
    for (const match of text.matchAll(pattern)) {
      const specifier = match[1];
      if (specifier !== undefined) imports.push(specifier);
    }
  }
  return imports;
}

function resolveRelativeImport(importer: string, specifier: string): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const path = resolve(dirname(importer), specifier);
  const candidates = path.endsWith(".js")
    ? [path.slice(0, -3) + ".ts"]
    : [path, path + ".ts", join(path, "index.ts")];
  return candidates.find((candidate) => {
    try {
      return statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

function sourceDependencyGraph(files: readonly string[]): Map<string, readonly string[]> {
  return new Map(files.map((file) => [
    file,
    sourceImports(file)
      .map((specifier) => resolveRelativeImport(file, specifier))
      .filter((resolved): resolved is string => resolved !== undefined),
  ]));
}

function findDependencyCycles(graph: ReadonlyMap<string, readonly string[]>): string[][] {
  const state = new Map<string, "visiting" | "visited">();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const visit = (file: string): void => {
    const currentState = state.get(file);
    if (currentState === "visited") return;
    if (currentState === "visiting") {
      const start = stack.indexOf(file);
      cycles.push([...stack.slice(start), file]);
      return;
    }
    state.set(file, "visiting");
    stack.push(file);
    for (const dependency of graph.get(file) ?? []) visit(dependency);
    stack.pop();
    state.set(file, "visited");
  };

  for (const file of graph.keys()) visit(file);
  return cycles;
}

describe("package architecture", () => {
  const files = listTypeScriptFiles(sourceRoot);
  const graph = sourceDependencyGraph(files);


  it("resolves every relative TypeScript source import", () => {
    const unresolved = files.flatMap((file) =>
      sourceImports(file)
        .filter((specifier) => specifier.startsWith(".") && resolveRelativeImport(file, specifier) === undefined)
        .map((specifier) => `${relative(root, file)}: ${specifier}`),
    );
    expect(unresolved).toEqual([]);
  });

  it("has no cycles among relative TypeScript module dependencies", () => {
    const cycles = findDependencyCycles(graph).map((cycle) =>
      cycle.map((path) => relative(root, path)),
    );
    expect(cycles).toEqual([]);
  });

  it("maps every package export to an existing source entrypoint", () => {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as PackageManifest;
    const missing: string[] = [];
    for (const [specifier, target] of Object.entries(manifest.exports)) {
      const sourceEntry = target.import?.replace(/^\.\/dist\//, "./src/").replace(/\.js$/, ".ts");
      if (sourceEntry === undefined || !statExists(join(root, sourceEntry))) {
        missing.push(`${specifier} -> ${target.import ?? "no import target"}`);
      }
    }
    expect(missing).toEqual([]);
  });


  it("keeps accounting domain folders under the unified domains directory", () => {
    const coreDirectories = readdirSync(join(sourceRoot, "core"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    expect(coreDirectories.filter((name) =>
      !["common", "domains", "engine", "persistence", "utils"].includes(name),
    )).toEqual([]);
    expect(statExists(join(sourceRoot, "core", "domains", "index.ts"))).toBe(true);
  });

  it("publishes only consolidated SDK and persistence entrypoints", () => {
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as PackageManifest;
    expect(Object.keys(manifest.exports).sort()).toEqual([
      ".", "./client", "./domains", "./persistence", "./persistence/indexeddb",
      "./persistence/postgresql", "./persistence/sqlite", "./utils",
    ]);
  });

  it("keeps persistence, engine and utility dependencies outside domain implementations", () => {
    const domainFiles = listTypeScriptFiles(join(sourceRoot, "core", "domains"));
    const forbidden = domainFiles.flatMap((file) =>
      sourceImports(file)
        .filter((specifier) => ["/engine/", "/persistence/", "/utils/"].some((segment) => specifier.includes(segment)))
        .map((specifier) => `${relative(root, file)}: ${specifier}`),
    );
    expect(forbidden).toEqual([]);
  });

  it("keeps Budget Engine dependencies outside this package", () => {
    const dependencies = manifestDependencies(readFileSync(join(root, "package.json"), "utf8"));
    const sourceReferences = files.flatMap((file) =>
      sourceImports(file)
        .filter((specifier) => specifier.toLowerCase().includes("budget-engine"))
        .map((specifier) => `${relative(root, file)}: ${specifier}`),
    );
    const hostReferences = files
      .filter((file) => /\b(?:BudgetEngine|budgetEngine)\b/.test(readFileSync(file, "utf8")))
      .map((file) => relative(root, file));
    expect(dependencies).not.toContain("@thezelijah/budget-engine");
    expect(sourceReferences).toEqual([]);
    expect(hostReferences).toEqual([]);
  });
});

function statExists(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function manifestDependencies(packageJson: string): string[] {
  const manifest = JSON.parse(packageJson) as PackageManifest;
  return [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ];
}
