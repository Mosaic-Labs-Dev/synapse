# How should release CI sign and verify first-install packages?

**Proposed research for [#463](https://github.com/Mosaic-Labs-Dev/vanilla/issues/463), 2026-12-16.** [#128](https://github.com/Mosaic-Labs-Dev/vanilla/issues/128) will publish installers for the desktop app ([#87](https://github.com/Mosaic-Labs-Dev/vanilla/issues/87)). This note recommends a format, signer, credential prerequisites and an independent verification step for each platform, and proposes acceptance checks for #128. Updates are out of scope ([#187](https://github.com/Mosaic-Labs-Dev/vanilla/issues/187), [#373](https://github.com/Mosaic-Labs-Dev/vanilla/issues/373)); so is the shell choice ([ADR-0075](../decisions/0075-desktop-shell.md), Proposed: Electron for the prototype).

**Short answer.** Every platform needs a signer identity that the project does not yet hold, and each one depends on who the publisher legally is. Until that is settled, #128 can build and test unsigned artifacts but should not publish them as releases. On every platform, "the operating system accepted it" is not enough: the check must also confirm the **expected** signer, because a valid signature from someone else passes general policy.

## Recommendation per platform

| Platform | Format | Signer and prerequisites | Independent verification in CI | Status |
|---|---|---|---|---|
| Windows | Signed installer (`.exe`) | Authenticode certificate from a public-trust provider. Microsoft's Artifact Signing (formerly Trusted Signing) supports GitHub Actions, but public-trust identity validation is limited to organisations in listed countries (including the EU and UK) and to **individuals in the US or Canada** only; it needs an Azure subscription and a legal entity name, website, domain email and business identifier for organisations | `signtool verify /pa /v <file>` must succeed (exit 0), **and** the signer subject printed by `/v` must equal the expected publisher | Blocked on a legal publisher identity; not tested here (no Windows runner) |
| macOS | Notarised, Developer ID signed `.dmg` or `.zip` | Paid Apple Developer Program membership; **Developer ID Application** certificate; notarisation by App Store Connect API key (preferred for CI) or Apple ID app-specific password | Gatekeeper checks Developer ID and, since Catalina, notarisation; a user can override with "Open Anyway", so a launch proves nothing. Check the signing team and notarisation status explicitly (`codesign`, `spctl`, `stapler` forms **unverified** here) | Blocked on membership; not tested here (no macOS runner) |
| Linux | AppImage with a detached OpenPGP signature first; an APT repository later if packaging is wanted | One project OpenPGP signing key, its fingerprint published on a page users can check independently (project site and README) | Verify the detached signature **and** that the signing fingerprint equals the published one (fixture below) | Fixture passes; key not created |

Why AppImage first on Linux: one file runs on most distributions with no repository to host. Its embedded signature ([AppImage docs](https://docs.appimage.org/packaging-guide/optional/signatures.html)) is not checked by the runtime or desktop; users need a separate tool, and `--appimage-signature` only prints it. A detached `.sig` beside the file is checked with plain `gpg`, which is easier to document and to test in CI. For an APT repository later, `apt` refuses unsigned repositories by default and the key should be referenced per source with `Signed-By` from `/etc/apt/keyrings`, not added globally ([apt-secure(8)](https://man.archlinux.org/man/extra/apt/apt-secure.8.en)). The comparison's RPM tools ([rpmsign](https://rpm.org/docs/latest/man/rpmsign.1), [rpmkeys](https://rpm.org/docs/latest/man/rpmkeys.8)) apply only if an RPM is added. Which distributions to support is not decided here: **unverified**, for #128.

## Evidence

- **Windows.** [SignTool verify](https://learn.microsoft.com/en-us/windows/win32/seccrypto/using-signtool-to-verify-a-file-signature): the default verifies against the Windows driver policy, `/pa` uses the Default Authentication Verification Policy (the one for code-signing certificates), `/v` displays the signer certificate. Exit codes are 0 success, 1 failure, 2 warnings. Nothing in the tool checks a **specific** publisher, so CI must compare the signer itself. Artifact Signing eligibility and requirements are from its [quickstart prerequisites](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) and [FAQ](https://learn.microsoft.com/azure/trusted-signing/faq) (GitHub Actions listed as an integration; free and trial subscriptions not supported). Price and certificate lifetime were not checked.
- **macOS.** [Apple support 102445](https://support.apple.com/en-us/102445): outside the App Store, Gatekeeper checks the Developer ID signature and that the app is unaltered, and by default from Catalina also requires notarisation; users can override a block. [Electron Forge code signing](https://www.electronforge.io/guides/code-signing/code-signing-macos): certificates need a paid membership; Developer ID Application is for distribution outside the App Store; notarisation accepts an API key, an Apple ID with app-specific password, or a keychain profile.
- **CI separation.** [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) and [secure use](https://docs.github.com/en/actions/reference/security/secure-use) describe restricting secrets and the risk of consuming artifacts from untrusted workflows. Signing should run only in a release workflow on tags from `main`, in an environment that holds the credentials, and should build from source there rather than sign an artifact produced by a pull request build. Current [CI](../../.github/workflows/ci.yml) runs Ubuntu checks only and has no signing access.

## Fixture: expected signer, altered file, unexpected signer

Disposable keys only; they establish nothing about public trust. Run on Linux with GnuPG 2.4.4, 2026-12-16:

```sh
export GNUPGHOME=$(mktemp -d)
for k in expected other; do
  gpg --batch --passphrase '' --quick-gen-key "Test $k signer (fixture only) <$k@example.invalid>" ed25519 sign never
done
FP=$(gpg --with-colons --list-keys expected@example.invalid | awk -F: '/^fpr/{print $10; exit}')
head -c 4096 /dev/urandom > app.bin
gpg --batch --local-user expected@example.invalid --detach-sign -o app.bin.sig app.bin
gpg --batch --local-user other@example.invalid --detach-sign -o app.other.sig app.bin
cp app.bin altered.bin; printf x >> altered.bin
check() { # PASS only for a valid signature by the expected fingerprint
  v=$(gpg --batch --status-fd 1 --verify "$1" "$2" 2>/dev/null | awk '/VALIDSIG/{print $3}')
  [ "$v" = "$FP" ] && echo PASS || echo FAIL
}
check app.bin.sig app.bin       # PASS
check app.bin.sig altered.bin   # FAIL: no valid signature
check app.other.sig app.bin     # FAIL: valid signature, unexpected signer
```

A missing signature also fails (`gpg --verify` on the bare file exits 2). The third case is the one a plain "signature is valid" check would wrongly pass. Windows and macOS equivalents need their own runners and were **not** run.

## Proposed acceptance checks for #128

1. Release builds run only from a protected tag in a workflow that pull requests cannot trigger; signing credentials live in a protected environment.
2. For each artifact, CI verifies the signature **and** compares the signer (Windows subject, macOS team identifier, Linux fingerprint) with a value committed in the repository. A valid signature from another signer fails the job.
3. macOS artifacts are notarised and the notarisation is checked by command, not by launching.
4. A test job runs the same check against a deliberately altered artifact and an unsigned one and expects failure.
5. The release page lists the expected signer for each platform and how to check it.

## ADR changes

None yet. Choosing the signer identity (who the legal publisher is) and the Linux formats is a decision for #128 and needs a new ADR then; ADR-0075 is unaffected.

## Sources and access

Checked 2026-12-16 from the official pages linked above. Not checked: Artifact Signing price and certificate lifetime, Apple Developer Program fee, exact `codesign`/`spctl`/`stapler` invocations, SmartScreen reputation behaviour. No credentials were requested or recorded.
