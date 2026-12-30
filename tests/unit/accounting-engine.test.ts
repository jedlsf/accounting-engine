import { describe, expect, it } from "vitest";
import { ACCOUNTING_ENGINE_PACKAGE_NAME, createAccountingPolicyReference, projectFinancialStatements } from "../../src/index.js";

describe("Accounting Engine package facade", () => {
  it("exposes the Phase 5 public domain APIs from the package root", () => {
    expect(typeof createAccountingPolicyReference).toBe("function");
    expect(typeof projectFinancialStatements).toBe("function");
  });

  it("exposes its stable package identity", () => {
    expect(ACCOUNTING_ENGINE_PACKAGE_NAME).toBe(
      "@thezelijah/accounting-engine",
    );
  });
});
