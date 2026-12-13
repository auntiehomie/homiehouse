"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { TooltipTrigger } from "@/lib/progressive-disclosure";
import { useFarcasterAuth } from "@/lib/farcaster-auth";
import {
  CHANNELS_UPDATED_EVENT,
  readSavedChannels,
} from "@/lib/channel-preferences";
import { channelLabel } from "@/lib/channel-display";

interface Channel {
  id: string;
  name: string;
  image_url?: string;
}

function channelDisplayName(ch: any): string {
  return channelLabel(ch);
}

function useChannels() {
  const { fid } = useFarcasterAuth();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(() => {
    if (!fid) {
      setChannels([]);
      setLoaded(true);
      return;
    }
    const saved: Channel[] = readSavedChannels(fid).map((ch) => ({
      id: ch.id,
      name: channelDisplayName(ch),
      image_url: ch.image_url || undefined,
    }));
    setLoaded(false);
    fetch(`/api/channels?fid=${fid}&limit=50`)
      .then((r) => r.json())
      .then((data) => {
        const active: Channel[] = (data.channels || [])
          .filter((ch: any) => {
            const id = ch.id || ch.name || "";
            return id && !id.startsWith("http") && !id.startsWith("chain://");
          })
          .map((ch: any) => ({
            id: ch.id || ch.name,
            name: channelDisplayName(ch),
            image_url: ch.image_url || ch.imageUrl || ch.image || null,
          }));
        const byId = new Map<string, Channel>();
        for (const channel of [...saved, ...active]) {
          if (channel.id) byId.set(channel.id.toLowerCase(), channel);
        }
        setChannels([...byId.values()]);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [fid]);

  useEffect(() => {
    load();
    const handleUpdated = (event: Event) => {
      const eventFid = (event as CustomEvent<{ fid?: string }>).detail?.fid;
      if (!eventFid || eventFid === String(fid)) load();
    };
    window.addEventListener(CHANNELS_UPDATED_EVENT, handleUpdated);
    return () =>
      window.removeEventListener(CHANNELS_UPDATED_EVENT, handleUpdated);
  }, [load, fid]);

  return { channels, loaded };
}

// ── Horizontal strip (mobile / tablet) ───────────────────────────────────────

// ── Vertical sidebar (desktop) ────────────────────────────────────────────────

export function ChannelSidebar() {
  const { channels, loaded } = useChannels();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "0 8px 8px",
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--muted-on-dark)",
          }}
        >
          <TooltipTrigger termKey="channel">My Channels</TooltipTrigger>
        </div>
        <Link
          href="/channels"
          aria-label="Add or manage channels"
          title="Add or manage channels"
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "var(--accent)",
            textDecoration: "none",
          }}
        >
          + Add
        </Link>
      </div>
      {!loaded && (
        <div
          style={{
            padding: "8px",
            fontSize: 12,
            color: "var(--muted-on-dark)",
          }}
        >
          Loading…
        </div>
      )}
      {loaded && channels.length === 0 && (
        <div
          style={{
            padding: "8px",
            fontSize: 12,
            color: "var(--muted-on-dark)",
          }}
        >
          Add channels to browse their feeds
        </div>
      )}
      {channels.map((ch) => (
        <Link
          key={ch.id}
          href={`/channel/${ch.id}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "7px 8px",
            borderRadius: 8,
            color: "var(--muted-on-dark)",
            textDecoration: "none",
            transition: "background 0.12s, color 0.12s",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background =
              "var(--surface)";
            (e.currentTarget as HTMLElement).style.color =
              "var(--text-on-dark)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = "";
            (e.currentTarget as HTMLElement).style.color =
              "var(--muted-on-dark)";
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              overflow: "hidden",
              flexShrink: 0,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
            }}
          >
            {ch.image_url ? (
              <Image
                src={ch.image_url}
                alt={ch.name}
                fill
                style={{ objectFit: "cover" }}
              />
            ) : (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--text-on-dark)",
                }}
              >
                {ch.name.slice(0, 2)}
              </span>
            )}
          </div>
          <span
            style={{
              fontSize: 13,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {ch.name}
          </span>
        </Link>
      ))}
    </div>
  );
}
