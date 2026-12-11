"use client";

/**
 * Change a profile picture: crop to a square, shrink, upload it, then publish
 * the URL to Hypersnap (USER_DATA_ADD, type PFP) so every client shows it.
 */

import { ensureAuthHeaders, getStoredSignerKey } from "@/lib/client-auth";
import {
  MAX_PFP_URL_BYTES,
  publishProfilePicture,
} from "@/lib/profile-publish";

export const PFP_SIZE = 512;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/** Center-crop to a square and resize to PFP_SIZE as JPEG. */
export async function squareProfileImage(
  file: Blob,
  size = PFP_SIZE,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = Math.round((bitmap.width - side) / 2);
    const sy = Math.round((bitmap.height - side) / 2);
    const target = Math.min(size, side);
    const canvas = document.createElement("canvas");
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot prepare the picture.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, target, target);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Could not encode the picture.")),
        "image/jpeg",
        0.9,
      ),
    );
  } finally {
    bitmap.close?.();
  }
}

function saveLocalPfp(fid: number, url: string): void {
  try {
    const raw = localStorage.getItem("hh_profile");
    const profile = raw ? JSON.parse(raw) : null;
    if (!profile || Number(profile.fid) !== fid) return;
    localStorage.setItem(
      "hh_profile",
      JSON.stringify({ ...profile, pfpUrl: url }),
    );
    window.dispatchEvent(new Event("hh:profile:updated"));
  } catch {
    /* ignore */
  }
}

export type ProfilePictureResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export async function changeProfilePicture(
  fid: number,
  file: File,
): Promise<ProfilePictureResult> {
  if (!file.type.startsWith("image/"))
    return { ok: false, error: "Choose an image file." };
  if (file.size > MAX_INPUT_BYTES)
    return { ok: false, error: "That image is too large (max 15 MB)." };
  const signerKey = getStoredSignerKey();
  if (!signerKey)
    return { ok: false, error: "Set up posting access on this device first." };

  let image: Blob;
  try {
    image = await squareProfileImage(file);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not read that image.",
    };
  }

  const auth = await ensureAuthHeaders("write:casts");
  if (!auth)
    return {
      ok: false,
      error:
        "HomieHouse could not start a posting session yet. Try again in a moment.",
    };
  const form = new FormData();
  form.append("file", new File([image], "profile.jpg", { type: "image/jpeg" }));
  form.append("fid", String(fid));
  const upload = await fetch("/api/upload-image", {
    method: "POST",
    headers: { ...auth },
    body: form,
  })
    .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
    .catch(() => ({ ok: false, data: {} as Record<string, unknown> }));
  const url = typeof upload.data?.url === "string" ? upload.data.url : "";
  if (!upload.ok || !url) {
    return {
      ok: false,
      error:
        (upload.data?.error as string) || "The picture could not be uploaded.",
    };
  }
  if (new TextEncoder().encode(url).length > MAX_PFP_URL_BYTES) {
    return {
      ok: false,
      error: "The uploaded picture link is too long for Hypersnap.",
    };
  }

  const published = await publishProfilePicture(fid, url, signerKey);
  if (!published.ok) return { ok: false, error: published.error };
  saveLocalPfp(fid, url);
  return { ok: true, url };
}
