/**
 * HomieHouse vault: end-to-end encryption for notes and drafts.
 *
 * - Each person has one random 256-bit vault key. It never leaves their
 *   devices unencrypted.
 * - The vault key is stored on the server only inside "wrappers": copies of it
 *   encrypted with a key derived from something only the person has, either a
 *   passkey (WebAuthn PRF output) or a printed recovery code.
 * - Every item is encrypted with AES-256-GCM under the vault key. The
 *   additional data binds the ciphertext to the person's FID and the item id,
 *   so the server cannot swap items between people or between ids.
 *
 * The server stores ciphertext, ivs, ids and timestamps. It cannot read the
 * contents. This module uses only WebCrypto, so it runs in browsers and Node.
 */

export const VAULT_VERSION = 1;

export type WrapperKind = "recovery" | "passkey";

export interface KeyWrapper {
  /** Random id for this wrapper. */
  id: string;
  kind: WrapperKind;
  /** HKDF salt, base64. For passkeys this is also the PRF input. */
  salt: string;
  /** AES-GCM iv, base64. */
  iv: string;
  /** The vault key encrypted with the wrapping key, base64. */
  wrapped: string;
  /** Passkey credential id, base64url. Passkey wrappers only. */
  credentialId?: string;
  createdAt: string;
}

export interface EncryptedItem {
  id: string;
  kind: "note" | "draft";
  iv: string;
  ciphertext: string;
  updatedAt: string;
  deleted?: boolean;
}

const subtle = () => {
  const c = globalThis.crypto;
  if (!c?.subtle)
    throw new Error("This browser cannot encrypt: WebCrypto is unavailable.");
  return c.subtle;
};

const enc = new TextEncoder();
const dec = new TextDecoder();

// ─── Encoding helpers ────────────────────────────────────────────────────────

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  return fromBase64(padded + "=".repeat((4 - (padded.length % 4)) % 4));
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function randomId(): string {
  return globalThis.crypto.randomUUID();
}

// ─── Recovery code ───────────────────────────────────────────────────────────
//
// 160 random bits as Crockford base32, grouped for printing:
//   HHV1-7K2M-Q9XD-…   (8 groups of 4)
// It deliberately looks nothing like a wallet recovery phrase, so people never
// learn to type wallet words into a website.

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const RECOVERY_PREFIX = "HHV1";
const RECOVERY_BYTES = 20;

export function encodeRecoveryCode(bytes: Uint8Array): string {
  if (bytes.length !== RECOVERY_BYTES)
    throw new Error("Recovery secret must be 20 bytes");
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  const groups = out.match(/.{4}/g) ?? [];
  return [RECOVERY_PREFIX, ...groups].join("-");
}

/** Accepts lowercase, spaces, missing dashes and the usual look-alikes (O→0, I/L→1). */
export function parseRecoveryCode(
  input: string,
): Uint8Array<ArrayBuffer> | null {
  let cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (cleaned.startsWith(RECOVERY_PREFIX))
    cleaned = cleaned.slice(RECOVERY_PREFIX.length);
  if (cleaned.length !== 32) return null;
  const out = new Uint8Array(RECOVERY_BYTES);
  let bits = 0;
  let value = 0;
  let index = 0;
  for (const char of cleaned) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) return null;
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      out[index++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return out;
}

export function generateRecoverySecret(): Uint8Array<ArrayBuffer> {
  return randomBytes(RECOVERY_BYTES);
}

// ─── Keys ────────────────────────────────────────────────────────────────────

export function generateVaultKeyBytes(): Uint8Array<ArrayBuffer> {
  return randomBytes(32);
}

/** Imports raw vault key bytes. Non-extractable unless a caller needs to re-wrap. */
export function importVaultKey(
  raw: Uint8Array<ArrayBuffer>,
  extractable = false,
): Promise<CryptoKey> {
  return subtle().importKey("raw", raw, { name: "AES-GCM" }, extractable, [
    "encrypt",
    "decrypt",
  ]);
}

