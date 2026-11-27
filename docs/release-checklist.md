# Release checklist

The first publication is done by hand. After it, tagged releases can publish through
`.github/workflows/release.yml` (Trusted Publishing on both registries, no stored secrets).

## Before the first publication

1. **Repository.** Create the GitHub repository and add it to `package.json`:
   `"repository": { "type": "git", "url": "https://github.com/alessandracosteant/saggar.git" }`,
   plus `"homepage"` and `"bugs"`. vsce needs it to resolve the README images.
2. **Publisher ID.** `package.json` says `"publisher": "alessandracosteant"`. It must be the ID of
   your VS Marketplace publisher _and_ your Open VSX namespace. Update the install commands in
   the README (`code --install-extension <publisher>.saggar`) if it changes.
3. **Checks.** `npm ci && npm run check && node scripts/release-gate.ts` — all green, release gate
   "no known failures".
4. **Manual QA.** Run [manual-qa.md](manual-qa.md) in VS Code and in VSCodium.
5. **Version.** `package.json` version = the version in `CHANGELOG.md`; move "Unreleased" items
   under it and set the date. `node scripts/release-notes.ts` prints that section (the release
   workflow fails if it is missing or undated, and uses it as the GitHub Release notes).
6. **Package.** `npm run package` → `saggar.vsix`. Inspect it: `unzip -l saggar.vsix` must list
   only the manifest, `package.json`, `readme.md`, `changelog.md`, `LICENSE.txt`, `icon.png` and
   `themes/*.json`.

## First publication, by hand

### VS Marketplace

1. Sign in at https://marketplace.visualstudio.com/manage and create the publisher (the ID from
   step 2).
2. Upload `saggar.vsix` from the publisher page (_New extension → Visual Studio Code_). This needs
   no token.
3. Check the listing: icon, banner, README images, both themes listed.

### Open VSX

All in the browser, free, no token (Open VSX wiki, _Publishing Extensions_):

1. Create a free Eclipse account at https://accounts.eclipse.org/user/register and fill in the
   _GitHub Username_ field with `alessandracosteant` (the same GitHub account used on
   open-vsx.org).
2. Sign in to https://open-vsx.org with GitHub → avatar → _Settings_ → _Log in with Eclipse_ →
   _Show Publisher Agreement_ → _Agree_.
3. _Publish_ (top right) → _Publish Extension_ → drop `saggar.vsix`. Publishing from the website
   creates the namespace matching the GitHub ID, which is the publisher ID `alessandracosteant`.
   The extension shows as deactivated for a few seconds while it is scanned.
4. Request ownership of the namespace (wiki page _Namespace Access_): without it the listing shows
   an "unverified publisher" warning, and Open VSX only lets an owner of a verified namespace
   register a trusted publisher.

## Afterwards: automatic publication on tags

1. **Marketplace Trusted Publishing** (after the first upload by hand: whether OIDC can create a
   new extension is not documented). Publisher page → _Trusted Publishing_ → _Create_: repository
   owner, repository `saggar`, workflow `release.yml`, no environment.
2. **Open VSX trusted publisher** (needs the verified namespace and the first version, from the
   steps above). https://open-vsx.org/user-settings/trusted-publishers → register
   the same repository and workflow for the namespace (for a private repository, pass the
   one-time registration code on the first run).
3. **Enable.** Repository → Settings → Variables → `PUBLISH = true`.
4. **Release.** Update `CHANGELOG.md` and the version, commit, `git tag vX.Y.Z && git push --tags`.
   The workflow checks, packages, creates the GitHub Release with the `.vsix`, and publishes.

Notes: Azure DevOps global PATs are being retired (announced for 1 December 2026, postponed to
27 January 2027); this pipeline does not use them. `npm audit` reports a moderate advisory in
`minimatch` inside `@vscode/vsce` (dev tool only, patterns under our control); the suggested fix
is a breaking downgrade of vsce, so it is tracked rather than forced.
