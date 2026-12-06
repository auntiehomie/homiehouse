"use client";

import {
  isAuthorMuted,
  muteAccount,
  useMutedAccounts,
} from "@/lib/client-mutes";
import InlineAskHomie from "./InlineAskHomie";
import FeedLessonCard from "./learning/FeedLessonCard";
import MentionTextarea from "@/components/MentionTextarea";

import ReplyStickers from "@/components/ReplyStickers";

import {
  consumeFeedReturn,
  FEED_RETURN_TTL,
  feedSnapshotKey,
  readFeedReturn,
  readFeedSnapshot,
  saveFeedReturn as rememberFeedReturn,
  saveFeedSnapshot,
} from "@/lib/feed-session";
import { feedScrollHost, restoreFeedScroll } from "@/lib/feed-scroll";

import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import dynamic from "next/dynamic";
import UrlPreview from "./UrlPreview";
import EmbedRenderer, {
  findFarcasterCastUrls,
  parseFarcasterCastUrl,
} from "./EmbedRenderer";
import FarcasterCastEmbed from "./FarcasterCastEmbed";
import ConversationLearningLinks from "./ConversationLearningLinks";
import ParentCastBadge from "./ParentCastBadge";
import AICurationSuggestions from "./AICurationSuggestions";
import { getStoredFid, PostingAuthorizationError } from "@/lib/client-auth";
import { useFeedFreshness } from "@/hooks/useFeedFreshness";
import { FeedSkeleton } from "./Skeletons";
import AppIcon from "./AppIcon";
import { formatDistanceToNow } from "date-fns";
import { FeedScope } from "./FeedTrendingTabs";
import { useFarcasterWrites } from "@/hooks/useFarcasterWrites";
import HH2TipAction from "@/components/HH2TipAction";
import Link from "next/link";
import CastText from "@/components/CastText";
import { useRouter } from "next/navigation";
import { personalizePage, preferenceStorage } from "@/lib/like-curation";
import {
  forgetRecentInteraction,
  rememberRecentInteraction,
  loadRecentInteractions,
  type RecentInteractionType,
} from "@/lib/recent-interactions";
import {
  getPendingOptimisticCasts,
  listenForOptimisticCasts,
  reconcileOptimisticCasts,
  type OptimisticCast,
} from "@/lib/optimistic-casts";

// Heavy markdown libs loaded lazily — not needed until a cast with markdown renders
const LazyMarkdown = dynamic(
  async () => {
    const [{ default: ReactMarkdown }, { default: remarkGfm }] =
      await Promise.all([import("react-markdown"), import("remark-gfm")]);
    const Md = ({
      children,
      components,
    }: {
      children: string;
      components?: any;
    }) => (
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    );
    Md.displayName = "LazyMarkdown";
    return Md;
  },
  { ssr: false },
);

function ActionBtn({
  onClick,
  icon,
  label,
  active = false,
  disabled = false,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: active ? "rgba(255,255,255,0.08)" : "transparent",
        border: "none",
        color: active ? "var(--text-on-dark)" : "var(--muted-on-dark)",
        cursor: disabled ? "default" : "pointer",
        fontSize: 13,
        fontWeight: active ? 600 : 400,
        width: 36,
        height: 36,
        padding: 0,
        borderRadius: 999,
        transition: "background 0.15s, color 0.15s",
        flexShrink: 0,
        opacity: disabled ? 0.5 : 1,
      }}
      onMouseEnter={(e) => {
        if (!disabled) {
          e.currentTarget.style.background = "rgba(255,255,255,0.07)";
          e.currentTarget.style.color = "var(--text-on-dark)";
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active
          ? "rgba(255,255,255,0.08)"
          : "transparent";
        e.currentTarget.style.color = active
          ? "var(--text-on-dark)"
          : "var(--muted-on-dark)";
      }}
    >
      {icon}
      <span
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          padding: 0,
          margin: -1,
          overflow: "hidden",
          clip: "rect(0, 0, 0, 0)",
          whiteSpace: "nowrap",
          border: 0,
        }}
      >
        {label}
      </span>
    </button>
  );
}

interface FeedListProps {
  feedType: FeedScope;
  selectedChannel: string | null;
  hiddenCasts: Set<string>;
  onHideCast: (hash: string) => void;
}