async function deriveWrappingKey(
  secret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  kind: WrapperKind,
): Promise<CryptoKey> {
  const ikm = await subtle().importKey("raw", secret, "HKDF", false, [
    "deriveKey",
  ]);
  return subtle().deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info: enc.encode(`homiehouse-vault-v${VAULT_VERSION}:${kind}`),
    },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

const wrapAad = (fid: number) =>
  enc.encode(`hh-vault-wrap:v${VAULT_VERSION}:${fid}`);

export async function wrapVaultKey(params: {
  vaultKey: Uint8Array<ArrayBuffer>;
  secret: Uint8Array<ArrayBuffer>;
  kind: WrapperKind;
  fid: number;
  /** Required for passkeys: the PRF input that produced `secret`. */
  salt?: Uint8Array<ArrayBuffer>;
  credentialId?: string;
}): Promise<KeyWrapper> {
  const salt = params.salt ?? randomBytes(32);
  const iv = randomBytes(12);
  const wrappingKey = await deriveWrappingKey(params.secret, salt, params.kind);
  const wrapped = new Uint8Array(
    await subtle().encrypt(
      { name: "AES-GCM", iv, additionalData: wrapAad(params.fid) },
      wrappingKey,
      params.vaultKey,
    ),
  );
  return {
    id: randomId(),
    kind: params.kind,
    salt: toBase64(salt),
    iv: toBase64(iv),
    wrapped: toBase64(wrapped),
    ...(params.credentialId ? { credentialId: params.credentialId } : {}),
    createdAt: new Date().toISOString(),
  };
}

/** Returns the raw vault key, or throws if the secret is wrong. */
export async function unwrapVaultKey(
  wrapper: KeyWrapper,
  secret: Uint8Array<ArrayBuffer>,
  fid: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const wrappingKey = await deriveWrappingKey(
    secret,
    fromBase64(wrapper.salt),
    wrapper.kind,
  );
  try {
    const raw = await subtle().decrypt(
      {
        name: "AES-GCM",
        iv: fromBase64(wrapper.iv),
        additionalData: wrapAad(fid),
      },
      wrappingKey,
      fromBase64(wrapper.wrapped),
    );
    return new Uint8Array(raw);
  } catch {
    throw new VaultUnlockError();
  }
}

export class VaultUnlockError extends Error {
  constructor() {
    super("That recovery code or passkey does not open this vault.");
    this.name = "VaultUnlockError";
  }
}

// ─── Items ───────────────────────────────────────────────────────────────────

const itemAad = (fid: number, id: string, kind: string) =>
  enc.encode(`hh-vault-item:v${VAULT_VERSION}:${fid}:${kind}:${id}`);

export async function encryptItem<T>(params: {
  key: CryptoKey;
  fid: number;
  id: string;
  kind: EncryptedItem["kind"];
  value: T;
  updatedAt: string;
}): Promise<EncryptedItem> {
  const iv = randomBytes(12);
  const plaintext = enc.encode(JSON.stringify(params.value));
  const ciphertext = new Uint8Array(
    await subtle().encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: itemAad(params.fid, params.id, params.kind),
      },
      params.key,
      plaintext,
    ),
  );
  return {
    id: params.id,
    kind: params.kind,
    iv: toBase64(iv),
    ciphertext: toBase64(ciphertext),
    updatedAt: params.updatedAt,
  };
}

export async function decryptItem<T>(params: {
  key: CryptoKey;
  fid: number;
  item: EncryptedItem;
}): Promise<T> {
  const { item } = params;
  const plaintext = await subtle().decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(item.iv),
      additionalData: itemAad(params.fid, item.id, item.kind),
    },
    params.key,
    fromBase64(item.ciphertext),
  );
  return JSON.parse(dec.decode(plaintext)) as T;
}
