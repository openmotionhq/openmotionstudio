# Moving Studio to OpenMotionHQ

> **Status:** Plan · **Updated:** 2026-12-27

Which repositories and packages move, and which steps a maintainer performs outside this checkout.

The checkout is prepared for the new names; repository transfers and registry publications are separate manual actions.
Freeze releases during the cutover. Merge these changes as part of the transfer, before pushing any release tags.
The website repository is not changed by this checkout: prepare and validate its changes separately.

## Scope

| Resource | Destination |
| --- | --- |
| `motionhubdev/openmotionstudio` | Transfer to `openmotionhq/openmotionstudio` |
| `motionhubdev/openmotionstudio-web` | Transfer to `openmotionhq/openmotionstudio-web` |
| `@motionhub/oms` | Publish `@openmotionhq/oms`; keep command `oms` |
| `@motionhub/harness` | Publish `@openmotionhq/harness` |
| `motionhubdev/motionhub` | Keep in place |
| `@motionhub/runtime`, `@motionhub/cli`, `@motionhub/remotion`, `@motionhub/hyperframes` | Keep names and ownership |

Do not split runtime or rewrite existing films, motion IDs, paths or runtime imports. Keep application IDs,
file associations, signing identities and installer filenames. Existing npm package versions and accepted ADRs
describe their original names; historical changelog entries and ADR bodies are not rewritten.

## 1. Prepare access and integrations

- Confirm administrator access to both source repositories and permission to create repositories in `openmotionhq`.
  The destination must not already contain either repository name or a conflicting fork.
- Confirm publishing access to the npm `openmotionhq` scope and check whether the destination package/version already
  exists with `npm view @openmotionhq/oms versions --json` and `npm view @openmotionhq/harness versions --json`.
  An authenticated registry 404 means the package may need its first publication; distinguish it from network errors.
- Record repository/environment secret and variable names, environments, rulesets, team access, GitHub App
  installations and external deployment connections. Do not export secret values into the repository.
- Verify the target organization's plan supports the private website's required protection and deployment features.
- Arrange SignPath's GitHub integration for the new repository and map its committers, reviewers and approvers.
  Keep the existing certificate and project unless SignPath requires a reviewed change.

## 2. Transfer and restore the website

1. In `motionhubdev/openmotionstudio-web`, use Settings → General → Danger Zone → Transfer ownership.
   Choose `openmotionhq`, keeping the repository name and private visibility.
2. In that checkout, update its remote, Studio release/download URLs, organization references and deployment bindings.
   Inspect its own configuration before editing; this repository cannot verify that private deployment.
3. Reauthorize GitHub Apps, webhooks and hosting connections as needed. Verify `openmotion.studio`, downloads,
   `/api/models`, skill assets and the release dispatch handler still work.
4. Create or replace the fine-grained `WEBSITE_DISPATCH_TOKEN` with resource owner `openmotionhq`, access limited to
   `openmotionstudio-web`, and Contents read/write. Save it as a secret on the Studio repository.

## 3. Transfer Studio and merge the prepared changes

1. Transfer `motionhubdev/openmotionstudio` to `openmotionhq` through the same Settings page, keeping its name and visibility.
2. Update the local clone:

   ```bash
   git remote set-url origin git@github.com:openmotionhq/openmotionstudio.git
   git fetch origin
   ```

3. Restore target-organization team access, rulesets and Actions permissions. Repository secrets remain associated
   with the repository; organization-level secrets, variables and App permissions must be checked separately.
4. Check `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`,
   `SIGNPATH_API_TOKEN`, `SIGNPATH_ORGANIZATION_ID` and `WEBSITE_DISPATCH_TOKEN` in their appropriate secret/variable scopes.
   Verify the `npm-release` environment and its protection settings.
5. Merge the prepared changes through the normal review process. Run the Build workflow and check historical releases,
   release assets and old URL redirects. Do not recreate repositories at either old location.

## 4. Publish harness manually

No harness publishing workflow is added by this migration. Publish from the reviewed commit on `main`, on a POSIX
shell (Linux, macOS or WSL); its current prepack script uses `rm`.

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
mkdir -p out/migration
pnpm --dir packages/harness pack --pack-destination ../../out/migration
npm login
npm publish out/migration/openmotionhq-harness-0.1.1.tgz --access public --ignore-scripts
```

The filename uses the current manifest version; replace it if the version changes. Inspect the packed manifest and
`dist` declarations/JavaScript before publishing. Confirm the package is public and grant the intended npm team access.
The Studio uses a workspace link, so this publication is for external consumers, not a prerequisite for local builds.
Ask other consumers (including Teamwork, if applicable) to update dependencies and imports separately.

## 5. Bootstrap oms, then verify trusted publishing

Use the [first-publication procedure](publishing-oms.md#once-before-the-first-version) for `@openmotionhq/oms`.
Do not reuse an existing `oms-v0.5.0` tag: choose an unused patch version in the current Studio minor line,
update the CLI manifest and changelog in a reviewed commit, then push its new tag on `main`.

- Wait for `pack` and both Linux and Windows `verify` jobs. Without a trusted publisher, `publish` is expected to fail.
- Download that run's tested tarball and publish it manually to bootstrap the new package.
- Configure the new package's trusted publisher: organization `openmotionhq`, repository `openmotionstudio`,
  workflow `publish-oms.yml`, environment `npm-release`. Do not merely leave the old package's configuration in place.
- Within two days of saving the configuration, publish a subsequent unused patch version through CI to validate it.
  Do not rerun publication of the already published bootstrap version.
- Verify package metadata, public access, provenance on the CI-published version, and installation on Linux and Windows.

## 6. Validate desktop delivery and retire old entry points

- Choose a new desktop patch version, update its manifest/changelog, and publish through the existing `v*` release flow.
  Validate macOS signing/notarisation and both architectures' installers, both Windows SignPath signing rounds,
  and Linux assets/update metadata. macOS packaging runs on main pushes and Studio release runs, without test suites.
- With an installed pre-migration version, test update discovery and download through the old API and asset URLs,
  restart into the new version where automatic installation is supported, and verify existing projects still open.
  Windows currently uses the website download path; verify that path separately.
- Verify the published release triggers Site, updates the website downloads, and exposes the new skill install URLs.
- Test `@openmotionhq/oms` in a clean environment. When replacing a global old install, uninstall `@motionhub/oms`
  first because both packages provide the same `oms` executable, then install the new package and reinstall the skill.
- Only after acceptance, add migration warnings; do not unpublish the old packages:

  ```bash
  npm deprecate @motionhub/oms "Moved to @openmotionhq/oms. Uninstall the old global package before installing the new one."
  npm deprecate @motionhub/harness "Moved to @openmotionhq/harness. Update dependencies and imports."
  ```

If acceptance fails, pause new releases and deprecation, keep old packages available, and fix forward with unused
versions. Published versions cannot be overwritten. Do not delete old assets or recreate the source repositories.

## References

- [GitHub repository transfers](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
- [npm scoped package transfers](https://docs.npmjs.com/transferring-a-package-from-a-user-account-to-another-user-account/)
- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
- [npm deprecation](https://docs.npmjs.com/deprecating-and-undeprecating-packages-or-package-versions/)