export default function FeedList({
  feedType,
  selectedChannel,
  hiddenCasts,
  onHideCast,
}: FeedListProps) {
  // Mutes are persistent and shared across feeds (see lib/client-mutes).
  const muted = useMutedAccounts();
  const [items, setItems] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [pendingCasts, setPendingCasts] = useState<OptimisticCast[]>([]);
  const feedParams = new URLSearchParams({ feed_type: feedType });
  const viewerFid = getStoredFid();
  if (viewerFid) feedParams.set("fid", String(viewerFid));
  if (selectedChannel) feedParams.set("channel", selectedChannel);
  const { updates, checkedAt, checkError } = useFeedFreshness(
    `/api/feed?${feedParams}`,
    items,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [pullDist, setPullDist] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showPullRefreshHint, setShowPullRefreshHint] = useState(false);
  const pullRefreshHintShownRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);
  const PULL_THRESHOLD = 72;
  const [showActions, setShowActions] = useState<string | null>(null);
  const [likedCasts, setLikedCasts] = useState<Set<string>>(new Set());
  useEffect(() => {
    setLikedCasts(
      new Set(
        loadRecentInteractions(preferenceStorage(viewerFid))
          .filter((item) => item.type === "like")
          .map((item) => item.castHash),
      ),
    );
  }, [viewerFid]);
  const [recastedCasts, setRecastedCasts] = useState<Set<string>>(new Set());
  const [quotedCasts, setQuotedCasts] = useState<Set<string>>(new Set());
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStickers, setReplyStickers] = useState<string[]>([]);
  const [replyLoading, setReplyLoading] = useState(false);
  const [showRecastModal, setShowRecastModal] = useState<string | null>(null);
  const [showRecastAuthorFid, setShowRecastAuthorFid] = useState<number>(0);
  const [showRecastSnapshot, setShowRecastSnapshot] = useState<{
    text: string;
    authorUsername?: string;
    channelId?: string;
  } | null>(null);
  const [showQuoteModal, setShowQuoteModal] = useState<string | null>(null);
  const [quoteText, setQuoteText] = useState("");
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [curatingCast, setCuratingCast] = useState<string | null>(null);
  const [curateListName, setCurateListName] = useState("");
  const [curationFid, setCurationFid] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [curateLoading, setCurateLoading] = useState(false);
  const [savedNotes, setSavedNotes] = useState<Set<string>>(new Set());
  const [followedFids, setFollowedFids] = useState<Set<number>>(new Set());
  const [followingLoadingFids, setFollowingLoadingFids] = useState<Set<number>>(
    new Set(),
  );
  const [castFeedback, setCastFeedback] = useState<
    Record<string, "more" | "less">
  >({});

  useEffect(() => {
    if (!viewerFid || feedType !== "global") {
      setFollowedFids(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      const ids = new Set<number>();
      let cursor: string | null = null;
      for (let page = 0; page < 20; page++) {
        const params = new URLSearchParams({ fid: String(viewerFid) });
        if (cursor) params.set("cursor", cursor);
        const response = await fetch(`/api/friends?${params}`, {
          cache: "no-store",
        });
        if (!response.ok) break;
        const payload = await response.json();
        for (const user of payload.data || []) {
          const id = Number(user.fid ?? user.user?.fid);
          if (Number.isSafeInteger(id) && id > 0) ids.add(id);
        }
        cursor = payload.cursor || null;
        if (!cursor) break;
      }
      if (!cancelled) setFollowedFids(ids);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewerFid, feedType]);

  useEffect(() => {
    const feedback: Record<string, "more" | "less"> = {};
    for (const item of loadRecentInteractions(preferenceStorage(viewerFid))) {
      if (item.type === "more" || item.type === "less")
        feedback[item.castHash] = item.type;
    }
    setCastFeedback(feedback);
  }, [viewerFid]);

  const recordCastFeedback = (type: "more" | "less", cast: any) => {
    const hash = String(cast.hash || cast.id || "");
    if (!hash) return;
    const current = castFeedback[hash];
    const next = current === type ? undefined : type;
    const storage = preferenceStorage(viewerFid);
    if (current)
      forgetRecentInteraction(current as RecentInteractionType, hash, storage);
    if (next)
      rememberRecentInteraction(
        {
          type: next,
          castHash: hash,
          authorFid: Number(cast.author?.fid) || 0,
          text: String(cast.text || "").slice(0, 1000),
          authorUsername: cast.author?.username,
          channelId: cast.channel?.id,
        },
        storage,
      );
    setCastFeedback((previous) => {
      const updated = { ...previous };
      if (next) updated[hash] = next;
      else delete updated[hash];
      return updated;
    });
  };

  const manualRefreshRef = useRef(false);

  const router = useRouter();
  const {
    hasActiveSigner,
    requestSigner,
    submitCast,
    likeCast,
    unlikeCast,
    recast: recastFn,
    removeRecast,
    removeCast,
    reply: replyFn,
    follow,
  } = useFarcasterWrites();

  const handleDeleteCast = async (castHash: string) => {
    if (
      !viewerFid ||
      !window.confirm("Delete this cast? This action cannot be undone.")
    )
      return;
    setActionLoading(`delete-${castHash}`);
    try {
      await removeCast(castHash);
      setItems(
        (previous) =>
          previous?.filter(
            (item) => String(item.hash || item.id) !== castHash,
          ) ?? previous,
      );
      setPendingCasts((previous) =>
        previous.filter((item) => item.hash !== castHash),
      );
      setShowActions(null);
      setToast({ msg: "Cast deleted.", ok: true });
      setTimeout(() => setToast(null), 3000);
    } catch (error: any) {
      setToast({
        msg: error?.message || "Could not delete this cast.",
        ok: false,
      });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setActionLoading(null);
    }
  };

  const handleFollowAuthor = async (targetFid: number) => {
    if (!hasActiveSigner) {
      await requestSigner();
      return;
    }
    setFollowingLoadingFids((previous) => new Set(previous).add(targetFid));
    try {
      await follow(targetFid);
      setFollowedFids((previous) => new Set(previous).add(targetFid));
    } catch (error: any) {
      if (error instanceof PostingAuthorizationError) {
        setToast({
          msg: "Reconnect your wallet in the prompt to renew posting access, then try again.",
          ok: false,
        });
        setTimeout(() => setToast(null), 5000);
      } else alert(`Failed to follow: ${error?.message ?? error}`);
    } finally {
      setFollowingLoadingFids((previous) => {
        const next = new Set(previous);
        next.delete(targetFid);
        return next;
      });
    }
  };

  useEffect(() => {
    if (!viewerFid) {
      setPendingCasts([]);
      return;
    }
    setPendingCasts(getPendingOptimisticCasts(viewerFid));
    return listenForOptimisticCasts(viewerFid, (cast) => {
      setPendingCasts((current) =>
        [cast, ...current.filter((item) => item.hash !== cast.hash)].slice(
          0,
          30,
        ),
      );
    });
  }, [viewerFid]);

  // Get profile from localStorage
  const getProfile = () => {
    const storedProfile = localStorage.getItem("hh_profile");
    if (!storedProfile) return null;
    try {
      return JSON.parse(storedProfile);
    } catch {
      return null;
    }
  };

  const saveFeedReturn = (castHash: string) => {
    const container = feedContainerRef.current;
    if (!container || !Array.isArray(items)) return;
    const node = Array.from(
      container.querySelectorAll<HTMLElement>("[data-feed-cast-hash]"),
    ).find((element) => element.dataset.feedCastHash === castHash);
    rememberFeedReturn(
      {
        snapshotKey: feedSnapshotKey(feedType, selectedChannel),
        scrollY: Math.max(0, feedScrollHost(container).scrollTop),
        castOffset: node?.getBoundingClientRect().top ?? null,
        feedType,
        selectedChannel,
        castHash,
      },
      { items, cursor, hasMore },
    );
  };

  const openCastDetail = (castHash: string) => {
    saveFeedReturn(castHash);
    router.push(`/cast/${castHash}`);
  };

  const handleLike = async (
    castHash: string,
    authorFid: number,
    snapshot: { text: string; authorUsername?: string; channelId?: string },
  ) => {
    if (!hasActiveSigner) {
      await requestSigner();
      return;
    }
    setActionLoading(`like-${castHash}`);
    try {
      if (likedCasts.has(castHash)) {
        await unlikeCast({
          targetCastHash: castHash,
          targetCastFid: authorFid,
        });
        setLikedCasts((prev) => {
          const next = new Set(prev);
          next.delete(castHash);
          return next;
        });
        forgetRecentInteraction("like", castHash);
        forgetRecentInteraction(
          "like",
          castHash,
          preferenceStorage(getStoredFid()),
        );
      } else {
        await likeCast({ targetCastHash: castHash, targetCastFid: authorFid });
        setLikedCasts((prev) => new Set([...prev, castHash]));
        rememberRecentInteraction({
          type: "like",
          castHash,
          authorFid,
          ...snapshot,
        });
        rememberRecentInteraction(
          { type: "like", castHash, authorFid, ...snapshot },
          preferenceStorage(getStoredFid()),
        );
      }
    } catch (error: any) {
      console.error("Like error:", error);
      if (error instanceof PostingAuthorizationError) {
        setToast({
          msg: "Reconnect your wallet in the prompt to renew posting access, then try again.",
          ok: false,
        });
        setTimeout(() => setToast(null), 5000);
      } else alert(`Failed to like: ${error?.message ?? error}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleRecast = async (
    castHash: string,
    authorFid: number,
    snapshot: {
      text: string;
      authorUsername?: string;
      channelId?: string;
    } | null,
  ) => {
    if (!hasActiveSigner) {
      await requestSigner();
      return;
    }
    setActionLoading(`recast-${castHash}`);
    try {
      if (recastedCasts.has(castHash)) {
        await removeRecast({
          targetCastHash: castHash,
          targetCastFid: authorFid,
        });
        setRecastedCasts((prev) => {
          const next = new Set(prev);
          next.delete(castHash);
          return next;
        });
        forgetRecentInteraction("recast", castHash);
      } else {
        await recastFn({ targetCastHash: castHash, targetCastFid: authorFid });
        setRecastedCasts((prev) => new Set([...prev, castHash]));
        if (snapshot)
          rememberRecentInteraction({
            type: "recast",
            castHash,
            authorFid,
            ...snapshot,
          });
      }
    } catch (error: any) {
      console.error("Recast error:", error);
      if (error instanceof PostingAuthorizationError) {
        setToast({
          msg: "Reconnect your wallet in the prompt to renew posting access, then try again.",
          ok: false,
        });
        setTimeout(() => setToast(null), 5000);
      } else alert(`Failed to recast: ${error?.message ?? error}`);
    } finally {
      setActionLoading(null);
    }
  };

  const showToast = (msg: string, ok: boolean) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  };

  const handleReply = async (castHash: string, authorFid: number) => {
    if (!hasActiveSigner) {
      await requestSigner();
      return;
    }
    const text = replyText.trim();
    if (!text && !replyStickers.length) return;

    if (replyLoading) return;
    setReplyLoading(true);
    showToast("Sending reply…", true);

    try {
      await replyFn({
        text,
        parentCastHash: castHash,
        parentCastFid: authorFid,
        embeds: replyStickers.map((url) => ({ url })),
      });
      setReplyText("");
      setReplyStickers([]);
      setReplyingTo(null);
      showToast("Reply posted!", true);
    } catch (error: any) {
      console.error("Reply error:", error);
      showToast(
        error instanceof PostingAuthorizationError
          ? "Reconnect your wallet in the prompt to renew posting access, then retry."
          : `Failed: ${error?.message ?? "unknown error"}`,
        false,
      );
    } finally {
      setReplyLoading(false);
    }
  };

  const handleCurateCast = async (castHash: string, castData: any) => {
    const profile = getProfile();
    if (!profile?.fid) {
      alert("Please sign in to curate casts");
      return;
    }

    if (!curateListName.trim()) {
      alert("Please enter a list name");
      return;
    }

    setCurateLoading(true);
    try {
      const res = await fetch("/api/curate-cast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fid: profile.fid,
          listName: curateListName.trim(),
          castHash,
          castData: {
            authorFid: castData.authorFid,
            text: castData.text,
            timestamp: castData.timestamp,
          },
        }),
      });

      const data = await res.json();
      if (res.ok) {
        alert(
          data.alreadyAdded
            ? `Already in "${curateListName}"`
            : `✅ ${data.message}`,
        );
        setCurateListName("");
        setCuratingCast(null);
        setCurationFid(null);
      } else {
        alert(`Failed to curate: ${data.error || "Unknown error"}`);
      }
    } catch (error) {
      console.error("Curate error:", error);
      alert("Failed to curate cast");
    } finally {
      setCurateLoading(false);
    }
  };

  const handleQuoteCast = async (castHash: string) => {
    if (!hasActiveSigner) {
      await requestSigner();
      return;
    }
    if (!quoteText.trim()) {
      alert("Please add some text to your quote cast");
      return;
    }
    setQuoteLoading(true);
    try {
      const quotedCastUrl = `https://warpcast.com/~/conversations/${castHash}`;
      await submitCast({ text: quoteText, embeds: [{ url: quotedCastUrl }] });
      setQuoteText("");
      setShowQuoteModal(null);
      setQuotedCasts((prev) => new Set([...prev, castHash]));
      alert("Quote cast posted!");
    } catch (error: any) {
      console.error("Quote cast error:", error);
      alert(`Failed to post quote cast: ${error?.message ?? error}`);
    } finally {
      setQuoteLoading(false);
    }
  };

  // Signer approval handled natively via Ed25519 — no polling needed

  const initialFeedRequestRef = useRef<{
    url: string;
    promise: Promise<any>;
  } | null>(null);
  const resumedSnapshotRef = useRef<string | null>(null);

  // Resolve an in-tab return from the cached snapshot before the browser paints.
  // A passive effect briefly shows the feed at its default position before restoring it.
  useLayoutEffect(() => {
    let mounted = true;
    const cacheKey = feedSnapshotKey(feedType, selectedChannel);
    const isManualRefresh = manualRefreshRef.current;
    manualRefreshRef.current = false;

    setFeedError(null);
    // Reset pagination cursors
    setCursor(null);
    setHasMore(true);

    if (isManualRefresh) {
      resumedSnapshotRef.current = null;
      const pending = readFeedReturn();
      if (pending) consumeFeedReturn(pending);
    } else {
      const pending = readFeedReturn();
      // Strict Mode replays layout effects after scroll restoration consumes the marker.
      const isReturn =
        pending?.snapshotKey === cacheKey ||
        resumedSnapshotRef.current === cacheKey;
      const snapshot = readFeedSnapshot<any>(
        cacheKey,
        isReturn ? FEED_RETURN_TTL : 5 * 60 * 1000,
      );
      if (snapshot) {
        setItems(snapshot.items);
        setCursor(snapshot.cursor);
        setHasMore(snapshot.hasMore);
        // A return is a resume of the loaded pages, never a first-page refresh.
        if (isReturn) {
          resumedSnapshotRef.current = cacheKey;
          return () => {
            mounted = false;
          };
        }
      } else {
        setItems(null);
      }
    }

    (async () => {
      let res;
      let nextCursor: string | null = null;
      let fid: number | undefined = undefined;
      try {
        // Get FID from localStorage since auth-kit profile doesn't include it
        try {
          const storedProfile = localStorage.getItem("hh_profile");
          if (storedProfile) {
            const parsed = JSON.parse(storedProfile);
            fid = parsed?.fid;
          }
        } catch (e) {
          console.error("[FeedList] Error reading FID from localStorage:", e);
        }

        getProfile();

        // Build query params based on feed type and channel
        let url = `/api/feed?feed_type=${feedType}`;
        if (fid) url += `&fid=${encodeURIComponent(String(fid))}`;
        if (selectedChannel)
          url += `&channel=${encodeURIComponent(selectedChannel)}`;

        // Share the initial read across Strict Mode's setup/cleanup/setup replay.
        // Each effect still owns its state updates through its mounted guard.
        let request = initialFeedRequestRef.current;
        if (!request || request.url !== url || isManualRefresh) {
          const promise = fetch(url, { cache: "no-store" }).then(
            async (response) => {
              const json = await response.json().catch(() => ({}));
              if (!response.ok)
                throw new Error(
                  json.error || `Feed unavailable (${response.status})`,
                );
              return json;
            },
          );
          request = { url, promise };
          initialFeedRequestRef.current = request;
        }
        const json = await request.promise;
        if (initialFeedRequestRef.current === request)
          initialFeedRequestRef.current = null;

        res = json?.data ?? json;
        // The interaction-circle Community feed is chronological; don't reorder it.
        const isCircleFeed =
          json?.meta?.ranking?.version === "community-circle-v1";
        if (
          Array.isArray(res) &&
          (feedType === "community" || feedType === "global") &&
          !selectedChannel &&
          !isCircleFeed
        )
          res = personalizePage(res, fid);
        nextCursor = json?.cursor || null;
      } catch (e) {
        initialFeedRequestRef.current = null;
        console.error("[FeedList] Error fetching feed:", e);
        if (mounted) {
          setFeedError(
            e instanceof Error ? e.message : "Feed unavailable. Try again.",
          );
          setItems((previous) => previous ?? []);
        }
        return;
      }

      if (mounted) {
        setItems(res);
        setCursor(nextCursor);
        setHasMore(!!nextCursor);
        if (Array.isArray(res))
          saveFeedSnapshot(cacheKey, {
            items: res,
            cursor: nextCursor,
            hasMore: !!nextCursor,
            ts: Date.now(),
          });
      }

      if (mounted && feedType === "global" && fid && !selectedChannel) {
        const likedAuthors = [
          ...new Set(
            loadRecentInteractions(preferenceStorage(fid))
              .filter((item) => item.type === "like" && item.authorFid > 0)
              .map((item) => item.authorFid),
          ),
        ].slice(0, 3);
        if (likedAuthors.length) {
          fetch(`/api/discover-affinity?fids=${likedAuthors.join(",")}`, {
            cache: "no-store",
          })
            .then((response) => (response.ok ? response.json() : null))
            .then((payload) => {
              const affinityCasts = Array.isArray(payload?.casts)
                ? payload.casts
                : [];
              if (!mounted || !affinityCasts.length) return;
              setItems((previous) => {
                const known = new Set(
                  (previous || []).map((cast) => cast.hash || cast.id),
                );
                const merged = [
                  ...affinityCasts.filter(
                    (cast: any) => !known.has(cast.hash || cast.id),
                  ),
                  ...(previous || []),
                ];
                const personalized = personalizePage(merged, fid);
                saveFeedSnapshot(cacheKey, {
                  items: personalized,
                  cursor: nextCursor,
                  hasMore: !!nextCursor,
                  ts: Date.now(),
                });
                return personalized;
              });
            })
            .catch(() => {});
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [feedType, selectedChannel, refreshKey]);

  useLayoutEffect(() => {
    if (items === null || !feedContainerRef.current) return;
    const saved = readFeedReturn();
    if (
      !saved ||
      saved.snapshotKey !== feedSnapshotKey(feedType, selectedChannel)
    )
      return;
    return restoreFeedScroll(feedContainerRef.current, saved, () =>
      consumeFeedReturn(saved),
    );
  }, [items, feedType, selectedChannel]);

  useEffect(() => {
    if (!viewerFid || !Array.isArray(items)) return;
    const remaining = reconcileOptimisticCasts(viewerFid, items);
    setPendingCasts((current) => {
      if (
        current.length === remaining.length &&
        current.every((cast, index) => cast.hash === remaining[index]?.hash)
      ) {
        return current;
      }
      return remaining;
    });
  }, [viewerFid, items]);

  // loadMore: fetch next page and append
  const loadMore = async () => {
    if (loadingMore || !hasMore || !cursor) return;
    setLoadingMore(true);
    setFeedError(null);
    try {
      let fid: number | undefined = undefined;
      try {
        const storedProfile = localStorage.getItem("hh_profile");
        if (storedProfile) {
          const parsed = JSON.parse(storedProfile);
          fid = parsed?.fid;
        }
      } catch (e) {}

      let url = `/api/feed?feed_type=${feedType}&cursor=${encodeURIComponent(cursor)}`;
      if (fid) url += `&fid=${encodeURIComponent(String(fid))}`;
      if (selectedChannel)
        url += `&channel=${encodeURIComponent(selectedChannel)}`;

      const feedRes = await fetch(url, { cache: "no-store" });
      if (feedRes.ok) {
        const json = await feedRes.json();
        const rawItems = json?.data ?? json;
        const isCircleFeed =
          json?.meta?.ranking?.version === "community-circle-v1";
        const newItems =
          Array.isArray(rawItems) &&
          (feedType === "community" || feedType === "global") &&
          !selectedChannel &&
          !isCircleFeed
            ? personalizePage(rawItems, fid)
            : rawItems;
        const nextCursor = json?.cursor || null;
        if (Array.isArray(newItems)) {
          setItems((prev) => {
            const known = new Set(
              (prev ?? []).map((cast) => cast.hash || cast.id),
            );
            return [
              ...(prev ?? []),
              ...newItems.filter((cast) => !known.has(cast.hash || cast.id)),
            ];
          });
        }
        setCursor(nextCursor);
        setHasMore(!!nextCursor);
      } else {
        setFeedError(
          "Could not load older casts. Retry without losing your place.",
        );
      }
    } catch (e) {
      console.error("[FeedList] loadMore error:", e);
      setFeedError(
        "Could not load older casts. Retry without losing your place.",
      );
    } finally {
      setLoadingMore(false);
    }
  };

  // IntersectionObserver for infinite scroll sentinel
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMore &&
          !loadingMore &&
          !feedError
        ) {
          loadMore();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, cursor, feedError]);

  // Must be before any early returns — hooks can't be called conditionally
  const filteredItems = useMemo(() => {
    const result = (items || []).filter((it) => {
      const castHash = it.hash || it.id;
      if (isAuthorMuted(it.author ?? it.handle, muted)) return false;
      if (castHash && hiddenCasts.has(castHash)) return false;
      return true;
    });
    return result;
  }, [items, muted, hiddenCasts]);

  const displayItems = useMemo(() => {
    const visiblePending = pendingCasts.filter(
      (cast) =>
        !selectedChannel ||
        cast.channel?.id?.toLowerCase() === selectedChannel.toLowerCase(),
    );
    const knownHashes = new Set(
      filteredItems.map((cast) => cast.hash || cast.id),
    );
    return [
      ...visiblePending.filter((cast) => !knownHashes.has(cast.hash)),
      ...filteredItems,
    ];
  }, [filteredItems, pendingCasts, selectedChannel]);

  useEffect(() => {
    if (
      pullRefreshHintShownRef.current ||
      items === null ||
      displayItems.length === 0
    )
      return;
    pullRefreshHintShownRef.current = true;

    const supportsTouch =
      navigator.maxTouchPoints > 0 ||
      window.matchMedia("(pointer: coarse)").matches;
    if (!supportsTouch) return;

    try {
      if (
        localStorage.getItem("hh-onboarding-hint-eligible") !== "1" ||
        localStorage.getItem("hh-pull-refresh-hint-seen") === "1"
      )
        return;
      localStorage.setItem("hh-pull-refresh-hint-seen", "1");
    } catch {
      // Show the hint for this mount if browser storage is unavailable.
    }

    setShowPullRefreshHint(true);
    const timer = window.setTimeout(() => setShowPullRefreshHint(false), 2400);
    return () => window.clearTimeout(timer);
  }, [items, displayItems.length]);

  if (items === null && displayItems.length === 0)
    return (
      <div aria-busy="true" aria-live="polite">
        <FeedSkeleton count={3} />
      </div>
    );
  const refreshFeed = () => {
    manualRefreshRef.current = true;
    setRefreshKey((key) => key + 1);
  };
  if (!displayItems.length && items !== null)
    return (
      <div
        className="surface"
        style={{
          padding: "24px 16px",
          textAlign: "center",
          color: "var(--muted-on-dark)",
        }}
      >
        {feedError ||
          (selectedChannel
            ? `No casts found in #${selectedChannel}.`
            : feedType === "following"
              ? "Hypersnap returned no Following casts. Your follow graph or this node may be incomplete."
              : "No casts available right now. Try Refresh.")}
        <div>
          <button className="btn" onClick={refreshFeed}>
            Refresh feed
          </button>
        </div>
      </div>
    );

  const isAtFeedTop = () =>
    !!feedContainerRef.current &&
    feedScrollHost(feedContainerRef.current).scrollTop <= 1;
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = isAtFeedTop() ? e.touches[0].clientY : null;
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isAtFeedTop() || touchStartYRef.current === null) {
      touchStartYRef.current = null;
      setPullDist(0);
      return;
    }
    const dist = e.touches[0].clientY - touchStartYRef.current;
    setPullDist(Math.max(0, Math.min(dist, PULL_THRESHOLD * 1.5)));
  };
  const handleTouchEnd = () => {
    if (
      touchStartYRef.current !== null &&
      isAtFeedTop() &&
      pullDist >= PULL_THRESHOLD
    ) {
      manualRefreshRef.current = true;
      setIsRefreshing(true);
      setItems(null);
      setRefreshKey((k) => k + 1);
      setTimeout(() => {
        setIsRefreshing(false);
      }, 800);
    }
    touchStartYRef.current = null;
    setPullDist(0);
  };

  return (
    <>
      {showPullRefreshHint && (
        <div className="hh-pull-refresh-hint" role="status" aria-live="polite">
          Pull down to refresh
        </div>
      )}
      {(feedError ||
        checkError ||
        checkedAt ||
        (feedError && cursor) ||
        updates > 0) && (
        <div className="hh-feed-status" role="status">
          {(feedError || checkError || checkedAt) && (
            <span>
              {feedError ||
                checkError ||
                `Checked ${new Date(checkedAt!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
            </span>
          )}
          {feedError && cursor && (
            <button className="btn" onClick={loadMore} disabled={loadingMore}>
              Retry older casts
            </button>
          )}
          {updates > 0 && (
            <button className="btn" onClick={refreshFeed}>
              Load {updates} new casts
            </button>
          )}
        </div>
      )}
      {/* Non-blocking toast for reply/post feedback */}
      {toast && (
        <div
          onClick={() => {
            if (toast.msg === "Saved to Notes") router.push("/notes");
          }}
          style={{
            position: "fixed",
            bottom: "calc(90px + env(safe-area-inset-bottom, 0px))",
            left: "50%",
            transform: "translateX(-50%)",
            background: toast.ok
              ? "rgba(30,30,30,0.95)"
              : "rgba(180,30,30,0.95)",
            color: "#fff",
            padding: "10px 20px",
            borderRadius: 24,
            fontSize: 14,
            fontWeight: 500,
            zIndex: 20000,
            boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
            animation: "hhFadeIn 0.15s ease-out",
            whiteSpace: "normal",
            maxWidth: "calc(100vw - 24px)",
            overflowWrap: "anywhere",
            boxSizing: "border-box",
            cursor: toast.msg === "Saved to Notes" ? "pointer" : "default",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {toast.msg}
          {toast.msg === "Saved to Notes" && (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          )}
        </div>
      )}
      <style>{`@keyframes ptr-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      {/* Pull-to-refresh indicator */}
      <div
        style={{
          overflow: "hidden",
          height: isRefreshing ? 48 : Math.max(0, pullDist * 0.45),
          transition: pullDist === 0 ? "height 0.3s ease" : "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: "50%",
            border: "2.5px solid var(--accent)",
            borderTopColor: "transparent",
            transform: isRefreshing ? undefined : `rotate(${pullDist * 3}deg)`,
            animation: isRefreshing ? "ptr-spin 0.7s linear infinite" : "none",
            opacity: Math.min(1, pullDist / PULL_THRESHOLD),
          }}
        />
      </div>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClickCapture={(event) => {
          // Parent/quoted cast links stop bubbling and never call openCastDetail.
          // Save the containing feed card, whose hash differs from the link target.
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          const node = event.target instanceof Element ? event.target : null;
          const link = node?.closest<HTMLAnchorElement>("a[href]");
          const anchorHash = node?.closest<HTMLElement>("[data-feed-cast-hash]")
            ?.dataset.feedCastHash;
          if (
            anchorHash &&
            link &&
            link.target !== "_blank" &&
            new URL(link.href).pathname.startsWith("/cast/")
          )
            saveFeedReturn(anchorHash);
        }}
        ref={feedContainerRef}
        className="space-y-4 hh-feed-cards"
      >
        {displayItems.map((it, itemIndex) => {
          const rawTs = it.timestamp ?? it.ts ?? it.time ?? null;
          const authorObj =
            it.author && typeof it.author === "object" ? it.author : null;
          const rawUsername =
            authorObj?.username ||
            (typeof it.author === "string" ? it.author : null) ||
            it.handle ||
            null;
          // Don't show raw FID strings like "fid:234616" as a username
          const authorUsername =
            rawUsername && /^fid:\d+$/i.test(rawUsername) ? null : rawUsername;
          const authorFid = authorObj?.fid ?? null;
          // Navigate by username when available; fall back to FID so profile loads cleanly
          const profileHref = authorFid
            ? `/profile?fid=${encodeURIComponent(String(authorFid))}`
            : authorUsername
              ? `/profile?user=${encodeURIComponent(authorUsername)}`
              : "/feed";
          const authorName =
            authorObj?.display_name || authorUsername || "Unknown";
          const text =
            typeof it.text === "string"
              ? it.text
              : (it.body ??
                (typeof it.message === "string" ? it.message : null) ??
                JSON.stringify(it));
          const key =
            it.hash ||
            it.id ||
            JSON.stringify({ h: it.hash, t: rawTs, a: authorName }).slice(
              0,
              64,
            );
          let timeLabel = "";
          if (rawTs) {
            try {
              let date: Date;
              if (typeof rawTs === "number") {
                // seconds? milliseconds?
                date = new Date(rawTs > 1e12 ? rawTs : rawTs * 1000);
              } else {
                date = new Date(String(rawTs));
              }
              if (!isNaN(date.getTime())) {
                timeLabel = formatDistanceToNow(date, { addSuffix: true });
              } else {
                timeLabel = String(rawTs);
              }
            } catch (e) {
              timeLabel = String(rawTs);
            }
          }

          // If the body is nothing but Farcaster cast link(s), skip the raw-URL text
          // and let the quote-cast embed(s) below stand in for it.
          const allUrlsInText = text.match(/https?:\/\/[^\s]+/gi) ?? [];
          const fcCastUrlsInText = findFarcasterCastUrls(text);
          const textIsOnlyFcCastUrls =
            fcCastUrlsInText.length > 0 &&
            allUrlsInText.length === fcCastUrlsInText.length &&
            text.replace(/https?:\/\/[^\s]+/gi, "").trim() === "";

          return (
            <React.Fragment key={key}>
              {itemIndex === 3 && !selectedChannel && <FeedLessonCard />}
              <article
                key={key}
                data-feed-cast-hash={String(key)}
                className="surface"
                style={{ position: "relative" }}
              >
                {it.optimistic && (
                  <div
                    role="status"
                    style={{
                      color: "var(--muted-on-dark)",
                      fontSize: 12,
                      marginBottom: 8,
                    }}
                  >
                    Sent to Hypersnap · waiting for feed confirmation
                  </div>
                )}
                {feedType === "community" &&
                  Array.isArray(it.community_ranking?.reasons) && (
                    <details
                      style={{
                        fontSize: 12,
                        color: "var(--muted-on-dark)",
                        marginBottom: 8,
                      }}
                    >
                      <summary>Why this cast?</summary>
                      <ul>
                        {it.community_ranking.reasons.map((reason: string) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "start",
                    marginBottom: "4px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      alignItems: "start",
                      flex: 1,
                    }}
                  >
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      <Link href={profileHref}>
                        <img
                          src={authorObj?.pfp_url || "/default-avatar.png"}
                          alt={authorName}
                          style={{
                            width: "40px",
                            height: "40px",
                            borderRadius: "50%",
                            objectFit: "cover",
                            flexShrink: 0,
                          }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"%3E%3Crect fill="%23555" width="40" height="40"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-size="20" fill="%23fff"%3E?%3C/text%3E%3C/svg%3E';
                          }}
                        />
                      </Link>
                      {feedType === "global" &&
                        viewerFid &&
                        authorFid &&
                        !followedFids.has(Number(authorFid)) && (
                          <button
                            type="button"
                            aria-label={`Follow @${authorUsername || authorName}`}
                            title={`Follow @${authorUsername || authorName}`}
                            disabled={followingLoadingFids.has(
                              Number(authorFid),
                            )}
                            onClick={() =>
                              void handleFollowAuthor(Number(authorFid))
                            }
                            style={{
                              position: "absolute",
                              right: -4,
                              bottom: -4,
                              width: 24,
                              height: 24,
                              display: "grid",
                              placeItems: "center",
                              padding: 0,
                              border: "2px solid var(--surface)",
                              borderRadius: "50%",
                              background: "var(--accent)",
                              color: "#fff",
                              fontSize: 18,
                              lineHeight: 1,
                              fontWeight: 700,
                              cursor: "pointer",
                              opacity: followingLoadingFids.has(
                                Number(authorFid),
                              )
                                ? 0.6
                                : 1,
                            }}
                          >
                            {followingLoadingFids.has(Number(authorFid))
                              ? "…"
                              : "+"}
                          </button>
                        )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          gap: "5px",
                          flexWrap: "wrap",
                          minWidth: 0,
                        }}
                      >
                        <Link
                          href={profileHref}
                          style={{
                            fontWeight: 700,
                            textDecoration: "none",
                            color: "inherit",
                            whiteSpace: "nowrap",
                          }}
                          className="hover:text-white dark:hover:text-zinc-200 transition-colors"
                        >
                          {authorName}
                        </Link>
                        {authorUsername && (
                          <Link
                            href={profileHref}
                            style={{
                              fontSize: "13px",
                              color: "var(--muted-on-dark)",
                              textDecoration: "none",
                              whiteSpace: "nowrap",
                            }}
                          >
                            @{authorUsername}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      setShowActions(showActions === key ? null : key)
                    }
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--muted-on-dark)",
                      cursor: "pointer",
                      fontSize: "18px",
                      padding: "0 8px",
                      flexShrink: 0,
                    }}
                  >
                    ⋯
                  </button>
                </div>
                {showActions === key && (
                  <div
                    style={{
                      position: "absolute",
                      top: "8px",
                      right: "8px",
                      background: "var(--bg-dark)",
                      border: "1px solid var(--border)",
                      borderRadius: "8px",
                      padding: "8px",
                      zIndex: 10,
                      boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                    }}
                  >
                    {viewerFid &&
                      Number(authorFid) === viewerFid &&
                      !it.optimistic && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeleteCast(
                              String(it.hash || it.id || key),
                            )
                          }
                          disabled={actionLoading === `delete-${key}`}
                          style={{
                            display: "block",
                            width: "100%",
                            textAlign: "left",
                            padding: "8px 12px",
                            background: "transparent",
                            border: "none",
                            color: "#ef4444",
                            cursor: "pointer",
                            fontSize: "14px",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {actionLoading === `delete-${key}`
                            ? "Deleting…"
                            : "Delete cast"}
                        </button>
                      )}
                    <button
                      onClick={() => {
                        onHideCast(key);
                        setShowActions(null);
                      }}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "8px 12px",
                        background: "transparent",
                        border: "none",
                        color: "var(--foreground)",
                        cursor: "pointer",
                        fontSize: "14px",
                        whiteSpace: "nowrap",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "var(--surface)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                    >
                      Hide this cast
                    </button>
                    {Number(authorFid) > 0 && (
                      <button
                        onClick={() => {
                          void muteAccount({
                            fid: Number(authorFid),
                            username: authorUsername,
                            displayName: authorObj?.display_name ?? null,
                            pfpUrl: authorObj?.pfp_url ?? null,
                          });
                          setShowActions(null);
                        }}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 12px",
                          background: "transparent",
                          border: "none",
                          color: "var(--foreground)",
                          cursor: "pointer",
                          fontSize: "14px",
                          whiteSpace: "nowrap",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "var(--surface)")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "transparent")
                        }
                      >
                        Mute{" "}
                        {authorUsername ? `@${authorUsername}` : authorName}
                      </button>
                    )}
                  </div>
                )}
                {it.parent_hash && (
                  <ParentCastBadge parentHash={it.parent_hash} />
                )}
                {!textIsOnlyFcCastUrls && (
                  <div
                    onClick={() => {
                      if (!it.optimistic) openCastDetail(key);
                    }}
                    style={{
                      marginTop: 2,
                      wordBreak: "break-word",
                      overflowWrap: "break-word",
                      cursor: it.optimistic ? "default" : "pointer",
                    }}
                  >
                    <LazyMarkdown
                      components={{
                        a: ({ node: _node, href, ...props }: any) => (
                          <a
                            {...props}
                            href={href}
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              // Open via window.open — plain target="_blank" navigation is
                              // blocked inside the Farcaster mini-app webview.
                              e.preventDefault();
                              e.stopPropagation();
                              if (href) {
                                try {
                                  window.open(
                                    href,
                                    "_blank",
                                    "noopener,noreferrer",
                                  );
                                } catch {
                                  window.location.href = href;
                                }
                              }
                            }}
                            style={{
                              color: "var(--accent)",
                              textDecoration: "underline",
                              cursor: "pointer",
                            }}
                          />
                        ),
                        code: ({ node, inline, ...props }: any) =>
                          inline ? (
                            <code
                              {...props}
                              style={{
                                background: "rgba(255,255,255,0.1)",
                                padding: "2px 4px",
                                borderRadius: "3px",
                                fontSize: "0.9em",
                              }}
                            />
                          ) : (
                            <code
                              {...props}
                              style={{
                                display: "block",
                                background: "rgba(255,255,255,0.1)",
                                padding: "12px",
                                borderRadius: "6px",
                                overflowX: "auto",
                                fontSize: "0.9em",
                                margin: "8px 0",
                              }}
                            />
                          ),
                      }}
                    >
                      {text}
                    </LazyMarkdown>{" "}
                  </div>
                )}

                {/* Display embeds (images, videos, links, etc.) */}
                {Array.isArray(it.embeds) && it.embeds.length > 0 && (
                  <>
                    <div
                      style={{
                        marginTop: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      {it.embeds.map((embed: any, idx: number) => (
                        <EmbedRenderer key={idx} embed={embed} index={idx} />
                      ))}
                    </div>
                  </>
                )}

                {/* Farcaster cast links that live only in the text (not in embeds) →
                render them as quote-cast cards too, deduped against the embeds. */}
                {(() => {
                  const embedHashes = new Set(
                    (Array.isArray(it.embeds) ? it.embeds : [])
                      .map((e: any) =>
                        parseFarcasterCastUrl(
                          (typeof e === "string" ? e : e?.url) || "",
                        )?.hash?.toLowerCase(),
                      )
                      .filter(Boolean),
                  );
                  const textCasts = findFarcasterCastUrls(text).filter(
                    (c) => !embedHashes.has(c.hash.toLowerCase()),
                  );
                  if (!textCasts.length) return null;
                  return (
                    <div
                      style={{
                        marginTop: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      {textCasts.map((c, idx) => (
                        <FarcasterCastEmbed
                          key={`txt-${idx}`}
                          hash={c.hash}
                          username={c.username}
                          originalUrl={c.url}
                        />
                      ))}
                    </div>
                  );
                })()}

                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: "var(--muted-on-dark)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span>
                    <button
                      type="button"
                      onClick={() => openCastDetail(key)}
                      style={{
                        color: "var(--muted-on-dark)",
                        background: "transparent",
                        border: 0,
                        padding: 0,
                        cursor: "pointer",
                      }}
                      className="hover:underline"
                    >
                      {timeLabel}
                    </button>
                    {it.channel?.id && (
                      <Link
                        href={`/channel/${it.channel.id}`}
                        style={{
                          marginLeft: "8px",
                          color: "var(--accent)",
                          textDecoration: "none",
                        }}
                        className="hover:underline"
                      >
                        /{it.channel.id}
                      </Link>
                    )}
                  </span>
                </div>

                {/* Action buttons */}
                <div
                  style={{
                    display: "flex",
                    gap: "4px",
                    marginTop: "12px",
                    paddingTop: "12px",
                    borderTop: "1px solid var(--border)",
                    flexWrap: "nowrap",
                    overflowX: "auto",
                    scrollbarWidth: "none",
                  }}
                >
                  {feedType === "global" && viewerFid && (
                    <>
                      <ActionBtn
                        active={
                          castFeedback[String(it.hash || it.id)] === "more"
                        }
                        onClick={() => recordCastFeedback("more", it)}
                        label="More like this"
                        icon={
                          <svg
                            width="17"
                            height="17"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M7 10v12" />
                            <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3.28a2 2 0 0 0 1.7-.95l3.02-4.85a1.5 1.5 0 0 1 2.74 1.68Z" />
                          </svg>
                        }
                      />
                      <ActionBtn
                        active={
                          castFeedback[String(it.hash || it.id)] === "less"
                        }
                        onClick={() => recordCastFeedback("less", it)}
                        label="Less like this"
                        icon={
                          <svg
                            width="17"
                            height="17"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M17 14V2" />
                            <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.28a2 2 0 0 0-1.7.95l-3.02 4.85a1.5 1.5 0 0 1-2.74-1.68Z" />
                          </svg>
                        }
                      />
                    </>
                  )}
                  {/* Like */}
                  <ActionBtn
                    active={likedCasts.has(key)}
                    disabled={actionLoading === `like-${key}`}
                    onClick={() =>
                      handleLike(key, authorObj?.fid ?? 0, {
                        text:
                          typeof it.text === "string"
                            ? it.text
                            : (it.body ?? ""),
                        authorUsername,
                        channelId: it.channel?.id,
                      })
                    }
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill={likedCasts.has(key) ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                      </svg>
                    }
                    label={actionLoading === `like-${key}` ? "…" : "Like"}
                  />

                  {/* Recast */}
                  <ActionBtn
                    active={recastedCasts.has(key)}
                    disabled={actionLoading === `recast-${key}`}
                    onClick={() => {
                      setShowRecastModal(key);
                      setShowRecastAuthorFid(authorObj?.fid ?? 0);
                      setShowRecastSnapshot({
                        text:
                          typeof it.text === "string"
                            ? it.text
                            : (it.body ?? ""),
                        authorUsername,
                        channelId: it.channel?.id,
                      });
                    }}
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="17 1 21 5 17 9" />
                        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                        <polyline points="7 23 3 19 7 15" />
                        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                      </svg>
                    }
                    label={
                      actionLoading === `recast-${key}`
                        ? "…"
                        : recastedCasts.has(key)
                          ? "Recasted"
                          : "Recast"
                    }
                  />

                  <HH2TipAction
                    recipientFid={authorObj?.fid ?? null}
                    recipientUsername={authorUsername}
                  />

                  {/* Quote */}
                  <ActionBtn
                    onClick={() => {
                      setShowQuoteModal(key);
                    }}
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        <line x1="9" y1="9" x2="9.01" y2="9" />
                        <line x1="15" y1="9" x2="15.01" y2="9" />
                      </svg>
                    }
                    label="Quote"
                  />

                  {/* Reply */}
                  <ActionBtn
                    active={replyingTo === key}
                    onClick={() => (
                      setReplyStickers([]),
                      setReplyingTo(replyingTo === key ? null : key)
                    )}
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    }
                    label="Reply"
                  />

                  {/* Curate */}
                  <ActionBtn
                    active={curatingCast === key}
                    onClick={() => {
                      if (curatingCast === key) {
                        setCuratingCast(null);
                        setCurateListName("");
                        setCurationFid(null);
                        return;
                      }
                      const profile = getProfile();
                      if (!profile?.fid) {
                        alert("Please sign in to curate casts");
                        return;
                      }
                      setCurationFid(Number(profile.fid));
                      setCurateListName("");
                      setCuratingCast(key);
                    }}
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill={curatingCast === key ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    }
                    label="Curate"
                  />

                  {/* Save to Notes */}
                  <ActionBtn
                    active={savedNotes.has(key)}
                    onClick={() => {
                      const castText =
                        typeof it.text === "string" ? it.text : (it.body ?? "");
                      try {
                        const raw = localStorage.getItem("hh_notes");
                        const notes = raw ? JSON.parse(raw) : [];
                        const note = {
                          id: Date.now().toString(),
                          title: `@${authorUsername}`,
                          content: castText,
                          tags: [
                            "saved-cast",
                            ...(it.channel?.id ? [it.channel.id] : []),
                          ],
                          createdAt: new Date().toISOString(),
                          updatedAt: new Date().toISOString(),
                          source: key,
                        };
                        localStorage.setItem(
                          "hh_notes",
                          JSON.stringify([note, ...notes]),
                        );
                        setSavedNotes((prev) => new Set([...prev, key]));
                        showToast("Saved to Notes", true);
                        setTimeout(
                          () =>
                            setSavedNotes((prev) => {
                              const n = new Set(prev);
                              n.delete(key);
                              return n;
                            }),
                          2500,
                        );
                      } catch {}
                    }}
                    icon={
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill={savedNotes.has(key) ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    }
                    label={savedNotes.has(key) ? "Saved!" : "Save"}
                  />
                </div>

                <InlineAskHomie
                  cast={{
                    hash: String(key),
                    text:
                      typeof it.text === "string" ? it.text : (it.body ?? ""),
                    author: {
                      username: authorUsername,
                      display_name: authorName,
                      fid: authorObj?.fid,
                    },
                  }}
                />

                <ConversationLearningLinks
                  cast={{
                    hash: String(key),
                    text:
                      typeof it.text === "string" ? it.text : (it.body ?? ""),
                    author: { username: authorUsername },
                  }}
                />

                {/* Reply input */}
                {replyingTo === key && (
                  <div
                    style={{
                      marginTop: "12px",
                      paddingTop: "12px",
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    <MentionTextarea
                      className="compose-textarea"
                      value={replyText}
                      onChange={setReplyText}
                      placeholder="Write your reply..."
                      autoFocus
                      style={{ minHeight: "80px", fontSize: "14px" }}
                    />
                    <ReplyStickers
                      urls={replyStickers}
                      onChange={setReplyStickers}
                    />
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        marginTop: "8px",
                        justifyContent: "flex-end",
                      }}
                    >
                      <button
                        className="btn"
                        onClick={() => {
                          setReplyingTo(null);
                          setReplyText("");
                          setReplyStickers([]);
                        }}
                        disabled={replyLoading}
                      >
                        Cancel
                      </button>
                      <button
                        className="btn primary"
                        onClick={() => handleReply(key, authorObj?.fid ?? 0)}
                        disabled={
                          replyLoading ||
                          (!replyText.trim() && !replyStickers.length)
                        }
                      >
                        Post Reply
                      </button>
                    </div>
                  </div>
                )}

                {curatingCast === key && (
                  <div
                    style={{
                      marginTop: "12px",
                      paddingTop: "12px",
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    {curationFid ? (
                      <AICurationSuggestions
                        fid={curationFid}
                        cast={{
                          text:
                            typeof it.text === "string"
                              ? it.text
                              : (it.body ?? ""),
                          channelId: it.channel?.id,
                          authorUsername,
                        }}
                        onChoose={setCurateListName}
                      />
                    ) : null}
                    <input
                      type="text"
                      value={curateListName}
                      onChange={(e) => setCurateListName(e.target.value)}
                      placeholder="Enter list name (e.g., 'Favorite Crypto Takes')"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && curateListName.trim()) {
                          e.preventDefault();
                          handleCurateCast(key, {
                            authorFid: authorObj?.fid,
                            text:
                              typeof it.text === "string"
                                ? it.text
                                : (it.body ?? ""),
                            timestamp: rawTs,
                          });
                        }
                      }}
                      style={{
                        width: "100%",
                        padding: "12px",
                        fontSize: "14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border)",
                        background: "var(--surface)",
                        color: "var(--foreground)",
                        marginBottom: "8px",
                      }}
                    />
                    <p
                      style={{
                        fontSize: "12px",
                        color: "var(--muted-on-dark)",
                        marginBottom: "12px",
                      }}
                    >
                      Add this cast to a new or existing list. Lists help you
                      organize great content.
                    </p>
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        justifyContent: "flex-end",
                      }}
                    >
                      <button
                        className="btn"
                        onClick={() => {
                          setCuratingCast(null);
                          setCurateListName("");
                          setCurationFid(null);
                        }}
                        disabled={curateLoading}
                      >
                        Cancel
                      </button>
                      <button
                        className="btn primary"
                        onClick={() =>
                          handleCurateCast(key, {
                            authorFid: authorObj?.fid,
                            text:
                              typeof it.text === "string"
                                ? it.text
                                : (it.body ?? ""),
                            timestamp: rawTs,
                          })
                        }
                        disabled={curateLoading || !curateListName.trim()}
                      >
                        {curateLoading ? "Adding..." : "Add to List"}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            </React.Fragment>
          );
        })}

        {/* Signer approval handled by Farcaster auth — no modal needed */}

        {/* Recast Modal */}
        {showRecastModal && (
          <div
            onClick={() => setShowRecastModal(null)}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.7)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "var(--background)",
                borderRadius: "12px",
                padding: "24px",
                maxWidth: "400px",
                width: "90%",
                boxShadow: "0 4px 20px rgba(0, 0, 0, 0.3)",
              }}
            >
              <h3
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  marginBottom: "16px",
                }}
              >
                Cast Options
              </h3>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                {/* Quote Cast */}
                <button
                  onClick={() => {
                    const castHash = showRecastModal;
                    setShowRecastModal(null);
                    setShowQuoteModal(castHash);
                  }}
                  className="btn"
                  style={{
                    width: "100%",
                    padding: "14px",
                    fontSize: "15px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  <AppIcon name="quote" className="w-4 h-4" /> Quote Cast
                </button>

                {/* Recast or Undo Recast */}
                {recastedCasts.has(showRecastModal) ? (
                  <button
                    onClick={async () => {
                      await handleRecast(
                        showRecastModal,
                        showRecastAuthorFid,
                        showRecastSnapshot,
                      );
                      setShowRecastModal(null);
                    }}
                    className="btn"
                    style={{
                      width: "100%",
                      padding: "14px",
                      fontSize: "15px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      background: "rgba(239, 68, 68, 0.1)",
                      color: "#ef4444",
                    }}
                  >
                    <AppIcon name="reply" className="w-4 h-4" /> Undo Recast
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      await handleRecast(
                        showRecastModal,
                        showRecastAuthorFid,
                        showRecastSnapshot,
                      );
                      setShowRecastModal(null);
                    }}
                    className="btn primary"
                    style={{
                      width: "100%",
                      padding: "14px",
                      fontSize: "15px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                    }}
                  >
                    <AppIcon name="recast" className="w-4 h-4" /> Recast
                  </button>
                )}

                {/* Reply */}
                <button
                  onClick={() => {
                    setShowRecastModal(null);
                    setReplyingTo(showRecastModal);
                  }}
                  className="btn"
                  style={{
                    width: "100%",
                    padding: "14px",
                    fontSize: "15px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  <AppIcon name="messages" className="w-4 h-4" /> Reply
                </button>

                <button
                  onClick={() => setShowRecastModal(null)}
                  className="btn"
                  style={{
                    width: "100%",
                    padding: "12px",
                    fontSize: "14px",
                    opacity: 0.7,
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quote Cast Modal */}
        {showQuoteModal && (
          <div
            className="hh-quote-overlay"
            onClick={() => setShowQuoteModal(null)}
            style={{ zIndex: 1000 }}
          >
            <div
              className="hh-quote-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Quote cast"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="hh-quote-body">
                <h3
                  style={{
                    margin: "0 0 16px 0",
                    fontSize: "18px",
                    fontWeight: 600,
                  }}
                >
                  Quote Cast
                </h3>

                {/* Cast Preview */}
                {(() => {
                  const cast = items?.find(
                    (item) => item.hash === showQuoteModal,
                  );
                  if (cast) {
                    return (
                      <div
                        style={{
                          background: "#1a1a1a",
                          border: "2px solid #333",
                          borderRadius: "12px",
                          padding: "16px",
                          marginBottom: "16px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            marginBottom: "12px",
                          }}
                        >
                          {cast.author?.pfp_url && (
                            <img
                              src={cast.author.pfp_url}
                              alt={cast.author.username || "user"}
                              style={{
                                width: "32px",
                                height: "32px",
                                borderRadius: "50%",
                                objectFit: "cover",
                              }}
                            />
                          )}
                          <div>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: "15px",
                                color: "#fff",
                              }}
                            >
                              {cast.author?.display_name ||
                                cast.author?.username ||
                                "Unknown"}
                            </div>
                            <div style={{ color: "#999", fontSize: "13px" }}>
                              @{cast.author?.username || "unknown"}
                            </div>
                          </div>
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: "15px",
                            lineHeight: "1.5",
                            color: "#e0e0e0",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          <CastText cast={cast} fallback="(No text)" />
                        </p>
                        {cast.embeds &&
                          cast.embeds.length > 0 &&
                          cast.embeds[0]?.url && (
                            <div style={{ marginTop: "12px" }}>
                              {cast.embeds[0].url.match(
                                /\.(jpg|jpeg|png|gif|webp)$/i,
                              ) ? (
                                <img
                                  src={cast.embeds[0].url}
                                  alt="embed"
                                  style={{
                                    maxWidth: "100%",
                                    borderRadius: "8px",
                                    maxHeight: "200px",
                                    objectFit: "cover",
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    fontSize: "13px",
                                    color: "#888",
                                    fontStyle: "italic",
                                  }}
                                >
                                  🔗 {cast.embeds[0].url.substring(0, 50)}...
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  }
                  return null;
                })()}

                <MentionTextarea
                  value={quoteText}
                  onChange={setQuoteText}
                  placeholder="Add your thoughts..."
                  style={{
                    width: "100%",
                    minHeight: "120px",
                    padding: "12px",
                    fontSize: "15px",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    background: "var(--background)",
                    color: "var(--text)",
                    resize: "vertical",
                    fontFamily: "inherit",
                    boxSizing: "border-box",
                  }}
                  autoFocus
                />
              </div>

              <div className="hh-quote-actions">
                <button
                  onClick={() => {
                    setShowQuoteModal(null);
                    setQuoteText("");
                  }}
                  className="btn"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleQuoteCast(showQuoteModal)}
                  disabled={quoteLoading || !quoteText.trim()}
                  className="btn primary"
                >
                  {quoteLoading ? (
                    "Posting..."
                  ) : (
                    <>
                      <AppIcon name="quote" className="w-4 h-4" />
                      Post Quote Cast
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Infinite scroll sentinel */}
        <div ref={sentinelRef} className="h-4" />
        {loadingMore && (
          <p className="text-center text-sm text-zinc-500 py-2">Loading…</p>
        )}
      </div>
    </>
  );
}
