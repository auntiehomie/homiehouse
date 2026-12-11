// BIGINT (int8, OID 20) arrives as a string by default. FIDs are BIGINT now
// (native Hypersnap FIDs exceed 32 bits) and code compares them as numbers, so
// parse int8 to a number when it fits in a JS safe integer; keep larger values
// as strings so nothing is silently rounded.
const INT8_OID = 20;
const INT8_ARRAY_OID = 1016;
export function parseInt8(value: string): number | string {
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : value;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withInt8Parser(base: {
  getTypeParser: (oid: number, format?: any) => any;
}) {
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getTypeParser: (oid: number, format?: any) => {
      if (format === "binary") return base.getTypeParser(oid, format);
      if (oid === INT8_OID) return parseInt8;
      if (oid === INT8_ARRAY_OID) {
        const parseArray = base.getTypeParser(oid, format);
        return (value: string) => {
          const parsed = parseArray(value);
          return Array.isArray(parsed)
            ? parsed.map((v) => (typeof v === "string" ? parseInt8(v) : v))
            : parsed;
        };
      }
      return base.getTypeParser(oid, format);
    },
  };
}
