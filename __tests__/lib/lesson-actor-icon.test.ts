import { iconShapeFor } from "@/lib/lesson-actor-icon";

describe("iconShapeFor", () => {
  it("draws wallets, keys and phrases as what they are, not generic boxes", () => {
    expect(iconShapeFor({ label: "Wallet", shape: "block" })).toBe("wallet");
    expect(
      iconShapeFor({ label: "Self-Custody Wallet", shape: "shield" }),
    ).toBe("wallet");
    expect(iconShapeFor({ label: "Private Keys", shape: "document" })).toBe(
      "key",
    );
    expect(iconShapeFor({ label: "Recovery Phrase", shape: "document" })).toBe(
      "phrase",
    );
    expect(iconShapeFor({ label: "Movement Authority", shape: "person" })).toBe(
      "key",
    );
    expect(iconShapeFor({ label: "Proof of Ownership", shape: "shield" })).toBe(
      "shield",
    );
    expect(iconShapeFor({ label: "Funds", shape: "coin" })).toBe("coin");
    expect(iconShapeFor({ label: "Cold storage", shape: "block" })).toBe(
      "lock",
    );
  });

  it("keeps people, bars and unmatched labels as declared", () => {
    expect(iconShapeFor({ label: "Account Holder", shape: "person" })).toBe(
      "person",
    );
    expect(iconShapeFor({ label: "Attack cost", shape: "bar" })).toBe("bar");
    expect(iconShapeFor({ label: "Block 101", shape: "block" })).toBe("block");
  });
});
