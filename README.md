# academic-pdf-citation-stripper

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](./package.json)

**Zero-dependency CLI & pure ESM library that turns noisy extracted academic paper text into clean, natural prose for any Text-to-Speech (TTS) engine — complete with a structured Skip Report.**

---

## Why raw academic PDFs sound awful in TTS

If you have ever piped a research paper into a screen reader or TTS app, you already know the pain:

> *"Preprint. Under review. Modern trans- [pause] former architectures left bracket one comma four dash six right bracket open paren e g Vaswani et al comma two thousand seventeen semicolon Devlin et al comma two thousand nineteen close paren ... h t t p s colon slash slash ... page three of eighteen ... References bracket one ..."*

Every page break injects running headers, arXiv sidebars, copyright footers, page numbers, broken hyphenated words, dense IEEE/APA inline citations, raw DOIs, and a 50-entry bibliography at the end.

`academic-pdf-citation-stripper` strips academic scaffolding deterministically and locally in milliseconds while preserving real technical prose like `(see Figure 2)`, `(about 80 MB)`, `(e.g., Python and Rust)`, `[Note: ...]`, `state-of-the-art`, `I. Introduction`, and visible Markdown link labels.

---

## Quick Start

### 1-Line CLI Usage

```bash
# Clean a file and print TTS-ready text to stdout
npx academic-pdf-citation-stripper examples/sample-paper.txt

# Or via piped stdin (e.g., straight from pdftotext)
pdftotext paper.pdf - | npx strip-citations -o paper-clean.txt --report skip-report.json
```

### Node.js ESM Library Usage

```js
import { stripAcademicText } from 'academic-pdf-citation-stripper';

const raw = `
Preprint. Under review.

Transformers (e.g., Vaswani et al., 2017; Devlin et al., 2019) improved trans-
lation quality [1, 4-6] with a compact footprint (about 80 MB).

References
[1] A. Vaswani et al., "Attention Is All You Need," NeurIPS, 2017.
`;

const { text, report } = stripAcademicText(raw);

console.log(text);
// Transformers improved translation quality with a compact footprint (about 80 MB).

console.log(report.counts);
// {
//   runningHeaders: 1,
//   pageNumbers: 0,
//   numericCitations: 1,
//   authorYearCitations: 1,
//   urlsAndDois: 0,
//   referencesLines: 2,
//   hyphenationsFixed: 1,
//   totalItemsSkipped: 5
// }
```

---

## What It Cleans (and What It Protects)

| Category | Stripped | Preserved |
| --- | --- | --- |
| **Running headers & footers** | Page-boundary & repeated lines (`Preprint. Under review.`, `Proceedings of NeurIPS 2025`, `IEEE TRANSACTIONS ON ...`), standalone `arXiv:...` stamps, `© 2025 IEEE...` footers | Section headings (`# ...`), figures/tables (`Figure 1`), body prose |
| **Standalone page numbers** | `12`, `- 12 -`, `— 12 —`, `Page 4 of 18`, `Page 4`, `4 / 18`, standalone Roman numerals (`iv`, `xii`) | Section headings (`I. Introduction`, `IV. Experiments`), inline numbers |
| **Numeric citations** | `[12]`, `[12, 14-16]`, `[1–3, 7, 10–12]`, `[1; 4; 9]`, `[1,2,3]` | Editorial brackets (`[Note: ...]`, `[emphasis added]`), Markdown links `[label](url)`, `arr[0]` |
| **Author-year citations** | `(Smith et al., 2024)`, `(Smith & Jones, 2020; Lee et al., 2023a, b)`, `(e.g., Vaswani et al., 2017; Devlin et al., 2019)`, `(see Brown et al., 2020, p. 42)`, `(OpenAI, 2023)`, `(Smith, 2020, 2021)` | Normal parentheticals: `(see Figure 2)`, `(about 80 MB)`, `(e.g., Python and Rust)`, `(1998–2024)` |
| **URLs, DOIs & arXiv IDs** | `https://...`, `http://...`, `www....`, `doi:10.xxxx/...`, bare `10.1038/...`, `arXiv:2406.03807v1` | Visible labels of Markdown links (`[benchmark suite](https://...)` -> `benchmark suite`), sentence punctuation |
| **References section** | Trailing `References`, `Bibliography`, `Works Cited`, `Literature Cited` (`# References`, `7. References`, etc.) | Main body text |
| **TTS readability polish** | PDF line-break hyphens (`trans-\nformer` -> `transformer`), orphaned spaces before punctuation (`models .` -> `models.`), excess blank lines | Real inline compounds (`state-of-the-art`) |

---

## CLI Flags

Both `academic-pdf-citation-stripper` and the short alias `strip-citations` are exposed. Pass a file path, `-`, or pipe text through `stdin`.

| Flag | Description |
| --- | --- |
| `-o, --output <file>` | Write cleaned text (or JSON when combined with `--json`) to `<file>` instead of stdout |
| `--report [file]` | Print the Skip Report JSON to `stderr` if no path is given, or write pretty JSON to `<file>` |
| `--json` | Output `{ text, report }` as JSON to stdout (or `-o <file>`) |
| `--keep-headers` | Keep running headers, footers, arXiv stamps, and copyright notices |
| `--keep-page-numbers` | Keep standalone page numbers and Roman numerals |
| `--keep-citations` | Keep numeric and author-year citations |
| `--keep-urls` | Keep raw URLs, DOIs, and arXiv IDs |
| `--keep-references` | Keep the trailing References / Bibliography section |
| `--no-dehyphenate` | Disable PDF line-break de-hyphenation |
| `-h, --help` | Print usage help |
| `-v, --version` | Print version from `package.json` |

