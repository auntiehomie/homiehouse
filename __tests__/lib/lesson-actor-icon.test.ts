import { drawsAsBar, iconShapeFor } from "@/lib/lesson-actor-icon";

const icon = (
  label: string,
  shape: Parameters<typeof iconShapeFor>[0]["shape"],
) => iconShapeFor({ label, shape });

describe("iconShapeFor", () => {
  it("draws wallets, keys and phrases as what they are, not generic boxes", () => {
    expect(icon("Wallet", "block")).toBe("wallet");
    expect(icon("Self-Custody Wallet", "shield")).toBe("wallet");
    expect(icon("Private Keys", "document")).toBe("key");
    expect(icon("Recovery Phrase", "document")).toBe("phrase");
    expect(icon("Movement Authority", "person")).toBe("key");
    expect(icon("Funds", "coin")).toBe("coin");
    expect(icon("Cold storage", "block")).toBe("vault");
  });

  it("gives the DAO governance scene distinct, literal pictures", () => {
    expect(icon("Token Ownership", "shield")).toBe("ownership");
    expect(icon("Voting Design", "document")).toBe("ballot");
    expect(icon("Large Community", "network")).toBe("people");
    expect(icon("Multisig Tools", "key")).toBe("multisig");
    expect(icon("Decentralization at Scale", "shield")).toBe("network");
    expect(icon("Coordination", "bar")).toBe("link");
  });

  it("covers other common lesson subjects", () => {
    expect(icon("Phishing link", "document")).toBe("warning");
    expect(icon("AI Agent", "person")).toBe("agent");
    expect(icon("DAO Treasury", "block")).toBe("vault");
    expect(icon("Community Charter", "document")).toBe("gavel");
    expect(icon("Charter", "document")).toBe("gavel");
    expect(icon("Network State", "block")).toBe("globe");
    expect(icon("Host Country", "block")).toBe("globe");
    expect(icon("Payment API", "block")).toBe("server");
    expect(icon("Timelock", "lock")).toBe("clock");
    expect(icon("Voter", "person")).toBe("ballot");
  });

  it("draws a business branch as a building that can open, not a server", () => {
    expect(icon("New Branch", "server")).toBe("building");
    expect(icon("Bank Branch", "block")).toBe("building");
    expect(icon("Head Office", "server")).toBe("building");
    expect(icon("Git Branch", "server")).toBe("server");
    expect(icon("Store of Value", "coin")).toBe("coin");
  });

  it("draws the branch-audit card literally", () => {
    expect(icon("Forensic Accountant", "person")).toBe("person");
    expect(icon("Forensic Accountant", "search")).toBe("person");
    expect(icon("Financial Records", "block")).toBe("document");
    expect(icon("Hidden Liabilities", "warning")).toBe("bill");
    expect(icon("New Branch", "server")).toBe("building");
  });

  it("uses literal pictures for audits, charts and debts", () => {
    expect(icon("Security Audit", "shield")).toBe("search");
    expect(icon("Due Diligence", "document")).toBe("search");
    expect(icon("Price Chart", "bar")).toBe("chart");
    expect(icon("Market Data", "block")).toBe("chart");
    expect(icon("Outstanding Loan", "coin")).toBe("bill");
    expect(icon("Flash Loan Attack", "coin")).toBe("warning");
  });

  it("keeps people as people and unmatched labels as declared", () => {
    expect(icon("Account Holder", "person")).toBe("person");
    expect(icon("Block 101", "block")).toBe("block");
  });

  it("uses bars only for measured quantities", () => {
    expect(drawsAsBar({ label: "Attack cost", shape: "bar" })).toBe(true);
    expect(drawsAsBar({ label: "Vote count", shape: "bar" })).toBe(true);
    expect(drawsAsBar({ label: "Coordination", shape: "bar" })).toBe(false);
    expect(icon("Attack cost", "bar")).toBe("bar");
    expect(icon("Momentum", "bar")).toBe("spark");
  });
});
