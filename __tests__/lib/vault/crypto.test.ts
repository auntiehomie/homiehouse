import {
  VaultUnlockError,
  decryptItem,
  encodeRecoveryCode,
  encryptItem,
  generateRecoverySecret,
  generateVaultKeyBytes,
  importVaultKey,
  parseRecoveryCode,
  unwrapVaultKey,
  wrapVaultKey,
} from "@/lib/vault/crypto";

describe("recovery code", () => {
  it("round-trips and looks nothing like a wallet phrase", () => {
    const secret = generateRecoverySecret();
    const code = encodeRecoveryCode(secret);
    expect(code).toMatch(/^HHV1(-[0-9A-HJKMNP-TV-Z]{4}){8}$/);
    expect(parseRecoveryCode(code)).toEqual(secret);
  });

  it("forgives lowercase, spaces and look-alike letters", () => {
    const secret = generateRecoverySecret();
    const code = encodeRecoveryCode(secret);
    const messy = code
      .toLowerCase()
      .replace(/-/g, " ")
      .replace(/0/g, "o")
      .replace(/1/g, "l");
    expect(parseRecoveryCode(messy)).toEqual(secret);
    expect(parseRecoveryCode(code.replace(/^HHV1-/, ""))).toEqual(secret);
  });

  it("rejects codes of the wrong length or with invalid characters", () => {
    expect(parseRecoveryCode("HHV1-ABCD")).toBeNull();
    expect(parseRecoveryCode("U".repeat(32))).toBeNull();
  });
});

describe("key wrapping", () => {
  it("unwraps with the right secret and fails with the wrong one", async () => {
    const vaultKey = generateVaultKeyBytes();
    const secret = generateRecoverySecret();
    const wrapper = await wrapVaultKey({
      vaultKey,
      secret,
      kind: "recovery",
      fid: 42,
    });
    expect(wrapper.wrapped).not.toContain(
      Buffer.from(vaultKey).toString("base64"),
    );
    await expect(unwrapVaultKey(wrapper, secret, 42)).resolves.toEqual(
      vaultKey,
    );
    await expect(
      unwrapVaultKey(wrapper, generateRecoverySecret(), 42),
    ).rejects.toBeInstanceOf(VaultUnlockError);
  });

  it("binds a wrapper to its FID", async () => {
    const vaultKey = generateVaultKeyBytes();
    const secret = generateRecoverySecret();
    const wrapper = await wrapVaultKey({
      vaultKey,
      secret,
      kind: "recovery",
      fid: 42,
    });
    await expect(unwrapVaultKey(wrapper, secret, 43)).rejects.toBeInstanceOf(
      VaultUnlockError,
    );
  });

  it("keeps the passkey salt it was given, since the PRF output depends on it", async () => {
    const salt = new Uint8Array(32).fill(7);
    const wrapper = await wrapVaultKey({
      vaultKey: generateVaultKeyBytes(),
      secret: new Uint8Array(32).fill(1),
      kind: "passkey",
      fid: 1,
      salt,
      credentialId: "abc",
    });
    expect(Buffer.from(wrapper.salt, "base64")).toEqual(Buffer.from(salt));
    expect(wrapper.credentialId).toBe("abc");
  });
});

describe("items", () => {
  const note = {
    title: "Launch plan",
    content: "Post three times a week",
    tags: ["growth"],
  };

  it("encrypts so the server only sees ciphertext, and decrypts back", async () => {
    const key = await importVaultKey(generateVaultKeyBytes());
    const item = await encryptItem({
      key,
      fid: 5,
      id: "n1",
      kind: "note",
      value: note,
      updatedAt: "2026-12-12T00:00:00Z",
    });
    expect(item.ciphertext).not.toContain("Launch");
    expect(
      Buffer.from(item.ciphertext, "base64").toString("utf8"),
    ).not.toContain("Launch");
    await expect(decryptItem({ key, fid: 5, item })).resolves.toEqual(note);
  });

  it("refuses an item moved to another id or person", async () => {
    const key = await importVaultKey(generateVaultKeyBytes());
    const item = await encryptItem({
      key,
      fid: 5,
      id: "n1",
      kind: "note",
      value: note,
      updatedAt: "x",
    });
    await expect(
      decryptItem({ key, fid: 5, item: { ...item, id: "n2" } }),
    ).rejects.toThrow();
    await expect(decryptItem({ key, fid: 6, item })).rejects.toThrow();
    await expect(
      decryptItem({ key, fid: 5, item: { ...item, kind: "draft" } }),
    ).rejects.toThrow();
  });

  it("cannot be read with a different vault key", async () => {
    const key = await importVaultKey(generateVaultKeyBytes());
    const other = await importVaultKey(generateVaultKeyBytes());
    const item = await encryptItem({
      key,
      fid: 5,
      id: "n1",
      kind: "note",
      value: note,
      updatedAt: "x",
    });
    await expect(decryptItem({ key: other, fid: 5, item })).rejects.toThrow();
  });
});
