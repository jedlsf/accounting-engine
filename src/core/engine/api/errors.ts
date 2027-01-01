/** Stable error codes for endpoint construction and request failures. */
export type AccountingApiClientErrorCode =
  | "invalid-endpoint"
  | "invalid-request"
  | "not-initialized"
  | "disposed"
  | "authorization-failed"
  | "transport-failed"
  | "http-error";

/** Safe typed error from the transport-neutral API client. */
export class AccountingApiClientError extends Error {
  /** Machine-readable error category. */
  public readonly code: AccountingApiClientErrorCode;
  /** HTTP status for non-success responses; absent for local/transport errors. */
  public readonly status: number | undefined;
  /** Original error retained for diagnostics without copying request secrets into the message. */
  public override readonly cause: unknown;

  /** Create a typed API client error. */
  public constructor(
    code: AccountingApiClientErrorCode,
    message: string,
    options: { readonly status?: number; readonly cause?: unknown } = {},
  ) {
    super(message);
    this.name = "AccountingApiClientError";
    this.code = code;
    this.status = options.status;
    this.cause = options.cause;
  }
}
