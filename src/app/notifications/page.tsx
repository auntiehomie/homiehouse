"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import DevicePushSettings from "@/components/DevicePushSettings";
import SidebarNav from "@/components/SidebarNav";
import AppIcon, { type AppIconName } from "@/components/AppIcon";
import { profileHref } from "@/lib/profile-links";
import { filterMutedNotifications, useMutedAccounts } from "@/lib/client-mutes";

interface Actor {
  fid: number;
  username: string;
  display_name: string;
  pfp_url: string;
  follower_count?: number;
  following_count?: number;
  power_badge?: boolean;
}

interface Notification {
  type: string;
  cast?: {
    hash: string;
    text: string;
    author: Actor;
    embeds?: any[];
  };
  user?: Actor;
  actor?: Actor;
  actors?: Actor[];
  actorCount?: number;
  timestamp: string;
  most_recent_timestamp?: string;
}

type NotificationFilter =
  | "all"
  | "likes"
  | "recasts"
  | "replies"
  | "follows"
  | "mentions";

const FILTER_TYPES: Record<string, string[]> = {
  likes: ["likes", "like"],
  recasts: ["recasts", "recast"],
  replies: ["reply", "replies"],
  follows: ["follows", "follow"],
  mentions: ["mention", "mentions"],
};

const FILTER_LABELS: NotificationFilter[] = [
  "all",
  "likes",
  "recasts",
  "replies",
  "follows",
  "mentions",
];

function getActor(notification: Notification): Actor | null {
  return (
    notification.actor || notification.user || notification.cast?.author || null
  );
}

function getIcon(type: string): AppIconName {
  switch (type) {
    case "likes":
    case "like":
      return "heart";
    case "recasts":
    case "recast":
      return "recast";
    case "follows":
    case "follow":
      return "user";
    case "mention":
    case "mentions":
      return "mention";
    case "reply":
    case "replies":
      return "reply";
    default:
      return "notifications";
  }
}

function getText(type: string) {
  switch (type) {
    case "likes":
    case "like":
      return "liked your cast";
    case "recasts":
    case "recast":
      return "recasted your cast";
    case "follows":
    case "follow":
      return "followed you";
    case "mention":
    case "mentions":
      return "mentioned you";
    case "reply":
    case "replies":
      return "replied to your cast";
    default:
      return "interacted with you";
  }
}

