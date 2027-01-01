import ts from "typescript";
import { relative, resolve } from "node:path";

/**
 * Checks public TypeScript declarations for discoverable JSDoc.
 *
 * The check covers exported classes, interfaces, type aliases, enums and
 * functions; public/protected class constructors, methods and accessors; and
 * methods declared on exported interfaces. Private implementation methods
 * are deliberately excluded.
 */
const repositoryRoot = process.cwd();
const sourceRoot = resolve(repositoryRoot, "src");
const sourceFiles = ts.sys.readDirectory(
  sourceRoot,
  [".ts"],
  ["**/*.d.ts"],
  ["**/*.ts"],
);

const failures = [];
let declarationsChecked = 0;

function hasJSDoc(node) {
  return Array.isArray(node.jsDoc) && node.jsDoc.length > 0;
}

function modifiersOf(node) {
  return ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];
}

function isExported(node) {
  return modifiersOf(node).some((modifier) =>
    modifier.kind === ts.SyntaxKind.ExportKeyword
  );
}

function isPrivate(node) {
  return modifiersOf(node).some((modifier) =>
    modifier.kind === ts.SyntaxKind.PrivateKeyword
  );
}

function locationOf(sourceFile, node) {
  const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return relative(repositoryRoot, sourceFile.fileName).replaceAll("\\", "/") +
    ":" + String(start.line + 1);
}

function requireJSDoc(sourceFile, node, description) {
  declarationsChecked += 1;
  if (!hasJSDoc(node)) {
    failures.push(locationOf(sourceFile, node) + " " + description);
  }
}

function checkClass(sourceFile, declaration) {
  requireJSDoc(sourceFile, declaration, "exported class " + (declaration.name?.text ?? "<anonymous>"));
  for (const member of declaration.members) {
    const isDocumentedMember =
      ts.isConstructorDeclaration(member) ||
      ts.isMethodDeclaration(member) ||
      ts.isGetAccessorDeclaration(member) ||
      ts.isSetAccessorDeclaration(member);
    if (isDocumentedMember && !isPrivate(member)) {
      const name = member.name && ts.isPropertyName(member.name)
        ? member.name.getText(sourceFile)
        : "constructor";
      requireJSDoc(sourceFile, member, "public/protected member " + name);
    }
  }
}

function checkInterface(sourceFile, declaration) {
  requireJSDoc(sourceFile, declaration, "exported interface " + declaration.name.text);
  for (const member of declaration.members) {
    if (
      ts.isMethodSignature(member) ||
      ts.isCallSignatureDeclaration(member) ||
      ts.isConstructSignatureDeclaration(member)
    ) {
      const name = member.name && ts.isPropertyName(member.name)
        ? member.name.getText(sourceFile)
        : "call/construct signature";
      requireJSDoc(sourceFile, member, "interface method " + name);
    }
  }
}

for (const fileName of sourceFiles) {
  const text = ts.sys.readFile(fileName);
  if (text === undefined) {
    failures.push(relative(repositoryRoot, fileName) + " could not be read");
    continue;
  }
  const sourceFile = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  for (const statement of sourceFile.statements) {
    if (!isExported(statement)) continue;

    if (ts.isClassDeclaration(statement)) {
      checkClass(sourceFile, statement);
    } else if (ts.isInterfaceDeclaration(statement)) {
      checkInterface(sourceFile, statement);
    } else if (
      ts.isTypeAliasDeclaration(statement) ||
      ts.isEnumDeclaration(statement) ||
      ts.isFunctionDeclaration(statement)
    ) {
      const label = ts.isTypeAliasDeclaration(statement) ? "type " :
        ts.isEnumDeclaration(statement) ? "enum " : "function ";
      requireJSDoc(sourceFile, statement, "exported " + label + (statement.name?.text ?? "<anonymous>"));
    }
  }
}

if (failures.length > 0) {
  process.stderr.write(
    "JSDoc check failed. Add meaningful documentation to these public declarations and methods:\n" +
    failures.map((failure) => "  - " + failure).join("\n") + "\n"
  );
  process.exitCode = 1;
} else {
  process.stdout.write("JSDoc check passed (" + String(declarationsChecked) + " public declarations and methods checked).\n");
}
