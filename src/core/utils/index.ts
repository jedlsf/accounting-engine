import { MajikMoney } from "@thezelijah/majik-money";

/** Version-one JSON-safe MajikMoney value, preserving exact minor units. */
export interface SerializedMajikMoney {
  /** Stable serialization discriminator. */
  readonly schema: "majikah-accounting/majik-money";
  /** Explicit wire format version. */
  readonly version: 1;
  /** Currency code owned by MajikMoney. */
  readonly currencyCode: string;
  /** Exact integer minor units; never a floating-point major-unit amount. */
  readonly minorUnits: string;
}

/** Error raised when a supported utility receives malformed input. */
export class AccountingUtilityValidationError extends TypeError {
  /** Stable path identifying the invalid input. */
  public readonly path: string;
  /** Creates a utility validation error. */
  public constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "AccountingUtilityValidationError";
    this.path = path;
  }
}

/** Serializes MajikMoney without converting through floating-point major units. */
export function serializeMajikMoney(amount: MajikMoney): SerializedMajikMoney {
  if (!(amount instanceof MajikMoney)) {
    throw new AccountingUtilityValidationError("amount", "A MajikMoney instance is required.");
  }
  return Object.freeze({
    schema: "majikah-accounting/majik-money",
    version: 1,
    currencyCode: amount.currency.code,
    minorUnits: amount.toMinorString(),
  });
}

/** Parses an unknown value using the explicit MajikMoney wire schema and version. */
export function deserializeMajikMoney(value: unknown): MajikMoney {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new AccountingUtilityValidationError("value", "Expected a serialized MajikMoney object.");
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const expected = ["currencyCode", "minorUnits", "schema", "version"];
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    throw new AccountingUtilityValidationError("value", "Unexpected or missing serialized money properties.");
  }
  if (record.schema !== "majikah-accounting/majik-money" || record.version !== 1) {
    throw new AccountingUtilityValidationError("value.version", "Unsupported schema or version.");
  }
  if (typeof record.currencyCode !== "string" || !/^[A-Z]{3}$/.test(record.currencyCode)) {
    throw new AccountingUtilityValidationError("value.currencyCode", "Currency code must contain three uppercase letters.");
  }
  if (typeof record.minorUnits !== "string" || !/^-?(?:0|[1-9][0-9]{0,127})$/.test(record.minorUnits)) {
    throw new AccountingUtilityValidationError("value.minorUnits", "Minor units must be a bounded canonical integer string.");
  }
  try {
    return MajikMoney.fromMinor(record.minorUnits, record.currencyCode);
  } catch {
    throw new AccountingUtilityValidationError("value", "MajikMoney rejected the currency or minor-unit amount.");
  }
}
