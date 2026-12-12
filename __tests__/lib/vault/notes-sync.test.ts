import { diffNotes, mergeNotes } from "@/components/vault/useNotesVault";

const note = (id: string, updatedAt: string) => ({ id, updatedAt, title: id });

describe("mergeNotes", () => {
  it("moves device-only notes into the vault and keeps the newest edit", () => {
    const remote = [
      note("a", "2026-12-10T00:00:00Z"),
      note("b", "2026-12-12T00:00:00Z"),
    ];
    const local = [
      note("a", "2026-12-11T00:00:00Z"),
      note("b", "2026-12-01T00:00:00Z"),
      note("c", "2026-12-05T00:00:00Z"),
    ];
    const merged = mergeNotes(remote, local, new Set());
    expect(merged.map((n) => [n.id, n.updatedAt])).toEqual([
      ["b", "2026-12-12T00:00:00Z"],
      ["a", "2026-12-11T00:00:00Z"],
      ["c", "2026-12-05T00:00:00Z"],
    ]);
  });

  it("does not bring back a note deleted on another device", () => {
    const merged = mergeNotes(
      [],
      [note("gone", "2026-12-12T00:00:00Z")],
      new Set(["gone"]),
    );
    expect(merged).toEqual([]);
  });
});

describe("diffNotes", () => {
  it("uploads new and edited notes and deletes removed ones", () => {
    const baseline = new Map([
      ["a", "1"],
      ["b", "1"],
      ["gone", "1"],
    ]);
    const { upserts, deletes } = diffNotes(
      [note("a", "1"), note("b", "2"), note("new", "1")],
      baseline,
    );
    expect(upserts.map((n) => n.id)).toEqual(["b", "new"]);
    expect(deletes).toEqual(["gone"]);
  });

  it("finds nothing to do when everything is saved", () => {
    expect(diffNotes([note("a", "1")], new Map([["a", "1"]]))).toEqual({
      upserts: [],
      deletes: [],
    });
  });
});
