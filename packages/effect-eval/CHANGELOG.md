# @computis/effect-eval

## 0.2.0

### Minor Changes

- [`07b0ce5`](https://github.com/computis-labs/oss/commit/07b0ce5400805dcd954f262b4723be2ab7dffc3e) Thanks [@zRelux](https://github.com/zRelux)! - `Judge.make` accepts an optional `generate` function so you can grade responses through a custom structured output adapter while retaining the judge’s token accounting.

## 0.1.2

### Patch Changes

- Thanks [@zRelux](https://github.com/zRelux)! - Construct tagged syntax nodes, evaluation events and scorer expectations through their owning Effect constructors while preserving their existing data representation.

## 0.1.1

### Patch Changes

- [`e3e2dd9`](https://github.com/computis-labs/oss/commit/e3e2dd96aeee6e6b7918cf3d4b53ff0b8af65a0c) Thanks [@zRelux](https://github.com/zRelux)! - The errors are now `Schema.TaggedError` classes, so they carry a schema and can be encoded and decoded. Their fields and codes are unchanged.

## 0.1.0

### Minor Changes

- [`4c1266d`](https://github.com/computis-labs/oss/commit/4c1266d15254f37012bfbfb873db937c79923bff) Thanks [@Ceereals](https://github.com/Ceereals)! - First public release: evals for LLM features with Effect 4. Datasets, scorers and an LLM judge, metrics with confidence intervals, gates, variants and trials with pass@k, a run history with comparisons and rescoring, reporters for the terminal, Markdown, HTML and JSON, a CLI and a Vitest integration.
