# Encrypted vault

Notes on HomieHouse are end-to-end encrypted once a person turns on their vault. HomieHouse's servers store only ciphertext and cannot read them.

## What a person sees

1. **Notes → "Turn on your private vault".** A three-step sheet framed as a lesson:
   - _You hold the keys_: why nobody (including us) can reset it.
   - _Save your recovery code_: download, print or copy the recovery kit, then type the last 4 characters to prove it was saved.
     On an iPhone, iPad or Home Screen app, "Download kit" opens the share sheet (Save to Files, Notes, a password manager) instead of leaving the app. If the app reloads anyway, setup reopens at the same step with the same code.
   - _Add a passkey_ (where the browser supports it): unlock with Face ID, a fingerprint or a PIN.
2. Notes already in the browser move into the vault automatically and the plain copy is removed.
3. A green status bar shows "Saved and encrypted". "Lock this device" removes the key from the device.
4. On a new device the vault is locked: unlock with a passkey or the recovery code, then optionally add a passkey on that device.
5. If both the code and passkeys are lost, the only option is "Erase vault" (typed confirmation). The old notes can't be recovered.

## How it works

| Piece                                                                                               | Where                                                        |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Vault key: 256 random bits, made in the browser                                                     | `src/lib/vault/crypto.ts`                                    |
| Items: AES-256-GCM; the additional data binds each item to the FID, kind and id                     | `encryptItem` / `decryptItem`                                |
| Wrappers: the vault key encrypted under HKDF-SHA256(secret, salt)                                   | `wrapVaultKey` / `unwrapVaultKey`                            |
| Recovery code: 160 bits, `HHV1-XXXX-…` (Crockford base32, 8 groups)                                 | deliberately unlike a wallet phrase                          |
| Passkey secret: WebAuthn PRF output, one prompt for all of a person's passkeys (`evalByCredential`) | `src/lib/vault/passkey.ts`                                   |
| Unlocked key kept on the device as a non-extractable `CryptoKey` in IndexedDB                       | `src/lib/vault/device-store.ts`                              |
| Unfinished setup (after the code is shown) kept encrypted under a non-extractable key in IndexedDB; deleted on save, cancel or close, ignored after 24 hours | `src/lib/vault/setup-store.ts`                               |
| API: `GET/POST/PATCH/DELETE /api/vault`, `PUT /api/vault/items`                                     | ciphertext only                                              |
| Tables: `vault_keys` (wrappers JSON), `vault_items` (ciphertext, iv, updated_at, deleted)           | created lazily; included in `/api/my-data` export and delete |
| Sync: last write wins by `updated_at`; deletes are tombstones; stale writes are reported back       | `useNotesVault`, notes page                                  |

Rules the server enforces:

- Every vault must keep a recovery-code wrapper, so a lost passkey never locks someone out.
- A vault can't be overwritten by `POST`; erasing needs `confirm: "RESET MY VAULT"`.
- Item payloads must be base64 with size and count limits.

## Compose drafts

When the vault is unlocked on the device, the compose window saves the unfinished cast as one encrypted `draft` item (id `compose`), so the latest draft follows the person to their other devices. It is the same single draft slot as before, now end-to-end encrypted.

- Saves wait for a 2-second pause in typing, and are sent right away when the app is backgrounded or "Save draft" is pressed.
- Posting, scheduling or discarding a cast clears the draft with a tombstone.
- A draft left in the browser (`hh_compose_draft`) moves into the vault the next time compose opens; whichever copy was edited last wins, and the plain copy is removed.
- The compose window never unlocks the vault. If it's off, locked on this device, or can't be reached, drafts stay in the browser as before.
- Compose reads drafts only (`GET /api/vault?kind=draft`), not every note.
- Image URLs in a draft are encrypted along with the text; the uploaded images themselves are not encrypted.

`useComposeDraft` (`src/components/vault/useComposeDraft.ts`) holds this logic; `decryptDraft` and `pushDraft` are in `src/lib/vault/client.ts`.

## Sessions

Vault writes need the `write:vault` scope. Wallet sign-ins (which are read-only for Hypersnap until a signer is approved) now get `read:all` plus `write:vault`: proving the wallet is enough to own an encrypted vault. Sessions issued before this change don't have the scope; the notes page asks those people to sign in again.

## What the server can still see

Item ids, how many notes someone has, their sizes and when they were edited. Not titles, text or tags.

## Not done yet

- **Other screens** (saving a cast or a lesson to notes) still write to the browser first. The notes page moves those into the vault the next time it opens.
- **Compose inspiration** reads browser notes only, so it won't suggest vault notes yet.
- **Offline**: an unlocked vault needs a connection to load; there is no encrypted offline cache yet.
- **Ask Homie** never reads the vault. A "send this note to Ask Homie" action, if added, must be an explicit per-note choice.
