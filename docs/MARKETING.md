# Marketing material (prepared, not published)

Everything in this file is a draft kept inside this repository. Nothing here has been posted anywhere, and
nothing should be published without the maintainer's explicit decision. Every claim below is limited to what
the README, `package.json` and the changelog already state; no user counts, download numbers, benchmarks or
comparisons are invented here.

## One-liner

IDs from your own patterns, plus UUID v4/v7, ULID, NanoID-style IDs and Snowflake IDs. TypeScript, no runtime
dependencies, for Node.js, browsers, Deno and Bun.

## Repository description

IDs from your own patterns (INV-2026-00042) plus UUID v4/v7, ULID, NanoID and Snowflake. TypeScript, zero
dependencies, Node, browsers, Deno and Bun.

## Suggested topics

`cli`, `id-generator`, `ids`, `invoice-number`, `nanoid`, `sequence`, `snowflake`, `typescript`, `ulid`,
`uuid`, `uuidv7`

These match the topics already set on the repository; changing them is a repository-settings action, not a
file change.

## Short announcement draft (English)

> Invoice numbers like `INV-2026-00042`, member IDs from your own pattern, or standard UUID v7, ULID, NanoID
> and Snowflake IDs: `@vectode/id-generator` does all of it in TypeScript with no runtime dependencies.
>
> Persistent sequences, parsing IDs back, a CLI, and a browser playground:
> https://github.com/VectoDE/ID-Generator

## Short announcement draft (German)

> Rechnungsnummern wie `INV-2026-00042`, eigene ID-Muster oder UUID v7, ULID, NanoID und Snowflake:
> `@vectode/id-generator` kann das alles in TypeScript, ohne Runtime-Dependencies.
>
> Persistente Sequenzen, IDs wieder einlesen, eine CLI und ein Playground im Browser:
> https://github.com/VectoDE/ID-Generator

## Longer project description draft (English)

Most ID libraries give you one format. Real projects often need two kinds at once: a human-readable number
that follows a business pattern, such as an invoice or member number, and a standard format for database keys
or URLs. `@vectode/id-generator` covers both in one package.

Patterns combine literal text with tokens for sequences, dates, random parts and validated custom values, and
the same pattern can parse an ID back into its parts. Sequences can live in memory, in a JSON file with
locking, or in a store you implement for your own database. The standard formats are UUID v4 and v7, ULID,
NanoID-style IDs with custom alphabets, and Snowflake IDs with a configurable layout.

The core uses only Web Crypto and standard JavaScript, ships ESM, CommonJS and type declarations, and has no
runtime dependencies. A CLI (`id-generator` / `idgen`) and a browser playground are included.

## Social preview

Source image: [assets/social-preview.svg](assets/social-preview.svg) (1280 x 640).

Alt text: "ID Generator - IDs from your own patterns, plus UUID v4/v7, ULID, NanoID and Snowflake.
TypeScript, no runtime dependencies."

GitHub's social preview is a repository setting (Settings -> General -> Social preview). It cannot be set from
a committed file; the SVG is the prepared source, and uploading an exported PNG there is a manual maintainer
step.

## Claims checklist before any publication

- [ ] Every factual claim matches the current README and `package.json` (formats, runtimes, Node version,
      license, package name).
- [ ] No download, star, user or performance numbers unless they were measured or read from the source at
      publication time and the source is named.
- [ ] No comparison claims about other libraries without a reproducible, linked basis.
- [ ] Links checked: repository, npm package and playground.
- [ ] The maintainer has explicitly approved publishing this exact text on that exact channel.
