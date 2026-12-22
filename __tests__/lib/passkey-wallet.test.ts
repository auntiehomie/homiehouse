import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  encodeWalletRecoveryCode,
  isCredentialId,
  isP256PublicKey,
  parseWalletRecoveryCode,
  recoveryCodeCheck,
  splitPublicKey,
} from "@/lib/passkey-wallet/shared";
import { checkBundlerRequest } from "@/lib/passkey-wallet/bundler-policy";
import { parseNewWallet, parsePasskeyUpdate } from "@/lib/passkey-wallet/server";

const PUBLIC_KEY = `0x${"11".repeat(32)}${"22".repeat(32)}` as const;
const WALLET = "0x1111111111111111111111111111111111111111";

describe("wallet recovery code", () => {
  it("round-trips a key and keeps the same address", () => {
    for (let i = 0; i < 20; i++) {
      const key = generatePrivateKey();
      const code = encodeWalletRecoveryCode(key);
      expect(code).toMatch(/^HHW1(-[0-9A-HJKMNP-TV-Z]{4}){13}$/);
      const parsed = parseWalletRecoveryCode(code);
      expect(parsed).toBe(key);
      expect(privateKeyToAccount(parsed!).address).toBe(privateKeyToAccount(key).address);
    }
  });

  it("keeps leading zero bytes", () => {
    const key = `0x00000000${"ab".repeat(28)}` as const;
    expect(parseWalletRecoveryCode(encodeWalletRecoveryCode(key))).toBe(key);
  });

  it("forgives lowercase, spaces, missing dashes and look-alike letters", () => {
    const key = generatePrivateKey();
    const code = encodeWalletRecoveryCode(key);
    const messy = code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    expect(parseWalletRecoveryCode(messy)).toBe(key);
    expect(parseWalletRecoveryCode(code.replace("HHW1-", ""))).toBe(key);
  });

  it("rejects codes that are the wrong length, have bad characters, or overflow", () => {
    expect(parseWalletRecoveryCode("HHW1-ABCD")).toBeNull();
    expect(parseWalletRecoveryCode(`HHW1-${"U".repeat(52)}`)).toBeNull();
    expect(parseWalletRecoveryCode(`HHW1-${"Z".repeat(52)}`)).toBeNull();
  });

  it("does not look like the vault's code", () => {
    expect(encodeWalletRecoveryCode(generatePrivateKey()).startsWith("HHV1")).toBe(false);
  });

  it("uses the last group as the saved-it check", () => {
    const code = encodeWalletRecoveryCode(generatePrivateKey());
    expect(recoveryCodeCheck(code)).toBe(code.slice(-4));
  });
});

describe("passkey details", () => {
  it("accepts only 64-byte public keys and base64url credential ids", () => {
    expect(isP256PublicKey(PUBLIC_KEY)).toBe(true);
    expect(isP256PublicKey(`0x04${PUBLIC_KEY.slice(2)}`)).toBe(false);
    expect(isP256PublicKey("0x1234")).toBe(false);
    expect(isCredentialId("abc_DEF-123")).toBe(true);
    expect(isCredentialId("abc def")).toBe(false);
    expect(isCredentialId("")).toBe(false);
  });

  it("splits the key into x and y", () => {
    expect(splitPublicKey(PUBLIC_KEY)).toEqual({
      x: BigInt(`0x${"11".repeat(32)}`),
      y: BigInt(`0x${"22".repeat(32)}`),
    });
  });

  it("validates new wallet and update bodies", () => {
    const recovery = privateKeyToAccount(generatePrivateKey()).address;
    expect(
      parseNewWallet({ address: WALLET, credentialId: "abc", publicKey: PUBLIC_KEY, recoveryAddress: recovery }),
    ).toMatchObject({ credentialId: "abc", recoveryAddress: recovery });
    expect(parseNewWallet({ address: "nope", credentialId: "abc", publicKey: PUBLIC_KEY, recoveryAddress: recovery })).toBeNull();
    expect(parseNewWallet(null)).toBeNull();
    expect(parsePasskeyUpdate({ credentialId: "abc", publicKey: PUBLIC_KEY })).not.toBeNull();
    expect(parsePasskeyUpdate({ credentialId: "abc", publicKey: "0x12" })).toBeNull();
  });
});

describe("bundler policy", () => {
  it("allows read-only methods without a wallet", () => {
    expect(checkBundlerRequest({ method: "eth_getUserOperationReceipt", params: ["0x1"] }, null)).toEqual({
      ok: true,
      sends: false,
    });
  });

  it("only lets your own wallet send or estimate", () => {
    const op = (sender: string) => ({ method: "eth_sendUserOperation", params: [{ sender }, "0xEP"] });
    expect(checkBundlerRequest(op(WALLET), WALLET)).toEqual({ ok: true, sends: true });
    expect(checkBundlerRequest(op(WALLET.toUpperCase().replace("0X", "0x")), WALLET).ok).toBe(true);
    expect(checkBundlerRequest(op("0x2222222222222222222222222222222222222222"), WALLET).ok).toBe(false);
    expect(checkBundlerRequest(op(WALLET), null).ok).toBe(false);
    expect(
      checkBundlerRequest({ method: "eth_estimateUserOperationGas", params: [{ sender: WALLET }] }, WALLET),
    ).toEqual({ ok: true, sends: false });
  });

  it("refuses other methods, batches and bad shapes", () => {
    expect(checkBundlerRequest({ method: "eth_sendRawTransaction", params: [] }, WALLET).ok).toBe(false);
    expect(checkBundlerRequest([{ method: "eth_chainId" }], WALLET).ok).toBe(false);
    expect(checkBundlerRequest({ method: "eth_chainId", params: "x" }, WALLET).ok).toBe(false);
    expect(checkBundlerRequest(null, WALLET).ok).toBe(false);
  });
});
