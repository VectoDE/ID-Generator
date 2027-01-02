# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- Corrected the static analysis and TypeScript checks listed in the assurance case and architecture guide (#63).

### Added

- Four ready-made presets for common business documents (#59): `deliveryNote` (`DN-WH1-2026-00042`),
  `creditNote` (`CN-2026-00042`, a sequence separate from invoice numbers), `customer` (`CUST-B2B-000042`, no year
  so the number stays stable) and `ticket` (`TKT-SUPPORT-00042`). Warehouse, segment and queue codes are normalized
  and validated like the club preset and round-trip through `parse()`; all four appear in the README preset table,
  the CLI `presets` list and the playground
- Batch API for sequence stores (#57): `SequenceStore` gained an optional `nextBatch(scope, count)` that takes
  `count` consecutive numbers in one call, implemented by `MemorySequenceStore` and `FileSequenceStore` (one lock and
  one atomic file replace per batch, same crash and stale-lock guarantees). `generateMany` with `{seq}` validates
  every entry before taking any number — a rejected entry uses up no numbers — and then takes the numbers of each
  scope in one store call, falling back to repeated `next()` calls for stores without `nextBatch`, which keep working
  unchanged. A batch that would pass `Number.MAX_SAFE_INTEGER` fails without moving a counter. The benchmark gained a
  `generateMany(100)` file-store case
- Tested store examples for PostgreSQL, SQLite and Redis in `examples/stores/`, each implementing
  `next`/`peek`/`reset` atomically, with the naive read-then-write failure mode documented next to each one. CI
  runs them against real PostgreSQL and Redis service containers; they stay out of the published package and add
  no runtime dependencies (the `pg` and `redis` clients are development dependencies only, SQLite uses the
  built-in `node:sqlite`) (#58)
- Prepared open-source presentation material in `docs/MARKETING.md` with a social preview source image;
  nothing was published outside this repository
- Playground: CI now serves the built playground in headless Chrome and checks pattern generation, every
  preset, the standard formats and the read-an-ID section, plus an axe accessibility run that fails on serious
  or critical WCAG violations (#60)
- Playground: canonical URL, Open Graph and Twitter cards, truthful JSON-LD, `robots.txt`, `sitemap.xml`, a social
  preview image and a web manifest, all pointing at https://vectode-id-generator.pages.dev/. A faint, slowly drifting
  background and short entrance motion (transform and opacity only, fully off under `prefers-reduced-motion`),
  forced-colours and higher-contrast support, a noscript note and cache headers for the static assets

### Changed

- CI now tests Node 26 (Active LTS) alongside 22 and 24 (Maintenance LTS) on Linux and Windows; development
  stays pinned to Node 22, the oldest supported line (#62)
- The DCO check now requires exactly one `Signed-off-by` line per commit, matching the author; duplicate
  sign-off trailers are rejected (#60).
- TypeScript 7.1.2 is now the `typescript` version (the `typescript-7` alias is gone). Type-aware linting
  moved from typescript-eslint, whose peer range stops below TypeScript 6.1, to Oxlint with tsgolint, which
  is built on TypeScript 7; ESLint now covers the JavaScript files, and SonarCloud still analyses every pull request in CI (#9)

### Security

- The GitHub Actions workflows are now audited with zizmor in CI, the remaining
  runners (Scorecard analysis, branch cleanup and the Pages deploy) run with
  Harden-Runner in audit mode, and Dependabot version updates cool down for
  seven days before a pull request is opened.

## [2.1.11] - 2027-01-02

### Changed

- Releases are weekly (Mondays) and manual instead of after every merge to main

## [2.1.10] - 2027-01-02

### Changed

- Bump the actions group with 6 updates (harden-runner, codeql-action, upload-pages-artifact, osv-scanner-action) (#47)

## [2.1.9] - 2027-01-02

### Changed

- ci: verify the build attestation and the npm provenance in the release workflow (#44)

## [2.1.8] - 2027-01-02

### Changed

- Type-check with TypeScript 7.1.2 (installed as the `typescript-7` alias) and update typescript-eslint to 8.79.0; `inspectId` now accepts `unknown` and returns `unknown` for non-strings (#9)

## [2.1.7] - 2027-01-02

### Changed

- Bump fast-check from 4.11.0 to 5.0.1 and use its namespace import in the property tests (#41)

## [2.1.6] - 2026-12-17

### Changed

- ci: activate branch cleanup workflow with dry-run (#39)

## [2.1.5] - 2026-12-17

### Changed

- ci: stage branch cleanup workflow (owner activation) (#38)

## [2.1.4] - 2026-12-17

### Changed

- docs: deliver issue-completeness guard workflow for owner activation (#35)

## [2.1.3] - 2026-12-17

### Changed

- Remove the minimatch npm override; the lint tools now require minimatch ^11 themselves and the lockfile stays on 11.0.10 (#22).

## [2.1.2] - 2026-12-06

### Changed

- Bump cross-spawn from 7.0.6 to 7.1.2 (#27)
- Bump the development group with 6 updates (#25)
- Bump the development group with 4 updates (#23)
- Bump the actions group across 1 directory with 6 updates (#17)
- Bump the development group across 1 directory with 7 updates (#20)

## [2.1.1] - 2026-11-18

### Security

- minimatch 11.0.9 replaces 10.2.6 through an npm override (GHSA-g3hv-75wg-m249); the lint tools that still declare
  `^10` work with it. The published package is not affected.

## [2.1.0] - 2026-10-13

### Added

- Every file states its copyright holder and license in an SPDX header or in `REUSE.toml`; CI checks this with the
  REUSE tool.
- CI builds the npm package twice from separate clones and fails unless both tarballs are identical.
- The contributing guide has a checklist that every review goes through.

### Changed

- The playground moved to Cloudflare Pages (https://vectode-id-generator.pages.dev/), which sends a strict Content
  Security Policy and other security headers. The old GitHub Pages address forwards there.

## [2.0.3] - 2026-10-12

### Security

- Every GitHub release has the package tarball and its signed build attestation (Sigstore, SLSA provenance)
  attached; the same tarball is published to npm with provenance. The security policy explains how to verify it.
- Commits in pull requests must be signed off under the Developer Certificate of Origin, checked by a new workflow.
- Each GitHub release also carries a CycloneDX software bill of materials.
- Version tags are protected: only the release workflow can create them, and it only publishes commits on `main`.
- Release commits and version tags are signed (SSH), so GitHub shows them as verified.
- The release keys are secrets of a GitHub environment that only `main` can use.
- The security policy states how long versions get security updates and how secrets are handled.

### Added

- Documentation for the OpenSSF Best Practices badge (passing): architecture, security assurance case, roadmap,
  governance, coding standards and the security response process.
- README badge for OpenSSF Best Practices.

### Changed

- Development dependencies are pinned to exact versions.
- The code is type checked with TypeScript 7 as well as TypeScript 6. TypeScript 6 stays for linting, because
  typescript-eslint needs the compiler API that TypeScript 7 no longer ships.

## [2.0.2] - 2026-10-12

### Security

- Date formats in `{date:...}` are checked in linear time. The old check could backtrack exponentially on long formats
  such as `YYYYYYYY...Q` (CodeQL `js/redos`).

### Added

- Property-based tests with fast-check that fuzz the pattern parser, date formats, `inspectId()` and the round trips
  of generated IDs.
- Every change merged into `main` is released automatically to GitHub, npm (with provenance) and GitHub Packages. See
  "Releases" in the contributing guide.

### Changed

- The CI package test unpacks the tarball instead of running `npm install`, so no unpinned install runs in CI.

## [2.0.1] - 2026-10-12

First version on npm, as `@vectode/id-generator`.

### Fixed

- `FileSequenceStore` on Windows no longer fails with `EPERM` when it reads the lock file while another process is
  deleting it. It waits and tries again, as it already did for a busy rename.

### Changed

- The playground announces results through an `<output>` element, which screen readers support more widely than
  `role="status"` on a paragraph.
- The OpenSSF Scorecard workflow asks for `contents: read` instead of `read-all`.
- Releases publish to npm from GitHub Actions through Trusted Publishing, with provenance and without an npm token.
- README badges for the npm version and the SonarQube Cloud quality gate.

## [2.0.0] - 2026-10-12

A rewrite, released on GitHub only. See "Upgrading from 1.x" in the README.

### Added

- Pattern generator with built-in tokens `{seq}`, `{random}`, `{date}`, `{year}`, `{month}`, `{day}`, `{timestamp}`,
  `{uuid}`, `{uuid7}`, `{ulid}` and `{nanoid}`, value tokens with defaults, normalizers and validators, custom
  computed tokens, `transform` and `maxLength`.
- `preview()` that shows every token's value or error without using up a sequence number.
- `parse()` and `matches()` to read values back out of an ID.
- Presets `club` (the 1.x format), `invoice` and `order`.
- Standard formats: UUID v4, UUID v7 (monotonic, RFC 9562), ULID (monotonic), NanoID-style IDs with ready-made
  alphabets, Snowflake IDs with a configurable layout, and `collisionProbability()`.
- `inspectId()`, `isUuid()`, `isUlid()`, `uuidv7Timestamp()`, `ulidTimestamp()` and `parseSnowflake()`.
- Pluggable sequence stores: `MemorySequenceStore`, and `FileSequenceStore` (from `@vectode/id-generator/node`) with a
  lock file and atomic writes for several processes.
- Error classes with machine-readable codes.
- Command line `id-generator` / `idgen` with text, JSON and CSV output, counters that persist across runs, presets,
  `--preview`, `parse` and `inspect`.
- Browser playground on GitHub Pages and benchmarks (`npm run bench`).
- TypeScript types, ESM and CommonJS builds; the core runs in browsers, Deno and Bun.

### Changed

- `generate()` is asynchronous, so stores can live in a database.
- A sequence number is only used when every other token of the ID is valid.
- Node.js 22 or newer is required.

### Removed

- `createIDGenerator`, `generateBatch`, the `{sequence}` token and the CLI flags `--config`, `--club`, `--role`,
  `--area` and `--year`. Their replacements are listed in the README.

## [1.0.0] - 2024

First version, not published to npm.

[Unreleased]: https://github.com/VectoDE/ID-Generator/compare/v2.1.11...HEAD
[2.1.11]: https://github.com/VectoDE/ID-Generator/compare/v2.1.10...v2.1.11
[2.1.10]: https://github.com/VectoDE/ID-Generator/compare/v2.1.9...v2.1.10
[2.1.9]: https://github.com/VectoDE/ID-Generator/compare/v2.1.8...v2.1.9
[2.1.8]: https://github.com/VectoDE/ID-Generator/compare/v2.1.7...v2.1.8
[2.1.7]: https://github.com/VectoDE/ID-Generator/compare/v2.1.6...v2.1.7
[2.1.6]: https://github.com/VectoDE/ID-Generator/compare/v2.1.5...v2.1.6
[2.1.5]: https://github.com/VectoDE/ID-Generator/compare/v2.1.4...v2.1.5
[2.1.4]: https://github.com/VectoDE/ID-Generator/compare/v2.1.3...v2.1.4
[2.1.3]: https://github.com/VectoDE/ID-Generator/compare/v2.1.2...v2.1.3
[2.1.2]: https://github.com/VectoDE/ID-Generator/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/VectoDE/ID-Generator/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/VectoDE/ID-Generator/compare/v2.0.3...v2.1.0
[2.0.3]: https://github.com/VectoDE/ID-Generator/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/VectoDE/ID-Generator/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/VectoDE/ID-Generator/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/VectoDE/ID-Generator/releases/tag/v2.0.0
