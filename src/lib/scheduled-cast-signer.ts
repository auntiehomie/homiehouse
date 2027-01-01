import { getPublicKeyAsync } from "@noble/ed25519";
import { decryptSignerKey } from "@/lib/signer-crypto";
import {
  lookupHypersnapSigner,
  type HypersnapSignerStatus,
} from "@/lib/hypersnap-signer-auth";

async function publicKeyOf(privateKeyHex: string): Promise<string> {
  const clean = privateKeyHex.replace(/^0x/i, "");
  const publicKey = await getPublicKeyAsync(Buffer.from(clean, "hex"));
  return `0x${Buffer.from(publicKey).toString("hex")}`;
}

/**
 * When a posting key stops working, or null when it never expires or the
 * network could not say. Used at schedule time to warn the user early.
 */
export async function signerKeyExpiry(
  fid: number,
  privateKeyHex: string,
): Promise<Date | null> {
  try {
    const { status, expiresAt } = await lookupHypersnapSigner(
      fid,
      await publicKeyOf(privateKeyHex),
    );
    return status === "active" && expiresAt ? new Date(expiresAt * 1000) : null;
  } catch {
    return null;
  }
}

/**
 * Whether the encrypted key stored with a scheduled cast can still post.
 * 'unavailable' means the network could not answer, not that the key is bad.
 */
export async function storedSignerStatus(
  fid: number,
  encryptedKey: string | null | undefined,
): Promise<HypersnapSignerStatus> {
  const privateKeyHex = encryptedKey ? decryptSignerKey(encryptedKey) : null;
  if (!privateKeyHex) return "inactive";
  try {
    return (await lookupHypersnapSigner(fid, await publicKeyOf(privateKeyHex)))
      .status;
  } catch {
    return "unavailable";
  }
}
