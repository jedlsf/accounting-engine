/** HTTP methods supported by the transport-neutral accounting API client. */
export type AccountingApiHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Request passed to a caller-injected API transport. */
export interface AccountingApiRequest {
  /** HTTP method selected by the service-specific API client. */
  readonly method: AccountingApiHttpMethod;
  /** Resolved, same-origin endpoint URL. */
  readonly url: URL;
  /** Final headers after default, request and authorizer precedence is applied. */
  readonly headers: Readonly<Record<string, string>>;
  /** Caller-supplied transport body; serialization is owned by the transport. */
  readonly body?: unknown;
  /** Optional caller cancellation signal. */
  readonly signal?: AbortSignal;
}

/** Response returned by a caller-injected API transport. */
export interface AccountingApiResponse<TData> {
  /** HTTP status code. */
  readonly status: number;
  /** Optional response headers selected by the transport. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Untrusted response payload; service clients must validate runtime shape. */
  readonly data: TData;
}

/**
 * Transport boundary injected by an application or service integration.
 * Implementations must not forward authorization headers across cross-origin
 * redirects. Redirect behavior is transport-owned and must be configured explicitly.
 */
export interface AccountingApiTransport {
  /** Send one request and return its unparsed response. */
  send<TData>(request: AccountingApiRequest): Promise<AccountingApiResponse<TData>>;
}

/** Per-request authorization hook; credentials and signing state remain caller-owned. */
export interface AccountingApiRequestAuthorizer {
  /** Resolve fresh authorization headers for this request. */
  authorize(
    request: Omit<AccountingApiRequest, "headers">,
  ): Promise<Readonly<Record<string, string>>>;
}

/** Construction options for one endpoint-specific API client. */
export interface AccountingApiClientOptions {
  /** Explicit absolute endpoint URL; query, fragment and user information are forbidden. */
  readonly endpoint: string | URL;
  /** Required caller-owned transport implementation. */
  readonly transport: AccountingApiTransport;
  /** Optional caller-owned authorizer invoked for every request. */
  readonly authorizer?: AccountingApiRequestAuthorizer;
  /** Headers applied before request and authorizer headers. */
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  /** Explicitly permit plain HTTP only for loopback development/test endpoints. */
  readonly allowInsecureLoopback?: boolean;
}

/** Scalar values supported by deterministic endpoint query construction. */
export type AccountingApiQueryScalar = string | number | boolean;

/** Values accepted in a query object; arrays create repeated query keys. */
export type AccountingApiQueryValue =
  | AccountingApiQueryScalar
  | readonly AccountingApiQueryScalar[]
  | undefined;

/** Request options supplied by an endpoint-specific API service. */
export interface AccountingApiClientRequest {
  /** Relative route path below the configured endpoint base path. */
  readonly path: string;
  /** HTTP method. */
  readonly method: AccountingApiHttpMethod;
  /** Request headers; override defaults but not authorizer headers. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Optional query values appended in sorted key order. */
  readonly query?: Readonly<Record<string, AccountingApiQueryValue>>;
  /** Optional caller-supplied body; no implicit JSON serialization is performed. */
  readonly body?: unknown;
  /** Optional cancellation signal forwarded to the transport. */
  readonly signal?: AbortSignal;
}
