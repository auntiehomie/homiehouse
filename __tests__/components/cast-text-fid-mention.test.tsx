import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CastText from "@/components/CastText";

describe("CastText @fid mentions", () => {
  it("links to the account and shows its display name", () => {
    const html = renderToStaticMarkup(
      <CastText
        cast={{
          text: "who  is",
          mentions: [4294967437],
          mentions_positions: [4],
          mentioned_profiles: [
            {
              fid: 4294967437,
              username: "fid:4294967437",
              display_name: "aunthomiethe2nd",
            },
          ],
        }}
      />,
    );
    expect(html).toContain('href="/profile?fid=4294967437"');
    expect(html).toContain("@aunthomiethe2nd");
    expect(html).not.toContain("@fid:4294967437");
  });

  it("keeps @fid:N when no name is known", () => {
    const html = renderToStaticMarkup(
      <CastText cast={{ text: "hi @fid:42" }} />,
    );
    expect(html).toContain("@fid:42");
  });
});
