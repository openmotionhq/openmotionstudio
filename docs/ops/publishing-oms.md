# Publishing oms

> **Status:** Current · **Updated:** 2026-12-27

How a version of `@openmotionhq/oms` reaches npm, and what a maintainer does for it.

A tag `oms-v<version>` on main runs `.github/workflows/publish-oms.yml`: it packs the tarball, drives it installed on
Linux and Windows, and publishes it on npm with `npm publish`.
oms verification and npm publication do not run on macOS. Studio builds macOS installers separately on main
and Studio release runs; see [ADR 0073](../adr/0073-macos-packages-are-built-on-main-and-studio-releases.md).
The decisions are
[ADR 0020](../adr/0020-oms-is-published-on-npm-from-a-tag.md) and
[ADR 0045](../adr/0045-oms-is-published-without-a-staged-approval.md).

## Which version

oms and the Studio share their minor version ([ADR 0064](../adr/0064-the-studio-and-oms-share-a-minor-version.md)):

- **A patch** (0.4.0 → 0.4.1) is oms's alone, for a change that leaves the film's format, the engine and the files the
  Studio reads as they were: its skill, a command's output, a fix.
- **A minor version** (0.4 → 0.5) is both's, for a change to anything they share. Set the same version in
  `apps/cli/package.json` and `apps/desktop/package.json` in one pull request, and push both tags, `oms-v<version>`
  and `v<version>`, on its merged commit; the Studio's tag builds its signed installers for GitHub Releases
  (`build.yml`, [code signing](code-signing.md)).

## A version

1. In a pull request, set `version` in `apps/cli/package.json` and add the change to `CHANGELOG.md`. Merge it.
2. Tag the merged commit and push the tag:

   ```bash
   git fetch origin main
   git tag oms-v<version> origin/main
   git push origin oms-v<version>
   ```

3. Wait for **Publish oms**: `pack`, then `verify` on Linux and Windows, then `publish`. When `publish` passes, the
   version is on npm. A version with a prerelease part (`0.2.0-beta.1`) goes to the dist-tag `next`, any other to
   `latest`.

A tag that names another version than `package.json`, or a commit main does not hold, stops at `pack`. A failed
`verify` publishes nothing: fix it on main, then move the tag to the fixed commit, since that version never reached npm:

```bash
git push origin :refs/tags/oms-v<version>
git fetch origin main
git tag -f oms-v<version> origin/main
git push origin oms-v<version>
```

A version npm has published never changes: a fix after it is a new version.

## Once, before the first version

The new scope is a new package; the old scope's publication history and trusted publisher do not transfer.
See [the migration checklist](openmotionhq-migration.md) for the cutover order and integration checks.

1. Verify the GitHub environment `npm-release` exists with the intended protection settings.
2. Choose an unused version and tag (never reuse an old scope's release tag). Update the CLI manifest and changelog
   on reviewed `main`, then push `oms-v<version>`.
3. Wait for `pack` and both `verify` jobs to pass. The first `publish` can fail because the new package has no
   trusted publisher yet. Download that run's `oms-tarball` artifact; do not substitute a locally rebuilt tarball.
4. Sign in as a maintainer allowed to publish to the `@openmotionhq` scope, inspect the artifact, and publish it:

   ```bash
   npm login
   npm publish ./openmotionhq-oms-<version>.tgz --access public --ignore-scripts
   ```

   For a prerelease, also pass `--tag next`. Replace `<version>` with the tested version.
5. On npmjs.com, in `@openmotionhq/oms` Settings, configure a trusted publisher:
   - GitHub Actions;
   - organisation `openmotionhq`, repository `openmotionstudio`;
   - workflow `publish-oms.yml`, environment `npm-release`, allowed to run `npm publish`.
6. Within two days of saving it, tag and publish a subsequent unused patch version through CI to validate the
   configuration. The bootstrap version is already published; do not try to publish it again.

From then on, use the regular version procedure above.
