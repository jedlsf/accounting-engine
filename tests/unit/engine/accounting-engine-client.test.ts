import { describe, expect, it } from "vitest";
import { AccountingEngineClient } from "../../../src/core/engine/index.js";
import { InMemoryAdapter } from "../../../src/core/persistence/in-memory-adapter.js";

class TrackingAdapter extends InMemoryAdapter {
  public initializeCalls = 0;
  public closeCalls = 0;
  public override async initialize(): Promise<void> { this.initializeCalls += 1; await super.initialize(); }
  public override async close(): Promise<void> { this.closeCalls += 1; await super.close(); }
}

describe("AccountingEngineClient", () => {
  it("initializes and closes client-owned persistence once", async () => {
    const adapter = new TrackingAdapter();
    const client = await AccountingEngineClient.init({ persistence: { adapter, ownership: "client" } });
    expect(adapter.initializeCalls).toBe(1);
    await Promise.all([client.dispose(), client.dispose()]);
    expect(adapter.closeCalls).toBe(1);
    expect(client.getSnapshot().status).toBe("disposed");
  });
  it("does not initialize or close caller-owned persistence", async () => {
    const adapter = new TrackingAdapter();
    const client = await AccountingEngineClient.init({ persistence: { adapter, ownership: "caller" } });
    await client.dispose();
    expect(adapter.initializeCalls).toBe(0);
    expect(adapter.closeCalls).toBe(0);
  });
  it("initializes extensions in order and disposes them in reverse", async () => {
    const events: string[] = [];
    const first = { id: "first", version: "1", initialize: () => { events.push("init:first"); }, dispose: () => { events.push("dispose:first"); } };
    const second = { id: "second", version: "1", initialize: () => { events.push("init:second"); }, dispose: () => { events.push("dispose:second"); } };
    const client = await AccountingEngineClient.init({ extensions: [first, second] });
    await client.dispose();
    expect(events).toEqual(["init:first", "init:second", "dispose:second", "dispose:first"]);
  });
  it("isolates listener failures and publishes immutable snapshots", async () => {
    const client = await AccountingEngineClient.init();
    const statuses: string[] = [];
    client.subscribe(() => { throw new Error("listener failure"); });
    client.subscribe(snapshot => statuses.push(snapshot.status));
    await client.dispose();
    expect(statuses).toEqual(["disposing", "disposed"]);
    expect(Object.isFrozen(client.getSnapshot())).toBe(true);
  });

  it("shares disposal with listeners that re-enter dispose", async () => {
    const client = await AccountingEngineClient.init();
    let reentrant: Promise<void> | undefined;
    client.subscribe((snapshot) => {
      if (snapshot.status === "disposing") reentrant = client.dispose();
    });
    const first = client.dispose();
    await first;
    await reentrant;
    expect(client.getSnapshot().status).toBe("disposed");
  });

  it("rolls back extensions that fail during initialization", async () => {
    const events: string[] = [];
    await expect(AccountingEngineClient.init({ extensions: [{
      id: "failing", version: "1",
      initialize: () => { events.push("init"); throw new Error("failed"); },
      dispose: () => { events.push("dispose"); },
    }] })).rejects.toThrow("failed");
    expect(events).toEqual(["init", "dispose"]);
  });
});
