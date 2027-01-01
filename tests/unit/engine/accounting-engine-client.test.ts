import { describe, expect, it } from "vitest";
import {
  AccountingEngineClient,
  AccountingEngineClientError,
  type AccountingEngineClientOptions,
  type AccountingEngineExtensionContext,
  type AccountingEngineWorkspace,
} from "../../../src/core/engine/index.js";
import { InMemoryAdapter } from "../../../src/core/persistence/in-memory-adapter.js";
import { AccountingApiClient } from "../../../src/core/engine/api/client.js";
import type { AccountingApiRequest, AccountingApiTransport } from "../../../src/core/engine/api/types.js";

class TrackingAdapter extends InMemoryAdapter {
  public initializeCalls = 0;
  public closeCalls = 0;
  public override async initialize(): Promise<void> {
    this.initializeCalls += 1;
    await super.initialize();
  }
  public override async close(): Promise<void> {
    this.closeCalls += 1;
    await super.close();
  }
}

interface DerivedClientOptions extends AccountingEngineClientOptions {
  readonly serviceName: string;
  readonly failInitialization?: boolean;
}

class DerivedClient extends AccountingEngineClient {
  public readonly serviceName: string;
  public readonly lifecycle: string[] = [];

  public constructor(options: DerivedClientOptions) {
    super(options);
    this.serviceName = options.serviceName;
  }

  protected override async onInitialize(context: AccountingEngineExtensionContext): Promise<void> {
    this.lifecycle.push("subclass:initialize");
    if (context.store !== this.store) throw new Error("The store was not ready before subclass initialization.");
    const options = this.serviceName;
    if (options.length === 0) throw new Error("Missing service name.");
  }

  protected override async onDispose(): Promise<void> {
    this.lifecycle.push("subclass:dispose");
  }
}

class FailingDerivedClient extends DerivedClient {
  public override async onInitialize(_context: AccountingEngineExtensionContext): Promise<void> {
    this.lifecycle.push("subclass:initialize");
    throw new Error("subclass initialization failed");
  }
}

