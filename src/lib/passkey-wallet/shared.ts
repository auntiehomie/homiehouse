/**
 * HomieHouse passkey wallet — pieces shared by the browser and the server.
 *
 * The wallet is a Safe smart account (v1.4.1, ERC-4337 EntryPoint v0.7):
 *   owner 1: the person's passkey, via Safe's WebAuthn shared signer
 *   owner 2: a recovery key that only the person holds (the recovery code)
 *   threshold 1: either owner can act alone
 *
 * No HomieHouse server or key is an owner. HomieHouse stores only public
 * data (addresses and the passkey's public key) so a person can find their
 * wallet again. See docs/EMBEDDED_EVM_WALLET.md.
 */

import { getAddress, isAddress, isHex, type Address, type Hex } from "viem";
import { entryPoint07Address } from "viem/account-abstraction";
import { baseSepolia } from "viem/chains";

/** Testnet only until the production gate in the docs. */
export const WALLET_CHAIN = baseSepolia;
export const SAFE_VERSION = "1.4.1" as const;
export const ENTRY_POINT = { address: entryPoint07Address, version: "0.7" } as const;

/** Safe's audited WebAuthn contracts (safe-modules), same address on every chain. */
export const SAFE_WEBAUTHN_SHARED_SIGNER: Address =
  "0x94a4F6affBd8975951142c3999aEAB7ecee555c2";
export const SAFE_P256_VERIFIER: Address =
  "0xA86e0054C51E4894D88762a017ECc5E5235f5DBA";
export const SAFE_4337_MODULE: Address =
  "0x75cf11467937ce3F2f357CE24ffc3DBF8fD5c226";

export const safeWebAuthnSharedSignerAbi = [
  {
    type: "function",
    name: "configure",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "signer",
        type: "tuple",
        components: [
          { name: "x", type: "uint256" },
          { name: "y", type: "uint256" },
          { name: "verifiers", type: "uint176" },
        ],
      },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getConfiguration",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [
      {
        name: "signer",
        type: "tuple",
        components: [
          { name: "x", type: "uint256" },
          { name: "y", type: "uint256" },
          { name: "verifiers", type: "uint176" },
        ],
      },
    ],
  },
] as const;

export const safe4337ExecuteAbi = [
  {
    type: "function",
    name: "executeUserOpWithErrorString",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "data", type: "bytes" },
      { name: "operation", type: "uint8" },
    ],
    outputs: [],
  },
] as const;

// ─── Public wallet record ────────────────────────────────────────────────────

/** Everything HomieHouse keeps about a wallet. All of it is public. */
export interface PasskeyWalletRecord {
  address: Address;
  chainId: number;
  /** The passkey that controls the wallet now. */
  credentialId: string;
  publicKey: Hex;
  /** The passkey the wallet was created with; fixes its address until deployed. */
  initialCredentialId: string;
  initialPublicKey: Hex;
  /** Address of the recovery key. The key itself never leaves the person. */
  recoveryAddress: Address;
  createdAt?: string;
  updatedAt?: string;
}

/** Uncompressed P-256 public key without the 04 prefix: x‖y, 64 bytes. */
export function isP256PublicKey(value: unknown): value is Hex {
  return (
    typeof value === "string" &&
    isHex(value, { strict: true }) &&
    value.length === 2 + 128
  );
}

/** WebAuthn credential ids are base64url, at most 1023 bytes. */
export function isCredentialId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 1400 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

export function checksum(value: unknown): Address | null {
  if (typeof value !== "string" || !isAddress(value, { strict: false }))
    return null;
  return getAddress(value);
}

/** Splits a 64-byte public key into the x and y the shared signer stores. */
export function splitPublicKey(publicKey: Hex): { x: bigint; y: bigint } {
  if (!isP256PublicKey(publicKey)) throw new Error("Invalid passkey public key");
  return {
    x: BigInt(`0x${publicKey.slice(2, 66)}`),
    y: BigInt(`0x${publicKey.slice(66)}`),
  };
}

// ─── Recovery code ───────────────────────────────────────────────────────────
//
// The recovery key (32 bytes) as Crockford base32, grouped for printing:
//   HHW1-XXXX-XXXX-…   (13 groups of 4)
// Like the vault's HHV1 code, it deliberately looks nothing like a 12/24-word
// wallet phrase, so people never learn to type wallet words into a website.
// It is a full owner of the wallet: whoever has it can move the funds.

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const RECOVERY_PREFIX = "HHW1";
const KEY_BYTES = 32;
const KEY_CHARS = Math.ceil((KEY_BYTES * 8) / 5); // 52

export function encodeWalletRecoveryCode(key: Hex): string {
  if (!isHex(key, { strict: true }) || key.length !== 2 + KEY_BYTES * 2)
    throw new Error("Recovery key must be 32 bytes");
  let value = BigInt(key);
  let out = "";
  for (let i = 0; i < KEY_CHARS; i++) {
    out = CROCKFORD[Number(value & 31n)] + out;
    value >>= 5n;
  }
  const groups = out.match(/.{4}/g) ?? [];
  return [RECOVERY_PREFIX, ...groups].join("-");
}

/** Accepts lowercase, spaces, missing dashes and the usual look-alikes (O→0, I/L→1). */
export function parseWalletRecoveryCode(input: string): Hex | null {
  let cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (cleaned.startsWith(RECOVERY_PREFIX))
    cleaned = cleaned.slice(RECOVERY_PREFIX.length);
  if (cleaned.length !== KEY_CHARS) return null;
  let value = 0n;
  for (const char of cleaned) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) return null;
    value = (value << 5n) | BigInt(digit);
  }
  // 52 chars carry 260 bits; the top 4 must be zero for a 32-byte key.
  if (value >> BigInt(KEY_BYTES * 8) !== 0n) return null;
  return `0x${value.toString(16).padStart(KEY_BYTES * 2, "0")}` as Hex;
}

/** The last group, used to confirm the person saved the code. */
export function recoveryCodeCheck(code: string): string {
  return code.split("-").pop() ?? "";
}
