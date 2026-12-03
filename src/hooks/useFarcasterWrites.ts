'use client';

/**
 * Cast, reaction and follow writes are signed locally with a scoped Hypersnap
 * signer and submitted to HomieHouse's Hypersnap relay.
 */

import { trackEvent } from '@/lib/analytics-events';
import { useCallback, useEffect, useState } from 'react';
import { castTypeForText } from '@/lib/cast-text';
import { fetchChannelParentUrl, fetchUserByUsername } from '@/lib/hypersnap';
import { encodeCastMentions } from '@/lib/cast-mention-encoding';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import { publishOptimisticCast } from '@/lib/optimistic-casts';
import { buildCastGalleryUrl } from '@/lib/cast-gallery';
import { ensureAuthHeaders, lastSessionFailureWasTemporary, PostingAuthorizationError, PostingTemporarilyUnavailableError, requestPostingAuthorization, requirePostingAuthHeaders } from '@/lib/client-auth';
import { ed25519 } from '@noble/curves/ed25519';
import {
  buildSignedMessage,
  hexToBytes,
  MessageType,
  ReactionType,
  type FarcasterSigner,
  type CastEmbed,
  type CastAddInput,
} from '@/lib/fc-message-builder';

async function submitMessage(message: Uint8Array): Promise<unknown> {
  const send = (auth: NonNullable<Awaited<ReturnType<typeof requirePostingAuthHeaders>>>) => fetch('/api/submit-cast', {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', ...auth },
    body: message as unknown as BodyInit,
  });
  let auth = await requirePostingAuthHeaders();
  let res = await send(auth);
  if (res.status === 401) {
    const refreshedAuth = await ensureAuthHeaders('write:casts', { forceRefresh: true });
    if (!refreshedAuth) {
      if (lastSessionFailureWasTemporary()) throw new PostingTemporarilyUnavailableError();
      requestPostingAuthorization();
      throw new PostingAuthorizationError();
    }
    auth = refreshedAuth;
    res = await send(auth);
    if (res.status === 401) {
      requestPostingAuthorization();
      throw new PostingAuthorizationError();
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false || data?.success === false) {
    const detail = data?.details || data?.hub?.error_detail || data?.error || data?.hub?.errMsg || data?.hub?.message || `hub error ${res.status}`;
    throw new Error(detail);
  }
  return data;
}

function isEmbedLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /pro.?user.?feature|(?:too many|maximum|max(?:imum)?|limit|exceed\w*)[^\n]{0,48}embed|embed[^\n]{0,48}(?:limit|maximum|max|pro)/i.test(message);
}

const mentionFidCache = new Map<string, number | null>();

async function resolveMentionFid(username: string): Promise<number | null> {
  if (mentionFidCache.has(username)) return mentionFidCache.get(username)!;
  const data = await fetchUserByUsername(username);
  const user = data?.user;
  // Never tag a different account than the one typed.
  if (typeof user?.username === 'string' && user.username.toLowerCase() !== username) return null;
  const fid = Number(user?.fid);
  const resolved = Number.isSafeInteger(fid) && fid > 0 ? fid : null;
  // Only remember hits; a miss may be a transient node error.
  if (resolved) mentionFidCache.set(username, resolved);
  return resolved;
}

async function publishCastWithGalleryFallback(params: {
  fid: number;
  text: string;
  embeds: CastEmbed[];
  galleryImages?: string[];
  parent?: CastAddInput['parent'];
  signer: FarcasterSigner;
}): Promise<{ result: any; embeds: CastEmbed[]; galleryFallback: boolean }> {
  // "@username" only tags someone when it is sent as a protocol mention.
  const encoded = await encodeCastMentions(params.text, resolveMentionFid);
  const castType = castTypeForText(encoded.text);
  const publish = async (embeds: CastEmbed[]) => {
    const message = await buildSignedMessage(
      { type: MessageType.CAST_ADD, fid: params.fid, body: { castAddBody: {
        text: encoded.text,
        mentions: encoded.mentions.length ? encoded.mentions : undefined,
        mentionsPositions: encoded.mentions.length ? encoded.mentionsPositions : undefined,
        embeds: embeds.length ? embeds : undefined,
        parent: params.parent,
        type: castType,
      } } },
      params.signer,
    );
    return submitMessage(message);
  };

  try {
    return { result: await publish(params.embeds), embeds: params.embeds, galleryFallback: false };
  } catch (error) {
    const images = params.galleryImages?.slice(0, 4) ?? [];
    if (images.length < 3 || params.embeds.length < 3 || !isEmbedLimitError(error)) throw error;

    const galleryEmbeds: CastEmbed[] = [{ url: buildCastGalleryUrl(images) }];
    return { result: await publish(galleryEmbeds), embeds: galleryEmbeds, galleryFallback: true };
  }
}

export interface CastSubmissionResult {
  castHash: string;
  galleryFallback?: boolean;
}