---

## Before / After Example

Running `strip-citations examples/sample-paper.txt --report` transforms this raw PDF extract:

### Before

```text
arXiv:2503.11428v2 [cs.CL] 18 Mar 2025
Preprint. Under review.

I. Introduction
Modern sequence-to-sequence speech architec-
tures have achieved state-of-the-art naturalness across conversational benchmarks (e.g., Vaswani et al., 2017; Devlin et al., 2019). Yet academic documents present distinct structural artifacts [2–5, 11]. Repeated conference banners, numeric references [12; 15; 18], and author-year lists (Smith & Jones, 2020; Lee et al., 2023a, b) interrupt sentence cadence and force listeners to hear dozens of spoken digits per paragraph (see Brown et al., 2020, p. 42).

- 2 -
For reproducibility, we release [the benchmark suite](https://github.com/example/local-tts-bench) alongside the public evaluation dataset (doi:10.1038/s41586-021-03819-2; arXiv:2406.03807v1).
```

### After

```text
I. Introduction
Modern sequence-to-sequence speech architectures have achieved state-of-the-art naturalness across conversational benchmarks. Yet academic documents present distinct structural artifacts. Repeated conference banners, numeric references, and author-year lists interrupt sentence cadence and force listeners to hear dozens of spoken digits per paragraph.

For reproducibility, we release the benchmark suite alongside the public evaluation dataset.
```

### Sample Skip Report JSON (`--report`)

```json
{
  "counts": {
    "runningHeaders": 7,
    "pageNumbers": 3,
    "numericCitations": 4,
    "authorYearCitations": 6,
    "urlsAndDois": 5,
    "referencesLines": 7,
    "hyphenationsFixed": 4,
    "totalItemsSkipped": 32
  },
  "samples": {
    "runningHeaders": [
      "Preprint. Under review.",
      "Proceedings of NeurIPS 2025",
      "arXiv:2503.11428v2 [cs.CL] 18 Mar 2025",
      "© 2025 IEEE. Personal use is permitted, but republication requires permission."
    ],
    "pageNumbers": ["1", "- 2 -", "Page 3 of 3"],
    "numericCitations": ["[1, 4-6]", "[2–5, 11]", "[12; 15; 18]", "[19]"],
    "authorYearCitations": [
      "(Smith et al., 2024)",
      "(e.g., Vaswani et al., 2017; Devlin et al., 2019)",
      "(Smith & Jones, 2020; Lee et al., 2023a, b)",
      "(see Brown et al., 2020, p. 42)",
      "(OpenAI, 2023)",
      "(Smith, 2020, 2021)"
    ],
    "urlsAndDois": [
      "https://github.com/example/local-tts-bench",
      "doi:10.1038/s41586-021-03819-2",
      "https://example.org/models/speech-v2",
      "10.1145/3589334.3645512",
      "arXiv:2406.03807v1"
    ],
    "referencesLines": [
      "References",
      "[1] A. Vaswani et al., \"Attention Is All You Need,\" Advances in Neural Information Processing Systems, 2017."
    ],
    "hyphenationsFixed": [
      "prepro-\\ncessing -> preprocessing",
      "trans-\\nformer -> transformer",
      "architec-\\ntures -> architectures",
      "quantiza-\\ntion -> quantization"
    ]
  },
  "stats": {
    "originalChars": 2919,
    "cleanChars": 1704,
    "charsRemoved": 1215,
    "reductionPercent": 41.6,
    "estimatedSecondsSaved": 81
  },
  "options": {
    "stripHeaders": true,
    "stripPageNumbers": true,
    "stripNumericCitations": true,
    "stripAuthorYearCitations": true,
    "stripUrlsAndDois": true,
    "stripReferences": true,
    "dehyphenate": true,
    "polishWhitespace": true
  }
}
```

---

## API Reference

```ts
import { stripAcademicText, DEFAULT_OPTIONS } from 'academic-pdf-citation-stripper';

const { text, report } = stripAcademicText(rawInput, {
  stripHeaders: true,
  stripPageNumbers: true,
  stripNumericCitations: true,
  stripAuthorYearCitations: true,
  stripUrlsAndDois: true,
  stripReferences: true,
  dehyphenate: true,
  polishWhitespace: true,
  maxSamplesPerCategory: 10,
});
```

Full TypeScript declarations are bundled in [`types/index.d.ts`](./types/index.d.ts).

---

## Development

```bash
npm install
npm test
```

## License

[MIT](./LICENSE) © 2026

---

## Prefer a zero-setup browser app with offline neural voices?

If you want to drop a PDF straight into your browser and listen immediately without piping files through a CLI, try **[PaperAloud](https://paperaloud.xiaomidi.fun/read-research-papers-aloud?utm_source=github&utm_medium=oss_companion&utm_campaign=citation_stripper)** — a browser-based academic PDF reader with offline neural voices and built-in citation skipping: **3 papers free, $24 once, 100% local** (no subscription, your PDFs never leave your device).
