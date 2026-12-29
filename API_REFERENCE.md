# API Reference

## Package identity

Package: @thezelijah/accounting-engine

The public package entrypoint is src/index.ts. It re-exports the curated facade in src/accounting-engine.ts, which in turn exposes the curated exports from src/core/index.ts.

## Foundation API

### ACCOUNTING_ENGINE_PACKAGE_NAME

A readonly string constant containing the stable npm package identity.

The initial architecture release intentionally exposes only package identity. It does not yet expose general-ledger, journal, trial-balance, accounting-period, financial-statement, or framework-compliance methods. Those APIs will be added with their implementation phases and tests.

## Public API conventions

Future public APIs must:
- Use MajikMoney for currency-bearing values.
- Reuse QuantiFi formulas when semantics match.
- Require explicit dates, currency, units, periods, rates, assumptions, and framework context.
- Document units, rounding, conventions, limits, failure cases, and accounting assumptions.
- Preserve stable typed contracts and avoid internal deep imports.
