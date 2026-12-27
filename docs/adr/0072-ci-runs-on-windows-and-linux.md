# 72. CI runs on Windows and Linux

> **Status:** Amended by [0073](0073-macos-packages-are-built-on-main-and-studio-releases.md) · **Date:** 2026-12-27

Which platforms must pass before Studio artifacts and the oms npm package are produced?

## Decision

Run Studio and oms CI on Windows and Linux only. The desktop matrix packages Windows x64 and Linux x64/ARM64.
Both the Build workflow's oms job and the npm publication workflow verify the CLI on Windows and Linux.
The publication workflow still runs typechecking and tests, packs once, verifies that same tarball on both systems,
and publishes it through the protected `npm-release` environment and npm trusted publishing.

Do not run macOS test, packaging or signing jobs in CI. Keep the local macOS build configuration and application
identity. Release assembly accepts the three remaining desktop outputs and requires their Windows/Linux installers
and Linux update metadata; it does not require or generate macOS assets.

## Consequences

Hosted ARM64 runner allocation repeatedly cancelled jobs, while Intel Homebrew installations stalled on an
unsupported platform. Neither should block npm publication. This changes the platform coverage described in
ADRs 0020 and 0045; their tag, tarball verification and publication rules otherwise remain in effect.

macOS compatibility is no longer established by CI. A maintainer distributing a macOS build must build, sign,
notarise and validate it locally. Future CI releases will not include macOS installers or update metadata.
