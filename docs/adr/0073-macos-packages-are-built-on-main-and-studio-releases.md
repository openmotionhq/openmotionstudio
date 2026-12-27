# 73. macOS packages are built on main and Studio releases

> **Status:** Accepted · **Date:** 2026-12-27

When should CI produce Mac installers without making daily checks depend on Mac runners?

## Decision

Amend ADR 0072's desktop packaging policy. Include macOS ARM64 (`macos-15`) and x64 (`macos-15-intel`)
in the Build workflow only for pushes to main, Studio `v*` tags, and a `draft_release` workflow dispatch on main.
An ordinary manual run and all PRs, including PRs targeting main, use Windows/Linux only. Existing push triggers
remain unchanged: non-main branches have PR CI rather than a new push workflow.

Mac jobs build and package the application, validate configured signing, notarise when configured, check packaged
tools and upload DMG/ZIP artifacts. They do not run the typecheck/test suites, install Homebrew ffmpeg, or verify
the oms npm package. The supported local macOS packaging path remains available.

The release-draft job waits for all five desktop builds and assembles Windows x64, Linux x64/ARM64 and Mac
x64/ARM64 installers. Mac update manifests are included only when both notarised architectures supply them;
partial Mac metadata is rejected. Existing published releases are never modified.

Keep daily Windows/Linux checks, the Build workflow's oms verification, and npm publication gates unchanged.

## Consequences

Main pushes and Studio releases can wait for Mac runner capacity and Apple notarisation. Daily branch checks
and npm releases do not. Intel packaging does not use Homebrew. The two Mac architectures and existing signing
identities are retained, but CI does not establish macOS test-suite compatibility.
