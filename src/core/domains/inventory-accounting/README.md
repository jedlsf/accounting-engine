# Inventory Accounting

> Status: Implemented foundation. Import this domain from the package root or the /domains entrypoint; individual domain package subpaths are not exported.

## Purpose and ownership

Accounting-side inventory valuation snapshots, inventory issue values, inventory-control credits, and cost-of-goods-sold journal evidence.

## Public API

- `createInventoryValuationSnapshot` captures an external quantity snapshot and caller-selected monetary carrying value, valuation method, policy version, and source provenance.
- `createInventoryIssue` validates a bounded quantity issue and caller-supplied total cost against the source snapshot and two posted journal links (inventory credit and COGS debit).

## Boundaries

Item master data, stock quantities, warehouses, purchase/sales orders, receiving, fulfillment, and physical stock counts remain with inventory/ERP systems. Enterprise cost models and valuation calculations belong in the independent Costing Engine or a selected caller policy.

## Integrity and non-goals

Quantity is a bounded decimal string, not a binary floating-point value. Valuation method and policy version are explicit. Issue quantity cannot exceed the provided snapshot quantity. The engine does not choose FIFO, weighted average, standard cost, or a valuation policy and does not create journal entries itself.

## Related domains

General Ledger, Accounts Payable, Cost Accounting, Shared Subledger Accounting, and optional Costing Engine ports.
