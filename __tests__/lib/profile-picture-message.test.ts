jest.mock("@/lib/client-auth", () => ({ ensureAuthHeaders: jest.fn() }));
import {
  buildProfilePictureMessage,
  MAX_PFP_URL_BYTES,
} from "@/lib/profile-publish";

const key = "11".repeat(32);

describe("profile picture message", () => {
  it("signs a USER_DATA_ADD message carrying the picture URL", async () => {
    const bytes = await buildProfilePictureMessage(
      4294967437,
      "https://cdn.example/p.jpg",
      key,
    );
    expect(bytes.length).toBeGreaterThan(64);
    expect(
      Buffer.from(bytes).includes(Buffer.from("https://cdn.example/p.jpg")),
    ).toBe(true);
  });

  it("rejects non-https and over-long URLs", async () => {
    await expect(
      buildProfilePictureMessage(1, "http://x/p.jpg", key),
    ).rejects.toThrow("https");
    await expect(
      buildProfilePictureMessage(
        1,
        `https://x/${"a".repeat(MAX_PFP_URL_BYTES)}`,
        key,
      ),
    ).rejects.toThrow("too long");
  });
});

describe("bio message", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildBioMessage, MAX_BIO_BYTES } = require("@/lib/profile-publish");
  it("signs a bio and allows clearing it", async () => {
    const bytes = await buildBioMessage(4294967437, "Little Bean", key);
    expect(Buffer.from(bytes).includes(Buffer.from("Little Bean"))).toBe(true);
    await expect(buildBioMessage(1, "", key)).resolves.toBeInstanceOf(
      Uint8Array,
    );
  });
  it("rejects bios over the byte limit", async () => {
    await expect(
      buildBioMessage(1, "é".repeat(MAX_BIO_BYTES), key),
    ).rejects.toThrow("256 bytes");
  });
});
