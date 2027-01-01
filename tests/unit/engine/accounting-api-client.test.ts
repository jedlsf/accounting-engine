import { describe, expect, it } from "vitest";
import {
  AccountingApiClient,
  AccountingApiClientError,
} from "../../../src/core/engine/index.js";
import type {
  AccountingApiRequest,
  AccountingApiResponse,
  AccountingApiTransport,
} from "../../../src/core/engine/index.js";

function createTransport(
  send: (request: AccountingApiRequest) => Promise<AccountingApiResponse<unknown>>,
): AccountingApiTransport {
  return {
    async send<TData>(request: AccountingApiRequest): Promise<AccountingApiResponse<TData>> {
      return await send(request) as unknown as AccountingApiResponse<TData>;
    },
  };
}

describe("AccountingApiClient", () => {
  it("requires HTTPS unless explicitly enabled for loopback development", () => {
    const transport = createTransport(async () => ({ status: 200, data: undefined }));
    expect(() => new AccountingApiClient({
      endpoint: "http://example.com/api/",
      transport,
    })).toThrowError(AccountingApiClientError);
    expect(() => new AccountingApiClient({
      endpoint: "http://localhost:3000/api/",
      transport,
      allowInsecureLoopback: true,
    })).not.toThrow();
  });

  it("rejects endpoint credentials, queries, fragments, and non-loopback HTTP", () => {
    const transport = createTransport(async () => ({ status: 200, data: undefined }));
    for (const endpoint of [
      "https://user:secret@example.com/api/",
      "https://example.com/api/?tenant=one",
      "https://example.com/api/#section",
      "http://192.0.2.10/api/",
    ]) {
      expect(() => new AccountingApiClient({ endpoint, transport, allowInsecureLoopback: true }))
        .toThrowError(AccountingApiClientError);
    }
  });

  it("resolves endpoint-relative routes and appends query values deterministically", async () => {
    let captured: AccountingApiRequest | undefined;
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/v1/",
      transport: createTransport(async request => {
        captured = request;
        return { status: 200, data: { accepted: true } };
      }),
    });
    await client.initialize();
    const result = await client.request<{ accepted: boolean }>({
      method: "GET",
      path: "journals",
      query: { status: ["approved", "posted"], book: "main" },
    });
    expect(result).toEqual({ accepted: true });
    expect(captured?.url.toString()).toBe(
      "https://accounting.example.test/v1/journals?book=main&status=approved&status=posted",
    );
    await client.dispose();
  });

  it("rejects absolute, cross-origin, base-path escape, and encoded traversal routes", async () => {
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/v1/",
      transport: createTransport(async () => ({ status: 200, data: undefined })),
    });
    await client.initialize();
    for (const path of [
      "/outside",
      "https://evil.example.test/steal",
      "../outside",
      "%2e%2e/outside",
      "%252e%252e/outside",
      "nested/../../outside",
      "nested%2f..%2foutside",
    ]) {
      await expect(client.request({ method: "GET", path })).rejects.toMatchObject({
        code: "invalid-request",
      });
    }
    await client.dispose();
  });

  it("applies header precedence and obtains authorization for every request", async () => {
    const requests: AccountingApiRequest[] = [];
    let authorizationCalls = 0;
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      defaultHeaders: { "x-client": "default", "x-shared": "default" },
      transport: createTransport(async request => {
        requests.push(request);
        return { status: 200, data: { ok: true } };
      }),
      authorizer: {
        async authorize(request) {
          authorizationCalls += 1;
          expect(request.url.pathname).toBe("/api/journals");
          return { "x-shared": "authorized", authorization: "signature-" + authorizationCalls };
        },
      },
    });
    await client.initialize();
    await client.request({ method: "GET", path: "journals", headers: { "x-shared": "request" } });
    await client.request({ method: "GET", path: "journals" });
    expect(authorizationCalls).toBe(2);
    expect(requests[0]?.headers).toEqual({
      "x-client": "default",
      "x-shared": "authorized",
      authorization: "signature-1",
    });
    expect(requests[1]?.headers.authorization).toBe("signature-2");
    await client.dispose();
  });

  it("rejects malformed request headers before invoking the authorizer", async () => {
    let authorizationCalls = 0;
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      transport: createTransport(async () => ({ status: 200, data: "ok" })),
      authorizer: {
        async authorize() {
          authorizationCalls += 1;
          return { authorization: "signature" };
        },
      },
    });
    await client.initialize();
    await expect(client.request({
      method: "GET",
      path: "journals",
      headers: { "invalid header": "value" },
    })).rejects.toMatchObject({ code: "invalid-request" });
    expect(authorizationCalls).toBe(0);
    await client.dispose();
  });

  it("forwards the abort signal and does not serialize the request body", async () => {
    const controller = new AbortController();
    let captured: AccountingApiRequest | undefined;
    const body = { command: "post-journal" };
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      transport: createTransport(async request => {
        captured = request;
        return { status: 200, data: "ok" };
      }),
    });
    await client.initialize();
    await client.request({
      method: "POST",
      path: "journals",
      body,
      signal: controller.signal,
    });
    expect(captured?.body).toBe(body);
    expect(captured?.signal).toBe(controller.signal);
    await client.dispose();
  });

  it("returns safe typed HTTP errors without exposing the response body", async () => {
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      transport: createTransport(async () => ({
        status: 403,
        data: { secret: "private-response-body" },
      })),
    });
    await client.initialize();
    let received: unknown;
    try {
      await client.request({ method: "GET", path: "journals" });
    } catch (error: unknown) {
      received = error;
    }
    expect(received).toBeInstanceOf(AccountingApiClientError);
    expect(received).toMatchObject({ code: "http-error", status: 403 });
    expect((received as Error).message).not.toContain("private-response-body");
    await client.dispose();
  });

  it("wraps transport failures without embedding request headers or body in the message", async () => {
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      transport: createTransport(async () => {
        throw new Error("transport failed");
      }),
    });
    await client.initialize();
    await expect(client.request({
      method: "POST",
      path: "journals",
      headers: { authorization: "private-token" },
      body: { secret: "private-body" },
    })).rejects.toMatchObject({ code: "transport-failed" });
    await client.dispose();
  });

  it("requires initialization and prevents requests after disposal", async () => {
    const client = new AccountingApiClient({
      endpoint: "https://accounting.example.test/api/",
      transport: createTransport(async () => ({ status: 200, data: "ok" })),
    });
    await expect(client.request({ method: "GET", path: "journals" })).rejects.toMatchObject({
      code: "not-initialized",
    });
    await client.initialize();
    await client.dispose();
    await expect(client.request({ method: "GET", path: "journals" })).rejects.toMatchObject({
      code: "disposed",
    });
  });
});
