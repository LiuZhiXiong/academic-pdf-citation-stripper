import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const BIN_PATH = fileURLToPath(
  new URL('../bin/academic-pdf-citation-stripper.js', import.meta.url),
);
const SAMPLE_PATH = fileURLToPath(new URL('../examples/sample-paper.txt', import.meta.url));
const PKG = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const tempDirs = [];

function createTempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'citation-stripper-test-'));
  tempDirs.push(dir);
  return dir;
}

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [BIN_PATH, ...args], {
    encoding: 'utf8',
    ...options,
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('CLI integration', () => {
  it('prints help with -h / --help and version with -v / --version', () => {
    const helpRes = runCli(['--help']);
    expect(helpRes.status).toBe(0);
    expect(helpRes.stdout).toContain('academic-pdf-citation-stripper');
    expect(helpRes.stdout).toContain('--report');

    const verRes = runCli(['--version']);
    expect(verRes.status).toBe(0);
    expect(verRes.stdout.trim()).toBe(PKG.version);
  });

  it('cleans a file argument to stdout and prints Skip Report JSON to stderr with --report', () => {
    const res = runCli([SAMPLE_PATH, '--report']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('Low-Latency On-Device Speech Synthesis');
    expect(res.stdout).not.toContain('Preprint. Under review.');
    expect(res.stdout).not.toContain('[1, 4-6]');

    const report = JSON.parse(res.stderr);
    expect(report.counts.totalItemsSkipped).toBeGreaterThan(25);
    expect(report.stats.reductionPercent).toBeGreaterThan(30);
  });

  it('supports piped stdin and "-" input with --json', () => {
    const raw = 'Neural models (Smith et al., 2024) scale well [1, 2].\n';
    const res = runCli(['-', '--json'], { input: raw });
    expect(res.status).toBe(0);

    const parsed = JSON.parse(res.stdout);
    expect(parsed.text).toBe('Neural models scale well.');
    expect(parsed.report.counts.numericCitations).toBe(1);
    expect(parsed.report.counts.authorYearCitations).toBe(1);
  });

  it('writes cleaned text with -o and report JSON with --report <file>', () => {
    const dir = createTempDir();
    const outPath = join(dir, 'clean.txt');
    const reportPath = join(dir, 'report.json');

    const res = runCli([SAMPLE_PATH, '-o', outPath, '--report', reportPath]);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('');

    const cleanText = readFileSync(outPath, 'utf8');
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(cleanText).toContain('III. Conclusion');
    expect(cleanText).not.toContain('References');
    expect(report.counts.referencesLines).toBe(7);
  });

  it('honors all --keep-* and --no-dehyphenate flags', () => {
    const raw = [
      'Preprint. Under review.',
      'Body trans-\nformer (Smith et al., 2024) [1] https://example.com.',
      'Preprint. Under review.',
      '12',
      'References',
      '[1] Ref entry.',
    ].join('\n');

    const res = runCli(
      [
        '--keep-headers',
        '--keep-page-numbers',
        '--keep-citations',
        '--keep-urls',
        '--keep-references',
        '--no-dehyphenate',
        '--json',
      ],
      { input: raw },
    );
    expect(res.status).toBe(0);
    const { text, report } = JSON.parse(res.stdout);
    expect(text).toContain('Preprint. Under review.');
    expect(text).toContain('trans-\nformer');
    expect(text).toContain('(Smith et al., 2024)');
    expect(text).toContain('[1]');
    expect(text).toContain('https://example.com');
    expect(text).toContain('12');
    expect(text).toContain('References');
    expect(report.counts.totalItemsSkipped).toBe(0);
    expect(report.counts.hyphenationsFixed).toBe(0);
  });

  it('exits non-zero with helpful stderr message on missing file or unknown flag', () => {
    const missing = runCli(['/nonexistent/path/paper.txt']);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('Input file not found');

    const badFlag = runCli(['--not-a-real-flag']);
    expect(badFlag.status).toBe(1);
    expect(badFlag.stderr).toContain('Unknown option');
  });
});
