import {
  CAST_MARKDOWN_ELEMENTS,
  hasCastMarkdown,
  preserveCastLineBreaks,
  safeCastHref,
} from "@/lib/cast-markdown";

describe("hasCastMarkdown", () => {
  it.each([
    "this is **big** news",
    "so *very* cool",
    "an _emphasised_ word",
    "~~old~~ new",
    "run `npm test` first",
    "```\ncode\n```",
    "# Heading",
    "> quoted",
    "- one\n- two",
    "1. first\n2. second",
    "read [the docs](https://homiehouse.lol)",
    "| a | b |\n|---|---|\n| 1 | 2 |",
  ])("detects markdown in %j", (text) => {
    expect(hasCastMarkdown(text)).toBe(true);
  });

  it.each([
    "",
    "gm homies",
    "hey @some_user_name check $HH2",
    "#channel tags are not headings",
    "2 * 3 = 6 and 4 * 5 = 20",
    "visit homiehouse.lol today",
    "snake_case_variable stays plain",
    "it's 2026. new year",
  ])("leaves plain cast %j on the plain path", (text) => {
    expect(hasCastMarkdown(text)).toBe(false);
  });
});

describe("preserveCastLineBreaks", () => {
  it("turns single newlines into hard breaks", () => {
    expect(preserveCastLineBreaks("line one\nline two")).toBe(
      "line one  \nline two",
    );
  });

  it("keeps paragraph gaps as they are", () => {
    expect(preserveCastLineBreaks("a\n\nb")).toBe("a\n\nb");
  });

  it("does not touch fenced code", () => {
    const text = "look:\n```\nconst a = 1\nconst b = 2\n```\ndone";
    expect(preserveCastLineBreaks(text)).toBe(
      "look:\n```\nconst a = 1\nconst b = 2\n```\ndone",
    );
  });

  it("normalises Windows line endings", () => {
    expect(preserveCastLineBreaks("a\r\nb")).toBe("a  \nb");
  });
});

describe("safeCastHref", () => {
  it("allows web, mail and same-site links", () => {
    expect(safeCastHref("https://homiehouse.lol")).toBe(
      "https://homiehouse.lol",
    );
    expect(safeCastHref("mailto:hi@homiehouse.lol")).toBe(
      "mailto:hi@homiehouse.lol",
    );
    expect(safeCastHref("/learn")).toBe("/learn");
    expect(safeCastHref("homiehouse.lol/learn")).toBe(
      "https://homiehouse.lol/learn",
    );
  });

  it("drops script and protocol-relative links", () => {
    expect(safeCastHref("javascript:alert(1)")).toBeNull();
    expect(safeCastHref(" JavaScript:alert(1)")).toBeNull();
    expect(safeCastHref("data:text/html,<script>")).toBeNull();
    expect(safeCastHref("//evil.example")).toBeNull();
    expect(safeCastHref("")).toBeNull();
    expect(safeCastHref(undefined)).toBeNull();
  });
});

describe("CAST_MARKDOWN_ELEMENTS", () => {
  it("never allows raw HTML containers", () => {
    for (const tag of ["script", "iframe", "style", "object", "form"]) {
      expect(CAST_MARKDOWN_ELEMENTS).not.toContain(tag);
    }
  });
});
