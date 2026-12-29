import { describe, expect, it } from "vitest";
import { ACCOUNTING_ENGINE_PACKAGE_NAME } from "../../src/index.js";

describe("Accounting Engine package facade", () => {
  it("exposes its stable package identity", () => {
    expect(ACCOUNTING_ENGINE_PACKAGE_NAME).toBe(
      "@thezelijah/accounting-engine",
    );
  });
});
