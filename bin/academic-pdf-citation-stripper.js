#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { stripAcademicText } from '../src/index.js';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

const HELP_TEXT = `academic-pdf-citation-stripper v${pkg.version}
Clean raw extracted academic paper text or Markdown for natural Text-to-Speech (TTS).

Usage:
  academic-pdf-citation-stripper [input-file | -] [options]
  strip-citations [input-file | -] [options]
  cat paper.txt | strip-citations [options]

Options:
  -o, --output <file>   Write cleaned text (or JSON with --json) to file (default: stdout)
      --report [file]   Write Skip Report JSON to <file>, or print to stderr if no path given
      --json            Output combined { text, report } JSON to stdout (or -o file)
      --keep-headers    Keep running headers, footers, arXiv stamps, and copyright lines
      --keep-page-numbers
                        Keep standalone page numbers and Roman numerals
      --keep-citations  Keep numeric ([12]) and author-year ((Smith et al., 2024)) citations
      --keep-urls       Keep raw URLs, DOIs, and arXiv IDs
      --keep-references Keep trailing References / Bibliography section
      --no-dehyphenate  Disable PDF line-break de-hyphenation
  -h, --help            Show this help message
  -v, --version         Print version number

Examples:
  strip-citations examples/sample-paper.txt
  strip-citations paper.txt -o clean.txt --report report.json
  cat paper.txt | strip-citations --json
`;

/**
 * Parse CLI arguments with careful handling of optional `--report [file]`.
 * @param {string[]} argv
 * @param {boolean} stdinIsTTY
 */
function parseArgs(argv, stdinIsTTY) {
  const config = {
    inputFile: null,
    outputFile: null,
    reportMode: 'none', // 'none' | 'stderr' | 'file'
    reportFile: null,
    json: false,
    help: false,
    version: false,
    options: {
      stripHeaders: true,
      stripPageNumbers: true,
      stripNumericCitations: true,
      stripAuthorYearCitations: true,
      stripUrlsAndDois: true,
      stripReferences: true,
      dehyphenate: true,
    },
  };

  let positionalEnded = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (positionalEnded) {
      if (config.inputFile !== null) {
        throw new Error(`Unexpected extra positional argument: ${arg}`);
      }
      config.inputFile = arg;
      continue;
    }

    if (arg === '--') {
      positionalEnded = true;
      continue;
    }

    if (arg === '-h' || arg === '--help') {
      config.help = true;
      continue;
    }

    if (arg === '-v' || arg === '--version') {
      config.version = true;
      continue;
    }

    if (arg === '-o' || arg === '--output') {
      const next = argv[i + 1];
      if (!next || (next.startsWith('-') && next !== '-')) {
        throw new Error(`Option ${arg} requires a file path argument.`);
      }
      config.outputFile = next;
      i++;
      continue;
    }

    if (arg.startsWith('--output=')) {
      const val = arg.slice('--output='.length);
      if (!val) {
        throw new Error('Option --output= requires a non-empty file path.');
      }
      config.outputFile = val;
      continue;
    }

    if (arg === '--report') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        config.reportMode = 'stderr';
        config.reportFile = null;
        continue;
      }

      // Disambiguate `strip-citations --report paper.txt` vs `strip-citations --report out.json paper.txt`
      // vs `cat paper.txt | strip-citations --report out.json` vs `strip-citations paper.txt --report out.json`
      const hasInputAlready = config.inputFile !== null;
      const hasAnotherPositionalAhead = argv
        .slice(i + 2)
        .some((token) => token === '-' || !token.startsWith('-'));

      if (hasInputAlready || hasAnotherPositionalAhead || !stdinIsTTY) {
        config.reportMode = 'file';
        config.reportFile = next;
        i++;
      } else {
        config.reportMode = 'stderr';
        config.reportFile = null;
      }
      continue;
    }

    if (arg.startsWith('--report=')) {
      const val = arg.slice('--report='.length);
      if (!val) {
        throw new Error('Option --report= requires a non-empty file path.');
      }
      config.reportMode = 'file';
      config.reportFile = val;
      continue;
    }

    if (arg === '--json') {
      config.json = true;
      continue;
    }

    if (arg === '--keep-headers') {
      config.options.stripHeaders = false;
      continue;
    }

    if (arg === '--keep-page-numbers') {
      config.options.stripPageNumbers = false;
      continue;
    }

    if (arg === '--keep-citations') {
      config.options.stripNumericCitations = false;
      config.options.stripAuthorYearCitations = false;
      continue;
    }

    if (arg === '--keep-urls') {
      config.options.stripUrlsAndDois = false;
      continue;
    }

    if (arg === '--keep-references') {
      config.options.stripReferences = false;
      continue;
    }

    if (arg === '--no-dehyphenate') {
      config.options.dehyphenate = false;
      continue;
    }

    if (arg === '-') {
      if (config.inputFile !== null) {
        throw new Error('Unexpected extra input argument: -');
      }
      config.inputFile = '-';
      continue;
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (config.inputFile !== null) {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
    config.inputFile = arg;
  }

  return config;
}

/**
 * Read all UTF-8 text from stdin.
 * @returns {Promise<string>}
 */
function readStdin() {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolvePromise(chunks.join('')));
    process.stdin.on('error', rejectPromise);
  });
}

/**
 * Write UTF-8 content to a file, creating parent directories if needed.
 * @param {string} filePath
 * @param {string} content
 */
function writeOutputFile(filePath, content) {
  const absPath = resolve(filePath);
  mkdirSync(dirname(absPath), { recursive: true });
  writeFileSync(absPath, content, 'utf8');
}

async function main() {
  const stdinIsTTY = Boolean(process.stdin.isTTY);
  let config;

  try {
    config = parseArgs(process.argv.slice(2), stdinIsTTY);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\nRun with --help for usage.\n`);
    process.exit(1);
  }

  if (config.help) {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }

  if (config.version) {
    process.stdout.write(`${pkg.version}\n`);
    process.exit(0);
  }

  let rawInput;
  try {
    if (config.inputFile && config.inputFile !== '-') {
      rawInput = readFileSync(resolve(config.inputFile), 'utf8');
    } else if (config.inputFile === '-' || !stdinIsTTY) {
      rawInput = await readStdin();
    } else {
      process.stderr.write(
        'Error: No input file provided and stdin is empty.\n' +
          'Pass a file path, "-", or pipe text via stdin. Run with --help for usage.\n',
      );
      process.exit(1);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      process.stderr.write(`Error: Input file not found: ${config.inputFile}\n`);
    } else {
      process.stderr.write(`Error reading input: ${err.message}\n`);
    }
    process.exit(1);
  }

  const result = stripAcademicText(rawInput, config.options);
  const primaryOutput = config.json
    ? `${JSON.stringify(result, null, 2)}\n`
    : result.text.length > 0
      ? `${result.text}\n`
      : '';

  try {
    if (config.outputFile) {
      writeOutputFile(config.outputFile, primaryOutput);
    } else {
      process.stdout.write(primaryOutput);
    }

    if (config.reportMode === 'stderr') {
      process.stderr.write(`${JSON.stringify(result.report, null, 2)}\n`);
    } else if (config.reportMode === 'file' && config.reportFile) {
      writeOutputFile(config.reportFile, `${JSON.stringify(result.report, null, 2)}\n`);
    }
  } catch (err) {
    process.stderr.write(`Error writing output: ${err.message}\n`);
    process.exit(1);
  }
}

main();
