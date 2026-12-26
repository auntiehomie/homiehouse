import { lessonLinkHref, splitLessonLinks } from "@/lib/lesson-links";

const links = (text: string) =>
  splitLessonLinks(text).filter((p) => p.type === "link");

describe("splitLessonLinks", () => {
  it("links bare domains and full URLs, leaving punctuation outside", () => {
    const parts = splitLessonLinks(
      "Visit the paper on arxiv.org/abs/1602.05629 and skim it. Then see https://ethereum.org/defi/.",
    );
    expect(parts).toEqual([
      { type: "text", text: "Visit the paper on " },
      {
        type: "link",
        text: "arxiv.org/abs/1602.05629",
        href: "https://arxiv.org/abs/1602.05629",
      },
      { type: "text", text: " and skim it. Then see " },
      {
        type: "link",
        text: "https://ethereum.org/defi/",
        href: "https://ethereum.org/defi/",
      },
      { type: "text", text: "." },
    ]);
  });

  it("keeps the joined text identical apart from moved addresses", () => {
    const text =
      "Go to DefiLlama.com and look up the TVL (see https://x.com/a_b).";
    expect(
      splitLessonLinks(text)
        .map((p) => p.text)
        .join(""),
    ).toBe(text);
    expect(links(text).map((p) => p.type === "link" && p.href)).toEqual([
      "https://defillama.com/",
      "https://x.com/a_b",
    ]);
  });

  it("updates the retired OpenAI Playground and docs addresses", () => {
    expect(
      links(
        "Open the OpenAI Playground (playground.openai.com) and type a prompt.",
      ),
    ).toEqual([
      {
        type: "link",
        text: "platform.openai.com/playground",
        href: "https://platform.openai.com/playground",
      },
    ]);
    expect(
      links(
        "Read the guide on openai.com/docs/guides/fine-tuning to learn more.",
      ),
    ).toEqual([
      {
        type: "link",
        text: "developers.openai.com/api/docs/guides/fine-tuning",
        href: "https://developers.openai.com/api/docs/guides/fine-tuning",
      },
    ]);
  });

  it("ignores emails, handles, file names and abbreviations", () => {
    expect(
      links(
        "Email me@example.com, follow @dwr.eth, open README.md or Node.js, e.g. this.",
      ),
    ).toEqual([]);
  });

  it("upgrades http and rejects odd schemes", () => {
    expect(lessonLinkHref("http://example.com/a")).toBe(
      "https://example.com/a",
    );
    expect(lessonLinkHref("https://user:pw@example.com")).toBeNull();
  });
});
