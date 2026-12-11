# Changelog

## [0.2.0] - 2026-11-17

### Added

- `dbml-tables::<model>[tables=…]` generates the table-reference section — a
  per-table heading, the table note as the caption, a field table and a
  relation list — from the same DBML the diagram uses. It is rendered as native
  AsciiDoc at site build time, so anchors, captions and relation numbering
  match a hand-written section.
- The `language` setting (`en` by default, `ru` or `zh-cn`) selects the labels
  the generated text uses.

### Changed

- A description is checked while it is generated: a missing model, a parse
  error or an unresolved `tables=` name becomes a caution block in the page and
  is counted when `validate: error` is set. Missing or outside-folder models
  always log an error. Parse and table-selection errors follow `validate`.
  A site that uses only `dbml-tables::` ships no `_dbml/` frame.
- The vendored `validate.mjs` answers a backward-compatible `describe` job
  beside its validation job; the MkDocs plugin's contract is unchanged.

## [0.1.1] - 2026-10-07

### Fixed

- A playbook or block value given as a mapping where a single value belongs —
  `theme: {mode: dark}` — is quoted as written in the error, as
  `{"mode":"dark"}`, instead of as `[object Object]`.

### Changed

- The diagram frame is built with current libraries, among them version 10
  of the DBML parser. Diagrams draw as before, but every page with one now
  downloads about 2.8 MB of compressed script in place of 1.8, and the package
  is 5.5 MB in place of 3.5.

## [0.1.0] - 2026-10-06

### Added

- `dbml::<model>[tables=…,height=…,theme=…]` draws a DBML Studio diagram of a
  model from the folder named by `models` in the playbook.
- The frame, its host script and the named models go into the site under
  `_dbml/`; pages link to them relatively, so the site works from a sub-path.
- Every drawn block is checked at build time; findings are warnings, or stop
  the build with `validate: error`.