function workspaceFixture(): AccountingEngineWorkspace {
  return {
    context: {
      entity: { id: "entity:workspace" },
      ledgerBook: { id: "book:workspace" },
      accountingBasis: { id: "basis:workspace" },
      accountingPeriod: { id: "period:workspace" },
    },
    chart: { id: "chart:workspace", bookId: "book:workspace" },
  } as unknown as AccountingEngineWorkspace;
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
    const first = {
      id: "first",
      version: "1",
      initialize: () => { events.push("init:first"); },
      dispose: () => { events.push("dispose:first"); },
    };
    const second = {
      id: "second",
      version: "1",
      initialize: () => { events.push("init:second"); },
      dispose: () => { events.push("dispose:second"); },
    };
    const client = await AccountingEngineClient.init({ extensions: [first, second] });
    await client.dispose();
    expect(events).toEqual(["init:first", "init:second", "dispose:second", "dispose:first"]);
  });

  it("isolates lifecycle listener failures and publishes immutable snapshots", async () => {
    const client = await AccountingEngineClient.create();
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
    client.subscribe(snapshot => {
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
      id: "failing",
      version: "1",
      initialize: () => { events.push("init"); throw new Error("failed"); },
      dispose: () => { events.push("dispose"); },
    }] })).rejects.toThrow("failed");
    expect(events).toEqual(["init", "dispose"]);
  });

  it("uses the inherited async factory for derived clients and preserves the concrete type", async () => {
    const client = await DerivedClient.create<DerivedClient, DerivedClientOptions>({ serviceName: "payroll" });
    expect(client).toBeInstanceOf(DerivedClient);
    expect(client.serviceName).toBe("payroll");
    expect(client.store).toBeDefined();
    expect(client.lifecycle).toEqual(["subclass:initialize"]);
    await client.dispose();
    expect(client.lifecycle).toEqual(["subclass:initialize", "subclass:dispose"]);
  });

  it("initializes and disposes a subclass-composed endpoint API through lifecycle hooks", async () => {
    interface ApiClientOptions extends AccountingEngineClientOptions {
      readonly endpoint: string;
      readonly transport: AccountingApiTransport;
    }
    class PayrollClient extends AccountingEngineClient {
      public readonly payroll: AccountingApiClient;
      public readonly lifecycleEvents: string[] = [];

      public constructor(options: ApiClientOptions) {
        super(options);
        this.payroll = new AccountingApiClient({
          endpoint: options.endpoint,
          transport: options.transport,
        });
      }

      protected override async onInitialize(): Promise<void> {
        await this.payroll.initialize();
        this.emitApiServiceLifecycle("payroll", "initialized");
      }

      protected override async onDispose(): Promise<void> {
        await this.payroll.dispose();
        this.emitApiServiceLifecycle("payroll", "disposed");
      }
    }

    const requests: AccountingApiRequest[] = [];
    const transport: AccountingApiTransport = {
      async send<TData>(request: AccountingApiRequest) {
        requests.push(request);
        return { status: 200, data: { ready: true } as TData };
      },
    };
    const client = await PayrollClient.create<PayrollClient, ApiClientOptions>({
      endpoint: "https://payroll.example.test/api/",
      transport,
    });
    client.on("api-service.lifecycle", event => client.lifecycleEvents.push(event.serviceId + ":" + event.status));
    expect(await client.payroll.request({ method: "GET", path: "health" })).toEqual({ ready: true });
    expect(requests).toHaveLength(1);
    await client.dispose();
    expect(client.lifecycleEvents).toEqual(["payroll:disposed"]);
    await expect(client.payroll.request({ method: "GET", path: "health" })).rejects.toMatchObject({
      code: "disposed",
    });
  });

  it("keeps init() as a derived-client compatibility alias", async () => {
    const client = await DerivedClient.init<DerivedClient, DerivedClientOptions>({ serviceName: "ledger" });
    expect(client).toBeInstanceOf(DerivedClient);
    expect(client.serviceName).toBe("ledger");
    await client.dispose();
  });

  it("initializes extensions before the subclass hook and cleans up a failed subclass hook", async () => {
    const events: string[] = [];
    const adapter = new TrackingAdapter();
    await expect(FailingDerivedClient.create<FailingDerivedClient, DerivedClientOptions>({
      serviceName: "failure-case",
      persistence: { adapter, ownership: "client" },
      extensions: [{
        id: "ready-first",
        version: "1",
        initialize: () => { events.push("extension:initialize"); },
        dispose: () => { events.push("extension:dispose"); },
      }],
    })).rejects.toThrow("subclass initialization failed");
    expect(events).toEqual(["extension:initialize", "extension:dispose"]);
    expect(adapter.initializeCalls).toBe(1);
    expect(adapter.closeCalls).toBe(1);
  });

  it("keeps cleanup running when subclass disposal fails", async () => {
    class CleanupFailingClient extends DerivedClient {
      protected override async onDispose(): Promise<void> {
        this.lifecycle.push("subclass:dispose");
        throw new Error("subclass cleanup failed");
      }
    }
    const events: string[] = [];
    const adapter = new TrackingAdapter();
    const client = await CleanupFailingClient.create<CleanupFailingClient, DerivedClientOptions>({
      serviceName: "cleanup-case",
      persistence: { adapter, ownership: "client" },
      extensions: [{
        id: "cleanup-extension",
        version: "1",
        initialize: () => { events.push("extension:initialize"); },
        dispose: () => { events.push("extension:dispose"); },
      }],
    });
    await expect(client.dispose()).rejects.toThrow("Client disposal was incomplete");
    expect(events).toEqual(["extension:initialize", "extension:dispose"]);
    expect(adapter.closeCalls).toBe(1);
    expect(client.state.status).toBe("disposed");
  });

  it("stores a detached immutable workspace and exposes only its safe identity in snapshots", async () => {
    const client = await AccountingEngineClient.create();
    const workspace = workspaceFixture();
    client.workspace.set(workspace);
    expect(client.workspace.get()?.context.entity.id).toBe("entity:workspace");
    expect(Object.isFrozen(client.workspace.get())).toBe(true);
    expect(Object.isFrozen(client.workspace.get()?.context)).toBe(true);
    expect(Object.isFrozen(workspace)).toBe(false);
    expect(client.getSnapshot().workspace).toEqual({
      entityId: "entity:workspace",
      ledgerBookId: "book:workspace",
      accountingBasisId: "basis:workspace",
      accountingPeriodId: "period:workspace",
    });
    client.workspace.clear();
    expect(client.workspace.get()).toBeUndefined();
    expect(client.getSnapshot().workspace).toBeUndefined();
    await client.dispose();
  });

  it("requires an explicit workspace before workspace-dependent operations", async () => {
    const client = await AccountingEngineClient.create();
    let received: unknown;
    try {
      client.workspace.require();
    } catch (error: unknown) {
      received = error;
    }
    expect(received).toBeInstanceOf(AccountingEngineClientError);
    expect(received).toMatchObject({ code: "workspace-required" });
    await client.dispose();
  });

  it("emits workspace events and isolates event listeners", async () => {
    const client = await AccountingEngineClient.create();
    const received: string[] = [];
    const listener = (event: { readonly workspace: { readonly entityId: string } | undefined }): void => {
      received.push(event.workspace?.entityId ?? "cleared");
    };
    client.on("workspace.changed", () => { throw new Error("event listener failure"); });
    client.on("workspace.changed", listener);
    client.workspace.set(workspaceFixture());
    client.workspace.clear();
    client.off("workspace.changed", listener);
    client.workspace.set(workspaceFixture());
    expect(received).toEqual(["entity:workspace", "cleared"]);
    await client.dispose();
  });
});