export interface SubmitCastParams {
  text: string;
  embeds?: { url: string }[];
  /** Photos to preserve in a gallery if the node rejects four individual embeds. */
  galleryImages?: string[];
  channelKey?: string;
  parentUrl?: string;
}

export interface ReactionParams {
  targetCastHash: string;
  targetCastFid: number;
}

export interface ReplyParams {
  text: string;
  parentCastHash: string;
  parentCastFid: number;
  embeds?: { url: string }[];
  /** Photos to preserve in a gallery if the node rejects four individual embeds. */
  galleryImages?: string[];
}

export interface UseFarcasterWritesReturn {
  hasActiveSigner: boolean;
  requestSigner: () => Promise<void>;
  submitCast: (params: SubmitCastParams) => Promise<CastSubmissionResult>;
  likeCast: (params: ReactionParams) => Promise<void>;
  unlikeCast: (params: ReactionParams) => Promise<void>;
  recast: (params: ReactionParams) => Promise<void>;
  removeRecast: (params: ReactionParams) => Promise<void>;
  removeCast: (castHash: string) => Promise<void>;
  reply: (params: ReplyParams) => Promise<CastSubmissionResult>;
  deleteCast: (castHash: string) => Promise<void>;
  follow: (targetFid: number) => Promise<void>;
  unfollow: (targetFid: number) => Promise<void>;
  signerApprovalUrl: null;
  checkSignerStatus: () => Promise<void>;
  /** Returns the approved private key hex for this FID, or null if not available */
  getPrivateKeyHex: () => string | null;
}

