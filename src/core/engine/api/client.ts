import { AccountingApiClientError } from "./errors.js";
import type {
  AccountingApiClientOptions,
  AccountingApiClientRequest,
  AccountingApiQueryScalar,
  AccountingApiRequest,
  AccountingApiRequestAuthorizer,
  AccountingApiResponse,
  AccountingApiTransport,
} from "./types.js";

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (normalized === "localhost" || normalized === "[::1]") return true;
  if (!/^127(?:\.\d{1,3}){3}$/.test(normalized)) return false;
  return normalized.split(".").slice(1).every((part) => {
    const octet = Number(part);
    return Number.isInteger(octet) && octet >= 0 && octet <= 255;
  });
}

function parseEndpoint(options: AccountingApiClientOptions): URL {
  let endpoint: URL;
  try {
    endpoint = new URL(
      options.endpoint instanceof URL ? options.endpoint.toString() : options.endpoint,
    );
  } catch (cause: unknown) {
    throw new AccountingApiClientError(
      "invalid-endpoint",
      "The API endpoint must be an absolute URL.",
      { cause },
    );
  }
  if (endpoint.username.length > 0 || endpoint.password.length > 0 ||
      endpoint.search.length > 0 || endpoint.hash.length > 0) {
    throw new AccountingApiClientError(
      "invalid-endpoint",
      "The API endpoint must not contain credentials, a query, or a fragment.",
    );
  }
  const secure = endpoint.protocol === "https:";
  const permittedLoopbackHttp = options.allowInsecureLoopback === true &&
    endpoint.protocol === "http:" && isLoopbackHostname(endpoint.hostname);
  if (!secure && !permittedLoopbackHttp) {
    throw new AccountingApiClientError(
      "invalid-endpoint",
      "API endpoints must use HTTPS; HTTP is permitted only for explicitly enabled loopback development endpoints.",
    );
  }
  if (endpoint.hostname.length === 0) {
    throw new AccountingApiClientError("invalid-endpoint", "The API endpoint must include a hostname.");
  }
  if (!endpoint.pathname.endsWith("/")) endpoint.pathname += "/";
  return endpoint;
}

function validateHeaders(
  headers: Readonly<Record<string, string>> | undefined,
): readonly (readonly [string, string])[] {
  if (headers === undefined) return [];
  if (headers === null || typeof headers !== "object" || Array.isArray(headers)) {
    throw new AccountingApiClientError("invalid-request", "Request headers must be a string map.");
  }
  const headerEntries = Object.entries(headers);
  if (headerEntries.length > 64) {
    throw new AccountingApiClientError("invalid-request", "An API request may contain at most 64 headers.");
  }
  const entries: (readonly [string, string])[] = [];
  for (const [name, value] of headerEntries) {
    if (name.length > 256 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) ||
        typeof value !== "string" || value.length > 8_192 || /[\r\n]/.test(value)) {
      throw new AccountingApiClientError("invalid-request", "A request contains an invalid HTTP header.");
    }
    entries.push([name, value]);
  }
  return entries;
}

function mergeHeaders(
  ...sources: readonly (Readonly<Record<string, string>> | undefined)[]
): Readonly<Record<string, string>> {
  const headers = new Map<string, { readonly name: string; readonly value: string }>();
  for (const source of sources) {
    for (const [name, value] of validateHeaders(source)) {
      headers.set(name.toLowerCase(), { name, value });
    }
  }
  const result = Object.create(null) as Record<string, string>;
  for (const entry of headers.values()) result[entry.name] = entry.value;
  return Object.freeze(result);
}

function validateRelativePath(path: string): void {
  if (typeof path !== "string" || path.length === 0 || path.length > 2_048 ||
      path.startsWith("/") || path.startsWith("//") || path.includes("\\") ||
      path.includes("?") || path.includes("#") || /^[a-z][a-z0-9+.-]*:/i.test(path) ||
      /%(?:2e|2f|5c|25)/i.test(path)) {
    throw new AccountingApiClientError(
      "invalid-request",
      "API request paths must be bounded relative paths without URL, query, fragment, or encoded traversal components.",
    );
  }
  for (const segment of path.split("/")) {
    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch (cause: unknown) {
      throw new AccountingApiClientError("invalid-request", "The API request path contains invalid percent encoding.", { cause });
    }
    if (/%(?:2e|2f|5c|25)/i.test(decoded) ||
        decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\")) {
      throw new AccountingApiClientError("invalid-request", "The API request path must not traverse outside its configured endpoint.");
    }
  }
}

function isQueryScalarArray(value: unknown): value is readonly AccountingApiQueryScalar[] {
  return Array.isArray(value) && value.every((item: unknown) =>
    typeof item === "string" || typeof item === "number" || typeof item === "boolean");
}

function appendQuery(
  url: URL,
  query: AccountingApiClientRequest["query"],
): void {
  if (query === undefined) return;
  if (query === null || typeof query !== "object" || Array.isArray(query)) {
    throw new AccountingApiClientError("invalid-request", "Query parameters must be a scalar record.");
  }
  const keys = Object.keys(query);
  if (keys.length > 128) {
    throw new AccountingApiClientError("invalid-request", "An API request may contain at most 128 query keys.");
  }
  for (const key of keys.sort()) {
    if (key.length === 0 || key.length > 256) {
      throw new AccountingApiClientError("invalid-request", "Query keys must be non-empty and bounded.");
    }
    const value = query[key];
    if (value === undefined) continue;
    let values: readonly AccountingApiQueryScalar[];
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      values = [value];
    } else if (isQueryScalarArray(value)) {
      values = value;
    } else {
      throw new AccountingApiClientError("invalid-request", "Query values must be strings, finite numbers, booleans, or arrays of those values.");
    }
    if (values.length > 128) {
      throw new AccountingApiClientError("invalid-request", "A query key may contain at most 128 values.");
    }
    for (const item of values) {
      if ((typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean") ||
          (typeof item === "number" && !Number.isFinite(item)) ||
          (typeof item === "string" && item.length > 4_096)) {
        throw new AccountingApiClientError("invalid-request", "Query values must be supported, finite, and bounded.");
      }
      url.searchParams.append(key, String(item));
    }
  }
}

