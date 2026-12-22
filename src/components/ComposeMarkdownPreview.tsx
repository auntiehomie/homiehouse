"use client";

import { useId, useState } from "react";
import CastMarkdown from "@/components/CastMarkdown";
import { hasCastMarkdown } from "@/lib/cast-markdown";

/**
 * "Preview formatting" toggle for the composer. It only appears once the
 * draft uses markdown, and shows the cast the way Homiehouse will render it.
 */
export default function ComposeMarkdownPreview({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!hasCastMarkdown(text)) return null;

  return (
    <div className="compose-md-preview">
      <button
        type="button"
        className="compose-md-preview-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        // Keep focus (and the phone keyboard) in the textarea.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Hide preview" : "Preview formatting"}
      </button>
      {open && (
        <div id={panelId} className="compose-md-preview-panel">
          <CastMarkdown text={text} />
          <p className="compose-md-preview-note">
            Formatting shows in Homiehouse. Other apps show the raw symbols.
          </p>
        </div>
      )}
    </div>
  );
}