export function useFarcasterWrites(): UseFarcasterWritesReturn {
  const { fid: rawFid, username, displayName, pfpUrl } = useFarcasterAuth()
  const fid = rawFid ?? 0
  const [hasActiveSigner, setHasActiveSigner] = useState(false)

  const refreshSignerState = useCallback(() => {
    if (!fid) { setHasActiveSigner(false); return; }
    try {
      const raw = localStorage.getItem(`signer_${fid}`);
      if (raw) {
        const data = JSON.parse(raw);
        setHasActiveSigner(data.status === 'approved' && !!data.private_key);
      } else {
        setHasActiveSigner(false);
      }
    } catch { setHasActiveSigner(false); }
  }, [fid]);

  useEffect(() => {
    refreshSignerState();
    window.addEventListener('hh:signer:approved', refreshSignerState);
    return () => window.removeEventListener('hh:signer:approved', refreshSignerState);
  }, [refreshSignerState]);

  const getSigner = useCallback(async (): Promise<FarcasterSigner> => {
    if (!fid) throw new Error('Connect your Farcaster account first.');

    const raw = localStorage.getItem(`signer_${fid}`);
    if (!raw) {
      window.dispatchEvent(new CustomEvent('hh:request:signer', { detail: { fid } }));
      throw new Error('Set up a Hypersnap signer to publish from HomieHouse.');
    }

    const data = JSON.parse(raw);
    if (data.status !== 'approved') {
      window.dispatchEvent(new CustomEvent('hh:request:signer', { detail: { fid } }));
      throw new Error('Set up a Hypersnap signer to publish from HomieHouse.');
    }

    if (!data.private_key) throw new Error('Signer key missing. Please sign out and sign in again.');

    const privateKeyBytes = hexToBytes(data.private_key);
    const publicKeyBytes = ed25519.getPublicKey(privateKeyBytes);

    return {
      publicKey: publicKeyBytes,
      sign: async (hash: Uint8Array) => ed25519.sign(hash, privateKeyBytes),
    };
  }, [fid]);

  const requestSigner = useCallback(async () => {
    window.dispatchEvent(new CustomEvent('hh:request:signer', { detail: { fid } }));
  }, [fid]);

  const submitCast = useCallback(async (params: SubmitCastParams): Promise<CastSubmissionResult> => {
    const signer = await getSigner();
    const embeds: CastEmbed[] = params.embeds?.map((e) => ({ url: e.url })) ?? [];
    const resolvedParentUrl = params.parentUrl || (params.channelKey ? await fetchChannelParentUrl(params.channelKey) : undefined);
    const published = await publishCastWithGalleryFallback({
      fid,
      text: params.text,
      embeds,
      galleryImages: params.galleryImages,
      parent: resolvedParentUrl ? { url: resolvedParentUrl } : undefined,
      signer,
    });
    const result: any = published.result;
    const castHash = result?.hash ?? result?.cast?.hash ?? result?.data?.hash ?? '';
    if (typeof castHash === 'string' && castHash) {
      publishOptimisticCast({
        hash: castHash,
        text: params.text,
        timestamp: Date.now(),
        author: {
          fid,
          username: username || undefined,
          display_name: displayName || undefined,
          pfp_url: pfpUrl || undefined,
        },
        embeds: published.embeds.map((embed) => ({ url: 'url' in embed ? embed.url : '' })),
        channel: params.channelKey ? { id: params.channelKey } : undefined,
        optimistic: true,
      });
    }
    trackEvent('cast_posted', {
      kind: embeds.some((e) => 'url' in e && /\/(conversations|cast)\/0x[0-9a-f]/i.test(e.url)) ? 'quote' : 'cast',
      in_channel: Boolean(resolvedParentUrl),
      has_media: Boolean(params.galleryImages?.length) || embeds.length > 0,
    });
    return { castHash, galleryFallback: published.galleryFallback };
  }, [getSigner, fid, username, displayName, pfpUrl]);

  const likeCast = useCallback(async (params: ReactionParams): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.REACTION_ADD, fid, body: { reactionBody: {
        type: ReactionType.LIKE,
        target: { castId: { fid: params.targetCastFid, hash: hexToBytes(params.targetCastHash) } },
      } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const unlikeCast = useCallback(async (params: ReactionParams): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.REACTION_REMOVE, fid, body: { reactionBody: {
        type: ReactionType.LIKE,
        target: { castId: { fid: params.targetCastFid, hash: hexToBytes(params.targetCastHash) } },
      } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const recast = useCallback(async (params: ReactionParams): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.REACTION_ADD, fid, body: { reactionBody: {
        type: ReactionType.RECAST,
        target: { castId: { fid: params.targetCastFid, hash: hexToBytes(params.targetCastHash) } },
      } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const removeRecast = useCallback(async (params: ReactionParams): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.REACTION_REMOVE, fid, body: { reactionBody: {
        type: ReactionType.RECAST,
        target: { castId: { fid: params.targetCastFid, hash: hexToBytes(params.targetCastHash) } },
      } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const removeCast = useCallback(async (castHash: string): Promise<void> => {
    const normalizedHash = castHash.trim().replace(/^0x/i, '');
    if (!/^[0-9a-f]{40}$/i.test(normalizedHash)) {
      throw new Error('This cast has an invalid hash and cannot be deleted.');
    }
    const signer = await getSigner();
    const message = await buildSignedMessage(
      {
        type: MessageType.CAST_REMOVE,
        fid,
        body: { castRemoveBody: { targetHash: hexToBytes(normalizedHash) } },
      },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const reply = useCallback(async (params: ReplyParams): Promise<CastSubmissionResult> => {
    const signer = await getSigner();
    const embeds: CastEmbed[] = params.embeds?.map((e) => ({ url: e.url })) ?? [];
    const published = await publishCastWithGalleryFallback({
      fid,
      text: params.text,
      embeds,
      galleryImages: params.galleryImages,
      parent: { castId: { fid: params.parentCastFid, hash: hexToBytes(params.parentCastHash) } },
      signer,
    });
    const result: any = published.result;
    const castHash = result?.hash ?? result?.cast?.hash ?? result?.data?.hash ?? '';
    if (typeof castHash === 'string' && castHash) {
      publishOptimisticCast({
        hash: castHash,
        text: params.text,
        timestamp: Date.now(),
        author: {
          fid,
          username: username || undefined,
          display_name: displayName || undefined,
          pfp_url: pfpUrl || undefined,
        },
        embeds: published.embeds.map((embed) => ({ url: 'url' in embed ? embed.url : '' })),
        parent_hash: params.parentCastHash,
        parent_author: { fid: params.parentCastFid },
        optimistic: true,
      });
    }
    trackEvent('cast_posted', { kind: 'reply', in_channel: false, has_media: embeds.length > 0 });
    return { castHash, galleryFallback: published.galleryFallback };
  }, [getSigner, fid, username, displayName, pfpUrl]);

  const deleteCast = useCallback(async (castHash: string): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.CAST_REMOVE, fid, body: { castRemoveBody: { targetHash: hexToBytes(castHash) } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const follow = useCallback(async (targetFid: number): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.LINK_ADD, fid, body: { linkBody: { type: 'follow', targetFid } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const unfollow = useCallback(async (targetFid: number): Promise<void> => {
    const signer = await getSigner();
    const message = await buildSignedMessage(
      { type: MessageType.LINK_REMOVE, fid, body: { linkBody: { type: 'follow', targetFid } } },
      signer,
    );
    await submitMessage(message);
  }, [getSigner, fid]);

  const getPrivateKeyHex = useCallback((): string | null => {
    if (!fid) return null;
    try {
      const raw = localStorage.getItem(`signer_${fid}`);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (data.status === 'approved' && data.private_key) return data.private_key as string;
    } catch {}
    return null;
  }, [fid]);

  return {
    hasActiveSigner,
    requestSigner,
    submitCast,
    likeCast,
    unlikeCast,
    recast,
    removeRecast,
    removeCast,
    reply,
    deleteCast,
    follow,
    unfollow,
    signerApprovalUrl: null,
    checkSignerStatus: async () => {},
    getPrivateKeyHex,
  };
}
