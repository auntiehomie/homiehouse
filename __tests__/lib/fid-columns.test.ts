jest.mock("@/lib/db", () => ({
  sql: Object.assign(jest.fn(), { query: jest.fn() }),
}));
import { sql } from "@/lib/db";
import { widenFidColumns, widenFidColumnStatement } from "@/lib/fid-columns";
import { parseInt8 } from "@/lib/db-int8";

describe("FID column widening", () => {
  it("builds quoted ALTER statements for scalar and array columns", () => {
    expect(
      widenFidColumnStatement({
        table: "user_signers",
        column: "user_fid",
        array: false,
      }),
    ).toBe('ALTER TABLE "user_signers" ALTER COLUMN "user_fid" TYPE BIGINT');
    expect(
      widenFidColumnStatement({
        table: "lists",
        column: "member_fids",
        array: true,
      }),
    ).toBe('ALTER TABLE "lists" ALTER COLUMN "member_fids" TYPE BIGINT[]');
  });

  it("widens each narrow column and keeps going after a failure", async () => {
    (sql as unknown as jest.Mock).mockResolvedValue([
      { table_name: "a", column_name: "fid", udt_name: "int4" },
      { table_name: "b", column_name: "user_fid", udt_name: "int4" },
    ]);
    (sql.query as jest.Mock)
      .mockRejectedValueOnce(new Error("locked"))
      .mockResolvedValueOnce([]);
    const result = await widenFidColumns();
    expect(result.failed).toEqual([{ column: "a.fid", error: "locked" }]);
    expect(result.widened).toEqual(["b.user_fid"]);
  });
});

describe("BIGINT parsing", () => {
  it("returns numbers for safe integers, including native FIDs, and strings beyond 2^53", () => {
    expect(parseInt8("4294967437")).toBe(4294967437);
    expect(parseInt8("42")).toBe(42);
    expect(parseInt8("9007199254740993")).toBe("9007199254740993");
  });
});

describe("withInt8Parser", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { types } = require("pg");
  const { withInt8Parser } = jest.requireActual("@/lib/db-int8");
  const parsers = withInt8Parser(types);
  it("parses BIGINT and BIGINT[] to numbers and leaves other types alone", () => {
    expect(parsers.getTypeParser(20, "text")("4294967437")).toBe(4294967437);
    expect(parsers.getTypeParser(1016, "text")("{1,4294967437,NULL}")).toEqual([
      1,
      4294967437,
      null,
    ]);
    expect(parsers.getTypeParser(23, "text")("7")).toBe(7);
    expect(parsers.getTypeParser(25, "text")("x")).toBe("x");
  });
});
