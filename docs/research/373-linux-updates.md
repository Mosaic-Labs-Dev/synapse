# Signed in-app Linux updates: electron-updater or the Tauri updater?

[Issue #373](https://github.com/Mosaic-Labs-Dev/vanilla/issues/373) checks a claim in the [desktop-shell note](125-desktop-shell.md) and [ADR-0075](../decisions/0075-desktop-shell.md): that Tauri gives a direct signed Linux update route and Electron "needs another Linux route such as a package manager". Both looked only at Electron's built-in `autoUpdater`, not at electron-updater (from electron-builder).

**The claim still holds for stable releases, for a different reason.** Stable electron-updater (6.8.11) does update Linux AppImage, deb, rpm and pacman builds in the app, but it authenticates an update only by the sha512 in the update feed. Whoever can change the feed can change the hash, so nothing signed protects a Linux update. Signed update manifests (Ed25519) exist only in the 7.0.0 prerelease line. The Tauri 2 updater (2.14.1) requires a minisign signature over every update package, checked against a public key built into the app.

## What was checked

Pinned versions, read and tested on 2026-12-16:

| Package | Version | Channel |
|---|---|---|
| [electron-updater](https://www.npmjs.com/package/electron-updater) | 6.8.11 | `latest` (stable) |
| electron-updater | 7.0.0-alpha.16 | `next` (prerelease) |
| [builder-util-runtime](https://www.npmjs.com/package/builder-util-runtime) | 10.0.0-alpha.16 | dependency of 7.0.0-alpha.16 |
| [tauri-plugin-updater](https://crates.io/crates/tauri-plugin-updater) | 2.14.1 | stable (3.0.0-alpha.3 also exists) |
| [minisign-verify](https://crates.io/crates/minisign-verify) / [minisign](https://crates.io/crates/minisign) | 0.3.2 / 0.7.9 | the updater's verifier / a signer for the test |

Sources are the published package contents (npm tarballs, crates.io crate), read directly. The tests below run each project's own verification code on synthetic data. They do **not** install a packaged app on a clean Linux system, so the end-to-end steps (download, replace, restart) are from reading the code, not observed. That full test is still needed before release ([#187](https://github.com/Mosaic-Labs-Dev/vanilla/issues/187)).

## Results

| | electron-updater 6.8.11 (stable) | electron-updater 7.0.0-alpha.16 | Tauri updater 2.14.1 (stable) |
|---|---|---|---|
| How an update is authenticated on Linux | sha512 from the feed (`latest-linux.yml`) only. No signature code on the Linux path: `ignature` appears only in `AppUpdater.js` (a comment), `NsisUpdater.js` and the Windows verifier | Ed25519 signature over the manifest (`EBUM1` canonical form: version, staging, each file's url, sha512 and size), checked before any download when `updateManifestPublicKey` is set. Applies to every platform, since it runs in the shared `AppUpdater` | minisign signature over the package bytes, checked by `verify_signature` before install; `pubkey` is a required config field |
| Off by default? | Not available | Yes: with no key configured it logs a warning and skips verification. With a key, an unsigned manifest is refused (`ERR_UPDATER_MANIFEST_NOT_SIGNED`) | No: always on |
| Altered binary, feed hash changed to match | Accepted (by construction: the only check is the feed's own hash) | Rejected: the signed sha512 no longer matches (tested) | Rejected: signature fails (tested) |
| Wrong key | – | Rejected (tested) | Rejected (tested) |
| Attacker signs the altered update with their own key | – | Rejected (tested) | Rejected (tested) |
| Version substitution | – | Version is in the signed payload | The signed trusted comment carries the version; editing it breaks the signature (tested). Checking it against the announced version is opt-in (`require_signed_version`); without it, an older signature with no version can be replayed |
| Linux targets updated in the app | AppImage, deb (dpkg or apt), rpm, pacman | Same | AppImage (and gzipped AppImage with the `zip` feature), deb (`dpkg -i`), rpm (`rpm -U`) |
| Failed AppImage update | Deletes the running AppImage, then copies the new one into place: a failure in between can leave no app | Stages the new file next to the old one and renames it over it (atomic rename) | Moves the current AppImage to a backup in a private temp directory and moves it back if unpacking fails |

The electron-updater 7 test signs a manifest with a fresh Ed25519 key using `canonicalizeForSigning` and checks it with `verifyManifestSignatures`, the function `AppUpdater.verifyManifestSignature` calls. Release notes edited after signing still verify, as documented (cosmetic fields are not signed). The Tauri test reproduces the plugin's `verify_signature` decoding steps (base64, then `PublicKey::decode`, `Signature::decode`, `verify`) with the same minisign-verify version; it is a copy of those lines, not the plugin binary.

## What this changes

- "Tauri has a direct signed Linux route and Electron does not" is **still true for stable releases**, but Electron does have an in-app Linux route (electron-updater), protected only by the feed's checksum. The ADR's reason ("needs a package manager") is out of date.
- It would stop being true once electron-updater 7 ships as stable with signed manifests. The signing then covers the manifest, which pins each file's sha512, so the binary is covered indirectly; Tauri signs the package itself.
- With electron-updater 7, verification is opt-in: an app that forgets `updateManifestPublicKey` gets no protection, with only a log warning. A release check should fail the build if the key is missing.

## Recommended updates

- **[Desktop-shell note](125-desktop-shell.md), Linux row of the update table:** replace "No built-in updater" with "electron-updater 6.8.x updates AppImage, deb, rpm and pacman in the app, authenticated only by the feed's sha512; Ed25519-signed manifests exist only in 7.0.0 prereleases ([#373](373-linux-updates.md))".
- **[ADR-0075](../decisions/0075-desktop-shell.md), line 28:** replace "On Linux we would need a separate route such as a distribution package manager" with "On Linux, electron-updater updates in the app but, in stable releases, without a signature; signed manifests are prerelease only". The recommendation (prototype Electron first) does not need to change: signed Linux updates were named in #207 as the criterion that could flip it, and that criterion still favours Tauri today.
- **[#207](https://github.com/Mosaic-Labs-Dev/vanilla/issues/207):** decide whether a signed Linux update is needed before electron-updater 7 is stable. If it is, either use Tauri, or ship Linux through signed packages (as the note's OpenPGP route) until then.
- **[#187](https://github.com/Mosaic-Labs-Dev/vanilla/issues/187):** run the end-to-end test from #373 on a packaged app: tampered feed, wrong key and a failed update on a clean Linux install, for whichever shell is chosen.

## Reproducing

Electron (Node 22, in an empty directory with the two tarballs unpacked):

```js
// npm pack builder-util-runtime@10.0.0-alpha.16, unpack, npm i --omit=dev inside package/
import { generateKeyPairSync, sign, createHash, randomBytes } from "node:crypto";
import * as rt from "./package/dist/index.js";
const pem = (k) => k.export({ type: "spki", format: "pem" }).toString();
const good = generateKeyPairSync("ed25519");
const other = generateKeyPairSync("ed25519");
const sha = (b) => createHash("sha512").update(b).digest("base64");
const bin = randomBytes(1024);
const info = { version: "1.2.4", files: [{ url: "App-1.2.4.AppImage", sha512: sha(bin), size: bin.length }],
  path: "App-1.2.4.AppImage", sha512: sha(bin), releaseDate: "2026-12-16T00:00:00.000Z" };
const signWith = (i, key) => ({ ...i, signatures: [rt.createManifestSignatureEntry(pem(key.publicKey),
  sign(null, Buffer.from(rt.canonicalizeForSigning(i)), key.privateKey).toString("base64"))] });
const signed = signWith(info, good);
const tampered = { ...signed, files: [{ ...signed.files[0], sha512: sha(Buffer.concat([bin, Buffer.from("x")])) }] };
console.log({
  valid: rt.verifyManifestSignatures(signed, [pem(good.publicKey)]).ok, // true
  alteredSha512: rt.verifyManifestSignatures(tampered, [pem(good.publicKey)]).ok, // false
  wrongKey: rt.verifyManifestSignatures(signed, [pem(other.publicKey)]).ok, // false
  attackerKey: rt.verifyManifestSignatures(signWith(tampered, other), [pem(good.publicKey)]).ok, // false
});
```

Tauri (a new Cargo binary with `minisign = "0.7"`, `minisign-verify = "0.3"`, `base64 = "0.22"`):

```rust
use base64::Engine;
use std::io::Cursor;
fn b64(s: &str) -> String { base64::engine::general_purpose::STANDARD.encode(s) }
fn unb64(s: &str) -> String { String::from_utf8(base64::engine::general_purpose::STANDARD.decode(s).unwrap()).unwrap() }
// The decoding and verify steps of verify_signature in tauri-plugin-updater 2.14.1, src/updater.rs.
fn verify(data: &[u8], sig: &str, pk: &str) -> Result<(), String> {
    let pk = minisign_verify::PublicKey::decode(&unb64(pk)).map_err(|e| e.to_string())?;
    let sig = minisign_verify::Signature::decode(&unb64(sig)).map_err(|e| e.to_string())?;
    pk.verify(data, &sig, true).map_err(|e| e.to_string())
}
fn main() {
    let good = minisign::KeyPair::generate_unencrypted_keypair().unwrap();
    let other = minisign::KeyPair::generate_unencrypted_keypair().unwrap();
    let pk = |kp: &minisign::KeyPair| b64(&kp.pk.to_box().unwrap().to_string());
    let sign = |kp: &minisign::KeyPair, d: &[u8]| b64(&minisign::sign(None, &kp.sk, Cursor::new(d),
        Some("timestamp:0\tfile:App.AppImage\tversion:1.2.4"), None).unwrap().to_string());
    let data = b"appimage bytes".to_vec();
    let mut altered = data.clone(); altered.push(b'x');
    println!("{:?}", verify(&data, &sign(&good, &data), &pk(&good)));            // Ok
    println!("{:?}", verify(&altered, &sign(&good, &data), &pk(&good)));         // Err: verification failed
    println!("{:?}", verify(&data, &sign(&good, &data), &pk(&other)));           // Err: different key
    println!("{:?}", verify(&altered, &sign(&other, &altered), &pk(&good)));     // Err: different key
}
```