function fmtTime(ts: string) {
  try {
    return formatDistanceToNow(new Date(ts), { addSuffix: true });
  } catch {
    return "recently";
  }
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const muted = useMutedAccounts();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    _source?: string;
    _timings?: Record<string, number>;
  } | null>(null);
  const router = useRouter();

  const loadNotifications = useCallback(
    async (silent = false, pageCursor?: string | null) => {
      try {
        if (pageCursor) {
          setLoadingMore(true);
          setLoadMoreError(null);
        } else if (!silent) setLoading(true);
        const storedProfile = localStorage.getItem("hh_profile");
        if (!storedProfile) {
          router.push("/");
          return;
        }
        const profile = JSON.parse(storedProfile);
        const fid = profile?.fid;
        if (!fid) {
          setError("User FID not found");
          setLoading(false);
          return;
        }

        const url = new URL("/api/notifications", window.location.origin);
        url.searchParams.set("fid", String(fid));
        if (pageCursor) url.searchParams.set("cursor", pageCursor);

        const response = await fetch(url.toString());
        if (!response.ok) throw new Error("Failed to fetch notifications");
        const data = await response.json();
        if (pageCursor) {
          // Append to existing notifications for pagination
          setNotifications((prev) => {
            const seen = new Set(
              prev.map(
                (item) =>
                  `${item.type}:${item.timestamp}:${item.cast?.hash || ""}:${getActor(item)?.fid || ""}`,
              ),
            );
            return [
              ...prev,
              ...(data.notifications || []).filter((item: Notification) => {
                const key = `${item.type}:${item.timestamp}:${item.cast?.hash || ""}:${getActor(item)?.fid || ""}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              }),
            ];
          });
        } else {
          setNotifications(data.notifications || []);
        }
        setHasMore(data.has_more || false);
        setCursor(data.next_cursor || null);
        setMeta(data._meta || null);
        if (!silent) setError(null);
      } catch (err) {
        if (pageCursor)
          setLoadMoreError("Could not load more notifications. Please retry.");
        else if (!silent) setError("Failed to load notifications");
      } finally {
        if (pageCursor) setLoadingMore(false);
        else if (!silent) setLoading(false);
      }
    },
    [router],
  );

  const loadMore = useCallback(() => {
    if (!cursor || loading || loadingMore) return;
    loadNotifications(true, cursor);
  }, [cursor, loading, loadingMore, loadNotifications]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Allow profile shortcuts to open directly on replies to the signed-in user.
  useEffect(() => {
    const requestedFilter = new URLSearchParams(window.location.search).get(
      "filter",
    );
    if (
      requestedFilter &&
      FILTER_LABELS.includes(requestedFilter as NotificationFilter)
    ) {
      setFilter(requestedFilter as NotificationFilter);
    }
  }, []);

  // Muted accounts never appear in notifications (grouped ones keep everyone else).
  const visibleNotifications = filterMutedNotifications(notifications, muted);

  const filteredNotifications = visibleNotifications.filter((notif) => {
    if (filter === "all") return true;
    return FILTER_TYPES[filter]?.includes(notif.type) ?? false;
  });

  const countFor = (f: NotificationFilter) =>
    f === "all"
      ? visibleNotifications.length
      : visibleNotifications.filter((n) => FILTER_TYPES[f]?.includes(n.type))
          .length;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg-dark)",
        color: "var(--text-on-dark)",
      }}
    >
      {/* Sticky header */}
      <header
        style={{
          background: "var(--bg-dark)",
          borderBottom: "1px solid var(--border)",
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 12,
            }}
          >
            <h1
              style={{
                fontSize: "clamp(20px, 5.5vw, 22px)",
                fontWeight: 700,
                margin: 0,
                flex: "1 1 auto",
              }}
            >
              Notifications
            </h1>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 12,
                flex: "0 0 auto",
              }}
            >
              <button
                onClick={() => loadNotifications()}
                className="notification-header-action"
                title="Refresh notifications"
              >
                <AppIcon name="refresh" className="notification-header-icon" />
                <span>Refresh</span>
              </button>
              <Link href="/feed" className="notification-header-action">
                <AppIcon name="back" className="notification-header-icon" />
                <span>Back</span>
              </Link>
            </div>
          </div>

          {/* Filter tabs */}
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            style={{ scrollbarWidth: "none" }}
          >
            {FILTER_LABELS.map((f) => {
              const count = countFor(f);
              const active = filter === f;
              return (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  style={
                    active
                      ? {
                          background: "var(--btn-primary-bg)",
                          color: "var(--btn-primary-color)",
                          padding: "6px 14px",
                          borderRadius: 8,
                          fontSize: 13,
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          border: "none",
                          cursor: "pointer",
                          flexShrink: 0,
                        }
                      : {
                          background: "var(--surface)",
                          color:
                            count > 0
                              ? "var(--text-on-dark)"
                              : "var(--muted-on-dark)",
                          padding: "6px 14px",
                          borderRadius: 8,
                          fontSize: 13,
                          fontWeight: 500,
                          whiteSpace: "nowrap",
                          border: "1px solid var(--border)",
                          cursor: "pointer",
                          flexShrink: 0,
                          opacity: count === 0 && f !== "all" ? 0.5 : 1,
                        }
                  }
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                  {f !== "all" && count > 0 && (
                    <span
                      style={{ marginLeft: 5, fontSize: 11, opacity: 0.75 }}
                    >
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-24">
        <div className="flex gap-6 items-start">
          <aside
            className="hidden lg:block shrink-0 hh-desktop-sidebar"
            style={{
              width: 220,
              position: "sticky",
              top: 105,
              maxHeight: "calc(100vh - 120px)",
              overflowY: "auto",
              scrollbarWidth: "none",
            }}
          >
            <SidebarNav />
          </aside>

          <main className="flex-1 min-w-0">
            <DevicePushSettings />

            {loading ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "3rem",
                  color: "var(--muted-on-dark)",
                }}
              >
                Loading notifications...
              </div>
            ) : error ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "3rem",
                  gap: "1rem",
                }}
              >
                <div style={{ color: "var(--muted-on-dark)" }}>{error}</div>
                <button
                  onClick={() => loadNotifications()}
                  className="btn primary"
                >
                  Retry
                </button>
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "3rem",
                  gap: "0.75rem",
                }}
              >
                {/* Distinguish fetch failure from genuine empty state using API _meta */}
                {meta && meta._source === "empty" && meta._timings ? (
                  <>
                    <AppIcon
                      name="warning"
                      className="notification-empty-icon"
                    />
                    <div
                      style={{
                        color: "var(--muted-on-dark)",
                        textAlign: "center",
                        maxWidth: 320,
                      }}
                    >
                      Unable to reach notification server — retrying
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--muted-on-dark)",
                        opacity: 0.6,
                      }}
                    >
                      {meta._timings.primary_ms
                        ? `Primary: ${meta._timings.primary_ms}ms`
                        : ""}
                      {meta._timings.fallback_ms
                        ? ` · Fallback: ${meta._timings.fallback_ms}ms`
                        : ""}
                    </div>
                    <button
                      onClick={() => loadNotifications()}
                      className="btn primary"
                    >
                      Retry
                    </button>
                  </>
                ) : (
                  <>
                    <AppIcon
                      name="notifications"
                      className="notification-empty-icon"
                    />
                    <div
                      style={{
                        color: "var(--muted-on-dark)",
                        textAlign: "center",
                      }}
                    >
                      {filter === "all"
                        ? "No notifications yet"
                        : hasMore && cursor
                          ? `No ${filter} notifications on this page. Older notifications may have them.`
                          : `No ${filter} notifications`}
                    </div>
                    {filter !== "all" && (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "center",
                          gap: "0.75rem",
                        }}
                      >
                        <button
                          onClick={() => setFilter("all")}
                          style={{
                            color: "var(--muted-on-dark)",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            fontSize: 14,
                          }}
                        >
                          View all notifications
                        </button>
                        {hasMore && cursor && (
                          <button
                            onClick={loadMore}
                            className="btn primary"
                            disabled={loadingMore}
                            aria-busy={loadingMore}
                          >
                            {loadingMore ? "Loading…" : `Load older ${filter}`}
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.75rem",
                }}
              >
                {filteredNotifications.map((notification, index) => {
                  const actor = getActor(notification);
                  const icon = getIcon(notification.type);
                  const text = getText(notification.type);

                  return (
                    <div
                      key={`${notification.timestamp}-${index}`}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "0.75rem",
                        padding: "1rem",
                        borderRadius: 10,
                        background: "var(--surface)",
                      }}
                    >
                      {/* Avatar + badge */}
                      <div style={{ position: "relative", flexShrink: 0 }}>
                        <img
                          src={actor?.pfp_url || "/default-avatar.png"}
                          alt={actor?.display_name || "User"}
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: "50%",
                            objectFit: "cover",
                          }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              "/default-avatar.png";
                          }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            bottom: -4,
                            right: -4,
                            width: 22,
                            height: 22,
                            borderRadius: "50%",
                            background: "var(--bg-dark)",
                            border: "2px solid var(--bg-dark)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--accent)",
                          }}
                        >
                          <AppIcon
                            name={icon}
                            className="notification-type-icon"
                          />
                        </div>
                      </div>

                      {/* Content */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "0.35rem",
                            marginBottom: 4,
                            fontWeight: 600,
                          }}
                        >
                          <Link
                            href={profileHref({
                              username: actor?.username,
                              fid: actor?.fid,
                            })}
                            style={{
                              fontWeight: 700,
                              color: "var(--text-on-dark)",
                              textDecoration: "none",
                            }}
                          >
                            {actor?.display_name ||
                              actor?.username ||
                              "Someone"}
                          </Link>
                          {notification.actorCount &&
                            notification.actorCount > 1 && (
                              <span
                                style={{
                                  fontSize: 13,
                                  color: "var(--muted-on-dark)",
                                }}
                              >
                                and {notification.actorCount - 1} other
                                {notification.actorCount - 1 > 1 ? "s" : ""}
                              </span>
                            )}
                          <span
                            style={{
                              fontSize: 13,
                              color: "var(--muted-on-dark)",
                            }}
                          >
                            {text}
                          </span>
                        </div>

                        {notification.cast?.text && (
                          <Link
                            href={`/cast/${notification.cast.hash}`}
                            style={
                              {
                                display: "block",
                                marginTop: 8,
                                marginLeft: 0,
                                padding: "8px 0 8px 12px",
                                background: "transparent",
                                borderRadius: 0,
                                fontSize: 13,
                                color: "var(--muted-on-dark)",
                                textDecoration: "none",
                                lineHeight: 1.4,
                              } as React.CSSProperties
                            }
                          >
                            {notification.cast.text.length > 320
                              ? notification.cast.text.slice(0, 320) + "…"
                              : notification.cast.text}
                          </Link>
                        )}

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 12,
                            marginTop: 6,
                            marginLeft: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              color: "var(--muted-on-dark)",
                            }}
                          >
                            {fmtTime(
                              notification.timestamp ||
                                notification.most_recent_timestamp ||
                                "",
                            )}
                          </span>
                          {actor?.username && (
                            <Link
                              href={`/profile?user=${actor.username}`}
                              style={{
                                fontSize: 12,
                                color: "var(--muted-on-dark)",
                                textDecoration: "none",
                                marginLeft: "auto",
                              }}
                            >
                              View Profile
                            </Link>
                          )}
                          {notification.cast?.hash && (
                            <Link
                              href={`/cast/${notification.cast.hash}`}
                              style={{
                                fontSize: 12,
                                color: "var(--muted-on-dark)",
                                textDecoration: "none",
                              }}
                            >
                              View Cast
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {loadMoreError && (
                  <p
                    role="alert"
                    style={{
                      textAlign: "center",
                      color: "var(--muted-on-dark)",
                    }}
                  >
                    {loadMoreError}
                  </p>
                )}
                {hasMore && cursor && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "center",
                      marginTop: "1.5rem",
                    }}
                  >
                    <button
                      onClick={loadMore}
                      className="btn primary"
                      disabled={loadingMore}
                      aria-busy={loadingMore}
                    >
                      {loadingMore ? "Loading…" : "Load More"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
