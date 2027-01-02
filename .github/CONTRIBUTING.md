# Contributing

Thanks for helping. Bug reports, fixes, new tokens and documentation improvements are welcome.

## Before you start

- Security problems go through the [security policy](SECURITY.md), not through issues.
- For new public API, open an issue first so we can agree on names and behaviour.

## Setup

```bash
git clone https://github.com/VectoDE/ID-Generator.git
cd ID-Generator
npm ci
npm test
```

Node.js 22 or newer is required (`.nvmrc` pins 22).

| Command                    | What it does                                                                |
| -------------------------- | --------------------------------------------------------------------------- |
| `npm test`                 | Runs the test suite once                                                    |
| `npm run test:coverage`    | Tests with coverage; fails below the thresholds                             |
| `npm run build`            | Builds ESM, CommonJS, types and the CLI into `dist/`                        |
| `npm run dev:playground`   | Serves the playground on http://localhost:5173                              |
| `npm run smoke:playground` | Drives the built playground in headless Chrome, axe included (needs Chrome) |
| `npm run bench`            | Builds and runs the benchmarks                                              |
| `npm run check`            | Everything CI runs: lint, format, types, tests, build, package checks       |

## Layout

- `src/` is the isomorphic core. It only uses Web Crypto and standard JavaScript, so it runs in browsers, Deno, Bun
  and edge runtimes.
- `src/stores/file.ts`, `src/node.ts` and `src/cli/` use Node APIs. They are only reachable through
  `@vectode/id-generator/node` and the `id-generator` binary.
- `playground/` is the browser demo, `bench/` holds the benchmarks.

## Making a change

1. Branch from `main`: `fix/short-name` or `feat/short-name`.
2. Add or update tests. A bug fix comes with a test that fails without it.
3. Document public API with TSDoc and in the README; add an entry under "Unreleased" in `CHANGELOG.md`.
4. Run `npm run check`.

## Coding standards

CI enforces all of these; `npm run check` runs the same checks locally.

- TypeScript in strict mode with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `noImplicitOverride`.
- Oxlint with type-aware rules (tsgolint, built on TypeScript 7) for the TypeScript files, plus ESLint with
  ESLint for the JavaScript files (SonarCloud still analyses every pull request in CI). No warnings are allowed, and rules are only switched off in
  `.oxlintrc.json` or `eslint.config.js` with a comment that says why.
- Prettier formats every file; do not format by hand.
- Public functions validate their arguments at runtime and throw `IdGeneratorError` subclasses with a `code`.
- Comments explain why, not what. Exported API has TSDoc.
- Coverage stays above the thresholds in `vitest.config.ts`.

## Dependencies

- **Runtime:** none. The package only uses Web Crypto and standard JavaScript, and a runtime dependency needs an issue
  that explains why it cannot be avoided.
- **Development:** chosen for being widely used, actively maintained, permissively licensed and published with npm
  provenance where available. Added with `npm install -D --save-exact`, so versions are exact, and locked with
  integrity hashes in `package-lock.json`. CI installs only with `npm ci --ignore-scripts`.
- **GitHub Actions:** pinned to a full commit SHA with the version in a comment.
- **Tracking:** Dependabot opens weekly update pull requests for npm and Actions (patch and minor ones merge on their
  own once every check passes) and security updates as soon as an advisory appears. Dependency review, OSV-Scanner
  and `npm audit` check every pull request.

## Commits and pull requests

- Write commit messages in English, imperative mood, and explain why: `Keep seq unused when a value fails`.
- Sign off every commit exactly once (`git commit -s`); never add a second `Signed-off-by` line by hand. The sign-off certifies the
  [Developer Certificate of Origin](https://developercertificate.org/): you wrote the change or have the right to
  submit it under the project's license. A required check on every pull request rejects commits with zero or
  duplicate sign-offs, or one that does not match the commit author. GitHub adds the sign-off automatically to
  commits made in its web editor ("Require contributors to sign off on web-based commits" is on), and the
  squash-merge message defaults to the pull-request title only, so a web squash merge carries exactly one
  sign-off instead of copying the trailers of every squashed commit. That is the limit of GitHub's automation:
  it cannot add or deduplicate a sign-off on commits pushed from a local clone or created through the API, so
  those must be created once with `git commit -s` (or amended once) before pushing.
- One topic per pull request. Fill in the template.
- The package has no runtime dependencies. Keep it that way unless there is a strong reason.
- CI must be green before review. A pull request from someone other than the maintainer is merged to `main` only
  after the required checks pass, the maintainer (code owner) has approved the review, and the required checks
  pass again on the approved head; the `main` ruleset requires one code-owner approval, approval of the most
  recent push, resolved conversations and the required status checks. The maintainer's own pull requests use
  the ruleset's pull-request-only admin bypass for the approval requirement, with the same required checks.

## Code review

Every change reaches `main` through a pull request, and only a maintainer merges it. The reviewer reads the whole diff
and checks it against this list before approving:

1. **Purpose.** The pull request says what it changes and why, and links the issue it closes. It does one thing.
2. **Correctness.** The code does what the description says, including invalid arguments: they throw an
   `IdGeneratorError` subclass with a `code` instead of returning a wrong ID.
3. **Tests.** New behaviour and every fixed bug have a test that fails without the change. Coverage stays above the
   thresholds.
4. **Security.** Randomness comes from Web Crypto only, never `Math.random`; mapping random bytes to an alphabet has
   no modulo bias; inputs are validated. Changes to these areas get a second look at `docs/ASSURANCE.md`, which must
   still be true afterwards.
5. **Dependencies.** No runtime dependency. A new development dependency is justified in the description and pinned.
6. **Compatibility.** A change to the public API or to the format of generated IDs is either backwards compatible or
   labelled `breaking-change` with migration notes.
7. **Documentation.** TSDoc, README, `CHANGELOG.md` (under "Unreleased") and the playground match the change.
8. **Style.** The checks enforce formatting and lint rules; the reviewer looks at names, comments that explain why, and
   new files carrying the SPDX header.

The reviewer leaves a comment for each point that fails and approves only when none is left. Changes by the maintainer
go through the same checks, and CI runs them on every pull request.

## Releases

Releases are weekly and manual, never per merge: every Monday, and whenever the Release workflow is run by hand,
`.github/workflows/release.yml` releases whatever landed on `main` since the last version tag, if anything. It
checks the code again, raises the version, moves the "Unreleased" notes into a new `CHANGELOG.md` section, tags
the release commit and publishes the package as a GitHub release with a signed build attestation, to npm with
provenance and to GitHub Packages. With nothing new since the last tag, the run publishes nothing.

- The version step comes from the pull request labels: `breaking-change` makes a major release, `enhancement` a minor
  one, anything else a patch. Without a pull request, `BREAKING CHANGE` in a commit message or a `feat:` subject do
  the same.
- Put `[skip release]` in a commit message to leave it out, for example for a typo in the README.
- To release sooner or choose the step yourself, run the Release workflow by hand.

## License

By contributing you agree that your contribution is licensed under the [BSD 3-Clause License](../LICENSE).

Every file carries an [SPDX](https://spdx.dev/) header with the copyright holder and the license, or is covered by
`REUSE.toml` when it cannot hold a comment. CI checks this with the [REUSE](https://reuse.software/) tool; run
`uvx reuse lint` locally, and `uvx reuse annotate` adds the header to a new file.
