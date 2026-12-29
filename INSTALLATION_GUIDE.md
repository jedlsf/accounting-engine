# Installation Guide

## Install

After publication:

    npm install @thezelijah/accounting-engine

The package declares QuantiFi and MajikMoney as direct dependencies. Consumers do not need to install or wire those packages separately unless they use their APIs directly.

## Requirements

- Node.js versions supported by package.json.
- TypeScript projects should use NodeNext module resolution for ESM declarations.

## Import

    import { ACCOUNTING_ENGINE_PACKAGE_NAME } from "@thezelijah/accounting-engine";

    console.log(ACCOUNTING_ENGINE_PACKAGE_NAME);

This is a package-foundation example, not a ledger usage example. Accounting domain APIs will be documented here when their implementation phases are complete.

## Development setup

    npm install
    npm run typecheck
    npm test
    npm run build
    npm run check

See CONTRIBUTING.md and AGENTS.md for development conventions.
