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
