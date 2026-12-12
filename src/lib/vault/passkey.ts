/**
 * Passkeys as vault keys, using the WebAuthn PRF extension.
 *
 * A passkey with PRF returns the same 32 secret bytes every time it is used
 * with the same input (salt). We feed those bytes into HKDF to unwrap the vault
 * key. Nothing about the passkey is verified by our server: it is used only as
 * a secret that lives in the person's password manager or device keychain.
 *
 * PRF is available in recent Chrome, Edge and Safari (iOS 18+, macOS 15+) with
 * iCloud Keychain, Google Password Manager and most security keys. Where it is
 * missing, the vault still works with the recovery code alone.
 */

import { fromBase64Url, randomBytes, toBase64Url } from "./crypto";

type PrfResults = { enabled?: boolean; results?: { first?: ArrayBuffer } };

function prfFrom(credential: PublicKeyCredential): PrfResults | undefined {
  const extensions = credential.getClientExtensionResults() as {
    prf?: PrfResults;
  };
  return extensions.prf;
}

export function passkeysSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials?.create === "function"
  );
}

export class PasskeyPrfUnsupportedError extends Error {
  constructor() {
    super(
      "This passkey or browser cannot unlock an encrypted vault. Use your recovery code instead.",
    );
    this.name = "PasskeyPrfUnsupportedError";
  }
}

/**
 * Asks one of the vault's passkeys for its PRF output, in a single prompt.
 * Each passkey has its own salt, so the salts are sent per credential.
 */
export async function evaluatePasskey(
  candidates: Array<{ credentialId: string; salt: Uint8Array<ArrayBuffer> }>,
): Promise<{ secret: Uint8Array<ArrayBuffer>; credentialId: string }> {
  if (!candidates.length)
    throw new Error("No passkey is set up for this vault.");
  const prf =
    candidates.length === 1
      ? { eval: { first: candidates[0].salt } }
      : {
          evalByCredential: Object.fromEntries(
            candidates.map((c) => [c.credentialId, { first: c.salt }]),
          ),
        };
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      rpId: window.location.hostname,
      userVerification: "required",
      allowCredentials: candidates.map((c) => ({
        type: "public-key" as const,
        id: fromBase64Url(c.credentialId),
      })),
      extensions: { prf } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("Passkey request was cancelled.");
  const first = prfFrom(credential)?.results?.first;
  if (!first) throw new PasskeyPrfUnsupportedError();
  return {
    secret: new Uint8Array(first),
    credentialId: toBase64Url(new Uint8Array(credential.rawId)),
  };
}

/**
 * Creates a passkey for the vault and returns its PRF output for `salt`.
 * Some platforms only report PRF support at creation and need a second
 * prompt to produce the secret.
 */
export async function createVaultPasskey(params: {
  fid: number;
  label: string;
  salt: Uint8Array<ArrayBuffer>;
}): Promise<{ secret: Uint8Array<ArrayBuffer>; credentialId: string }> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: "HomieHouse", id: window.location.hostname },
      user: {
        id: randomBytes(16),
        name: params.label,
        displayName: `HomieHouse vault (${params.label})`,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      extensions: {
        prf: { eval: { first: params.salt } },
      } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("Passkey creation was cancelled.");
  const credentialId = toBase64Url(new Uint8Array(credential.rawId));
  const prf = prfFrom(credential);
  if (prf?.results?.first)
    return { secret: new Uint8Array(prf.results.first), credentialId };
  if (prf?.enabled === false) throw new PasskeyPrfUnsupportedError();
  return evaluatePasskey([{ credentialId, salt: params.salt }]);
}
