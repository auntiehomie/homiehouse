"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { Components } from "react-markdown";
import { MentionNamesContext, renderCastText } from "@/components/CastText";
import {
  CAST_MARKDOWN_ELEMENTS,
  hasCastMarkdown,
  preserveCastLineBreaks,
  safeCastHref,
} from "@/lib/cast-markdown";

/** Links $TICKERS, @mentions and bare domains inside markdown text nodes. */
function linkify(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) =>
    typeof child === "string" ? renderCastText(child) : child,
  );
}

function openExternal(e: React.MouseEvent, href: string) {
  e.stopPropagation();
  if (href.startsWith("/")) return; // same-site: let the browser navigate
  // window.open: plain target="_blank" is blocked in the mini-app webview.
  e.preventDefault();
  try {
    window.open(href, "_blank", "noopener,noreferrer");
  } catch {
    window.location.href = href;
  }
}

function SafeLink({
  href,
  children,
}: {
  href?: string | null;
  children: React.ReactNode;
}) {
  const safe = safeCastHref(href);
  if (!safe) return <>{children}</>;
  return (
    <a
      href={safe}
      rel="noopener noreferrer nofollow"
      target={safe.startsWith("/") ? undefined : "_blank"}
      onClick={(e) => openExternal(e, safe)}
    >
      {children}
    </a>
  );
}

// Block elements are divs so casts can sit inside an existing <p>.
const heading = ({ children }: { children?: React.ReactNode }) => (
  <div className="cast-md-heading">{linkify(children)}</div>
);

const components: Components = {
  p: ({ children }) => <div className="cast-md-p">{linkify(children)}</div>,
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  h5: heading,
  h6: heading,
  strong: ({ children }) => <strong>{linkify(children)}</strong>,
  em: ({ children }) => <em>{linkify(children)}</em>,
  del: ({ children }) => <del>{linkify(children)}</del>,
  li: ({ children, className }) => (
    <li className={className}>{linkify(children)}</li>
  ),
  td: ({ children }) => <td>{linkify(children)}</td>,
  th: ({ children }) => <th>{linkify(children)}</th>,
  blockquote: ({ children }) => <div className="cast-md-quote">{children}</div>,
  a: ({ href, children }) => <SafeLink href={href}>{children}</SafeLink>,
  // Images in cast text become links; cast embeds already show media.
  img: ({ src, alt }) => (
    <SafeLink href={typeof src === "string" ? src : null}>
      {alt || (typeof src === "string" ? src : "image")}
    </SafeLink>
  ),
  input: ({ checked, type }) =>
    type === "checkbox" ? (
      <input type="checkbox" checked={!!checked} disabled readOnly />
    ) : null,
  table: ({ children }) => (
    <div className="cast-md-table">
      <table>{children}</table>
    </div>
  ),
};

/** react-markdown is loaded only once a cast actually uses markdown. */
const MarkdownRenderer = dynamic(
  async () => {
    const [{ default: ReactMarkdown }, { default: remarkGfm }] =
      await Promise.all([import("react-markdown"), import("remark-gfm")]);
    function Renderer({ text }: { text: string }) {
      return (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          allowedElements={CAST_MARKDOWN_ELEMENTS}
          unwrapDisallowed
          skipHtml
          components={components}
        >
          {preserveCastLineBreaks(text)}
        </ReactMarkdown>
      );
    }
    return Renderer;
  },
  { ssr: false },
);

/**
 * Cast text with light markdown (bold, italics, lists, code, quotes, links,
 * tables). Plain casts render exactly as before, without loading the parser.
 */
export default function CastMarkdown({
  text,
  mentions,
}: {
  text: string;
  /** FID -> display name for "@fid:N" mentions (see mentionNames). */
  mentions?: Record<string, string>;
}) {
  const body = !hasCastMarkdown(text) ? (
    <>{renderCastText(text)}</>
  ) : (
    <div className="cast-md">
      <MarkdownRenderer text={text} />
    </div>
  );
  return mentions && Object.keys(mentions).length ? (
    <MentionNamesContext.Provider value={mentions}>
      {body}
    </MentionNamesContext.Provider>
  ) : (
    body
  );
}
