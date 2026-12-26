"use client";

/**
 * Drop-in <textarea> with @mention autocomplete, for the reply and quote-cast
 * boxes. Matches the compose page's picker: type "@" plus two characters,
 * pick a user, and "@username " is inserted. The write hook then turns that
 * text into a real protocol mention when the cast is signed.
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { TextareaHTMLAttributes } from "react";
import {
  activeMentionAt,
  type ActiveMention,
} from "@/lib/cast-mention-encoding";

interface MentionUser {
  fid: number;
  username: string;
  display_name?: string;
  pfp_url?: string;
}

type Props = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
> & {
  value: string;
  onChange: (value: string) => void;
};

const MentionTextarea = forwardRef<HTMLTextAreaElement, Props>(
  function MentionTextarea(
    { value, onChange, onKeyDown, onBlur, style, ...rest },
    forwardedRef,
  ) {
    const ref = useRef<HTMLTextAreaElement>(null);
    useImperativeHandle(forwardedRef, () => ref.current as HTMLTextAreaElement);

    const [active, setActive] = useState<ActiveMention | null>(null);
    const [results, setResults] = useState<MentionUser[]>([]);
    const [highlighted, setHighlighted] = useState(0);

    useEffect(() => {
      if (!active || active.query.length < 2) {
        setResults([]);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(async () => {
        try {
          const response = await fetch(
            `/api/search-users?q=${encodeURIComponent(active.query)}`,
          );
          const data = await response.json();
          if (!cancelled) {
            setResults(
              Array.isArray(data?.users)
                ? data.users.filter((u: MentionUser) => u?.username).slice(0, 5)
                : [],
            );
            setHighlighted(0);
          }
        } catch {
          if (!cancelled) setResults([]);
        }
      }, 250);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [active?.query]);

    const close = () => {
      setActive(null);
      setResults([]);
    };

    const insert = (user: MentionUser) => {
      if (!active) return;
      const before = value.slice(0, active.start);
      const after = value
        .slice(active.start + active.query.length + 1)
        .replace(/^ /, "");
      const mention = `@${user.username} `;
      onChange(`${before}${mention}${after}`);
      close();
      const caret = before.length + mention.length;
      requestAnimationFrame(() => {
        ref.current?.focus();
        ref.current?.setSelectionRange(caret, caret);
      });
    };

    const open = !!active && results.length > 0;

    return (
      <div style={{ position: "relative", width: style?.width ?? "100%" }}>
        <textarea
          {...rest}
          ref={ref}
          value={value}
          style={style}
          onChange={(e) => {
            const text = e.target.value;
            // selectionStart can be null on iOS during autocorrect; assume end.
            setActive(
              activeMentionAt(text, e.target.selectionStart ?? text.length),
            );
            onChange(text);
          }}
          onKeyDown={(e) => {
            if (open) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlighted((i) => (i + 1) % results.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlighted(
                  (i) => (i - 1 + results.length) % results.length,
                );
                return;
              }
              if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
                e.preventDefault();
                insert(results[highlighted]);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                close();
                return;
              }
            }
            onKeyDown?.(e);
          }}
          onBlur={(e) => {
            // Let a tap on a suggestion land before the list closes.
            setTimeout(close, 150);
            onBlur?.(e);
          }}
        />
        {open && (
          <div
            role="listbox"
            aria-label="Mention suggestions"
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              marginTop: 4,
              maxHeight: 240,
              overflowY: "auto",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              zIndex: 10000,
              boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
          >
            {results.map((user, i) => (
              <button
                key={user.fid ?? user.username}
                type="button"
                role="option"
                aria-selected={i === highlighted}
                // Keep the keyboard up on press, but insert on click: inserting
                // on press closed the list before the tap ended, so the click
                // landed on whatever sat underneath (a link could open).
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(user)}
                onMouseEnter={() => setHighlighted(i)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background:
                    i === highlighted
                      ? "rgba(255,255,255,0.06)"
                      : "transparent",
                  border: "none",
                  borderBottom:
                    i < results.length - 1 ? "1px solid var(--border)" : "none",
                  cursor: "pointer",
                  textAlign: "left",
                  color: "var(--text-on-dark)",
                }}
              >
                {user.pfp_url ? (
                  <img
                    src={user.pfp_url}
                    alt=""
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      objectFit: "cover",
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.08)",
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {user.display_name || user.username}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted-on-dark)" }}>
                    {/^fid:\d+$/i.test(user.username)
                      ? `FID ${user.username.slice(4)}`
                      : `@${user.username}`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  },
);

export default MentionTextarea;