/**
 * Endpoint-specific API client that delegates transport and authorization to
 * the application. It owns URL safety and request composition, not credentials,
 * DTO validation, response envelopes, retries, or persistence.
 */
export class AccountingApiClient {
  private readonly endpointValue: URL;
  private readonly transport: AccountingApiTransport;
  private readonly authorizer: AccountingApiRequestAuthorizer | undefined;
  private readonly defaultHeaders: Readonly<Record<string, string>>;
  private initialized = false;
  private disposed = false;

  /** Construct a client for one explicit endpoint and injected transport. */
  public constructor(options: AccountingApiClientOptions) {
    if (options === null || typeof options !== "object" ||
        options.transport === null || typeof options.transport !== "object" ||
        typeof options.transport.send !== "function" ||
        (options.authorizer !== undefined &&
          (options.authorizer === null || typeof options.authorizer !== "object" ||
           typeof options.authorizer.authorize !== "function"))) {
      throw new AccountingApiClientError(
        "invalid-endpoint",
        "An API endpoint, a transport, and a valid optional authorizer are required.",
      );
    }
    this.endpointValue = parseEndpoint(options);
    this.transport = options.transport;
    this.authorizer = options.authorizer;
    this.defaultHeaders = mergeHeaders(options.defaultHeaders);
  }

  /** Returns a copy of the configured endpoint without caller credentials. */
  public get endpoint(): URL {
    return new URL(this.endpointValue.toString());
  }

  /** Initializes the endpoint client. No network request is made. */
  public async initialize(): Promise<void> {
    if (this.disposed) {
      throw new AccountingApiClientError("disposed", "The API client has been disposed.");
    }
    this.initialized = true;
  }

  /**
   * Resolve and send one endpoint-relative request.
   * Returns untrusted response data; service clients must perform runtime validation.
   */
  public async request<TData>(options: AccountingApiClientRequest): Promise<TData> {
    this.assertInitialized();
    if (options === null || typeof options !== "object" ||
        !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(options.method)) {
      throw new AccountingApiClientError("invalid-request", "A valid API request method and options object are required.");
    }
    validateRelativePath(options.path);
    let url: URL;
    try {
      url = new URL(options.path, this.endpointValue);
    } catch (cause: unknown) {
      throw new AccountingApiClientError("invalid-request", "The API request path could not be resolved.", { cause });
    }
    if (url.origin !== this.endpointValue.origin ||
        !url.pathname.startsWith(this.endpointValue.pathname)) {
      throw new AccountingApiClientError(
        "invalid-request",
        "The API request path cannot change origin or escape the configured endpoint base path.",
      );
    }
    appendQuery(url, options.query);
    // Reject malformed request headers before invoking an application authorizer.
    validateHeaders(options.headers);

    const requestWithoutHeaders: Omit<AccountingApiRequest, "headers"> = Object.freeze({
      method: options.method,
      url: new URL(url.toString()),
      ...(options.body === undefined ? {} : { body: options.body }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });

    let authorizedHeaders: Readonly<Record<string, string>> | undefined;
    if (this.authorizer !== undefined) {
      try {
        authorizedHeaders = await this.authorizer.authorize(requestWithoutHeaders);
      } catch (cause: unknown) {
        throw new AccountingApiClientError(
          "authorization-failed",
          "The API request authorizer failed.",
          { cause },
        );
      }
    }

    this.assertInitialized();
    const request: AccountingApiRequest = Object.freeze({
      ...requestWithoutHeaders,
      url: new URL(url.toString()),
      headers: mergeHeaders(this.defaultHeaders, options.headers, authorizedHeaders),
    });
    let response: AccountingApiResponse<TData>;
    try {
      response = await this.transport.send<TData>(request);
    } catch (cause: unknown) {
      throw new AccountingApiClientError(
        "transport-failed",
        "The API transport failed.",
        { cause },
      );
    }
    if (response === null || typeof response !== "object" ||
        !Number.isInteger(response.status) || response.status < 100 || response.status > 599 ||
        !Object.prototype.hasOwnProperty.call(response, "data")) {
      throw new AccountingApiClientError(
        "transport-failed",
        "The API transport returned an invalid response.",
      );
    }
    if (response.status < 200 || response.status >= 300) {
      throw new AccountingApiClientError(
        "http-error",
        "The API endpoint returned a non-success HTTP status.",
        { status: response.status },
      );
    }
    return response.data;
  }

  /** Dispose this API client; the injected transport remains caller-owned. */
  public async dispose(): Promise<void> {
    this.disposed = true;
    this.initialized = false;
  }

  private assertInitialized(): void {
    if (this.disposed) {
      throw new AccountingApiClientError("disposed", "The API client has been disposed.");
    }
    if (!this.initialized) {
      throw new AccountingApiClientError("not-initialized", "Initialize the API client before sending requests.");
    }
  }
}
