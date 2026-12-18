import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, stripAcademicText } from '../src/index.js';

describe('stripAcademicText — running headers, footers & stamps', () => {
  it('strips repeated headers and footers across form-feed page boundaries', () => {
    const input = [
      'Proceedings of NeurIPS 2025   1\nFirst page body text.\nFooter Journal Banner',
      'Proceedings of NeurIPS 2025   2\nSecond page body text.\nFooter Journal Banner',
      'Proceedings of NeurIPS 2025   3\nThird page body text.\nFooter Journal Banner',
    ].join('\f');

    const { text, report } = stripAcademicText(input);
    expect(text).not.toContain('Proceedings of NeurIPS 2025');
    expect(text).not.toContain('Footer Journal Banner');
    expect(text).toContain('First page body text.');
    expect(text).toContain('Second page body text.');
    expect(text).toContain('Third page body text.');
    expect(report.counts.runningHeaders).toBe(6);
  });

  it('strips frequency-repeated running headers without form feeds and standalone stamps', () => {
    const input = [
      'arXiv:2401.12345v2 [cs.CL] 15 Jan 2024',
      'Preprint. Under review.',
      'IEEE TRANSACTIONS ON NEURAL NETWORKS',
      'Paragraph one discusses representation learning.',
      'Preprint. Under review.',
      'IEEE TRANSACTIONS ON NEURAL NETWORKS',
      'Paragraph two discusses calibration.',
      '© 2025 IEEE. Personal use is permitted.',
    ].join('\n');

    const { text, report } = stripAcademicText(input);
    expect(text).toBe(
      'Paragraph one discusses representation learning.\nParagraph two discusses calibration.',
    );
    expect(report.counts.runningHeaders).toBe(6);
  });

  it('respects stripHeaders: false', () => {
    const input = 'Preprint. Under review.\nBody paragraph.\nPreprint. Under review.';
    const { text, report } = stripAcademicText(input, { stripHeaders: false });
    expect(text).toContain('Preprint. Under review.');
    expect(report.counts.runningHeaders).toBe(0);
    expect(report.options.stripHeaders).toBe(false);
  });
});

describe('stripAcademicText — standalone page numbers', () => {
  it('strips Arabic, decorated, labeled, fractional, and Roman page numbers', () => {
    const input = [
      'Paragraph A.',
      '12',
      'Paragraph B.',
      '- 12 -',
      'Paragraph C.',
      '— 14 —',
      'Paragraph D.',
      'Page 4 of 18',
      'Paragraph E.',
      'Page 5',
      'Paragraph F.',
      '4 / 18',
      'Paragraph G.',
      'iv',
      'Paragraph H.',
      'xii',
      'Paragraph I.',
    ].join('\n');

    const { text, report } = stripAcademicText(input);
    expect(report.counts.pageNumbers).toBe(8);
    expect(text).not.toMatch(/^\s*(?:12|- 12 -|— 14 —|Page 4 of 18|Page 5|4 \/ 18|iv|xii)\s*$/m);
    expect(text).toContain('Paragraph A.');
    expect(text).toContain('Paragraph I.');
  });

  it('preserves Roman numeral section headings like "I. Introduction" and "IV. Results"', () => {
    const input = ['I. Introduction', 'We study audio clarity.', 'IV. Results', 'Accuracy rose.'].join(
      '\n',
    );
    const { text, report } = stripAcademicText(input);
    expect(text).toContain('I. Introduction');
    expect(text).toContain('IV. Results');
    expect(report.counts.pageNumbers).toBe(0);
  });

  it('respects stripPageNumbers: false', () => {
    const input = 'Intro text.\n- 12 -\nMore text.';
    const { text, report } = stripAcademicText(input, { stripPageNumbers: false });
    expect(text).toContain('- 12 -');
    expect(report.counts.pageNumbers).toBe(0);
  });
});

describe('stripAcademicText — numeric citations', () => {
  it('strips IEEE, Vancouver, and Springer numeric citations', () => {
    const input =
      'Deep models [12] outperform baselines [12, 14-16] across tasks [1–3, 7, 10–12], benchmarks [1; 4; 9], and ablations [1,2,3].';
    const { text, report } = stripAcademicText(input);
    expect(text).toBe(
      'Deep models outperform baselines across tasks, benchmarks, and ablations.',
    );
    expect(report.counts.numericCitations).toBe(5);
  });

  it('does NOT strip editorial brackets, arr[0], or Markdown links', () => {
    const input =
      'We keep [Note: measured on CPU], [emphasis added], arr[0], and [the dataset](https://example.org/data).';
    const { text, report } = stripAcademicText(input);
    expect(text).toContain('[Note: measured on CPU]');
    expect(text).toContain('[emphasis added]');
    expect(text).toContain('arr[0]');
    expect(text).toContain('the dataset');
    expect(text).not.toContain('https://example.org/data');
    expect(report.counts.numericCitations).toBe(0);
    expect(report.counts.urlsAndDois).toBe(1);
  });

  it('preserves Markdown links with numeric labels when stripUrlsAndDois is false', () => {
    const input = 'See reference [12](https://example.org/ref) and regular citation [14].';
    const { text, report } = stripAcademicText(input, { stripUrlsAndDois: false });
    expect(text).toContain('[12](https://example.org/ref)');
    expect(text).not.toContain('[14]');
    expect(report.counts.numericCitations).toBe(1);
  });
});

describe('stripAcademicText — author-year citations', () => {
  it('strips APA, Harvard, ACL, and NeurIPS parenthetical citations cleanly', () => {
    const input = [
      'Recent models (Smith et al., 2024).',
      'Multiple works (Smith & Jones, 2020; Lee et al., 2023a, b) agree.',
      'Prior scaling laws (e.g., Vaswani et al., 2017; Devlin et al., 2019) hold.',
      'As analyzed earlier (see Brown et al., 2020, p. 42), latency drops.',
      'Closed systems (OpenAI, 2023) and longitudinal studies (Smith, 2020, 2021) differ.',
      'European surnames (van der Berg & O\'Connor, 2019) also work.',
    ].join('\n');

    const { text, report } = stripAcademicText(input);
    expect(text).toBe(
      [
        'Recent models.',
        'Multiple works agree.',
        'Prior scaling laws hold.',
        'As analyzed earlier, latency drops.',
        'Closed systems and longitudinal studies differ.',
        'European surnames also work.',
      ].join('\n'),
    );
    expect(text).not.toContain(' .');
    expect(text).not.toContain('()');
    expect(report.counts.authorYearCitations).toBe(7);
  });

  it('preserves normal parenthetical prose and non-citation date ranges', () => {
    const input =
      'Performance scales well (see Figure 2) with small weights (about 80 MB) written in modern languages (e.g., Python and Rust) across data from (1998–2024), updated (Since 2020) and (January 2024).';
    const { text, report } = stripAcademicText(input);
    expect(text).toContain('(see Figure 2)');
    expect(text).toContain('(about 80 MB)');
    expect(text).toContain('(e.g., Python and Rust)');
    expect(text).toContain('(1998–2024)');
    expect(text).toContain('(Since 2020)');
    expect(text).toContain('(January 2024)');
    expect(report.counts.authorYearCitations).toBe(0);
  });

  it('supports stripCitations shorthand option', () => {
    const input = 'Models [12] and papers (Smith et al., 2024) remain.';
    const { text, report } = stripAcademicText(input, { stripCitations: false });
    expect(text).toContain('[12]');
    expect(text).toContain('(Smith et al., 2024)');
    expect(report.counts.numericCitations).toBe(0);
    expect(report.counts.authorYearCitations).toBe(0);
  });
});

describe('stripAcademicText — URLs, DOIs & arXiv IDs', () => {
  it('strips URLs, DOIs, and arXiv IDs while preserving Markdown labels and sentence punctuation', () => {
    const input = [
      'Visit https://example.com/paper_(v2) or http://example.org/test.html.',
      'Mirror at www.example.edu/lab.',
      'Identifiers: doi:10.1038/s41586-021-03819-2, DOI: 10.1145/1234567.1234568, and 10.1000/xyz123.',
      'Preprint ID (arXiv:2406.03807v1).',
      'Read [our open dataset](https://huggingface.co/datasets/demo) today.',
    ].join('\n');

    const { text, report } = stripAcademicText(input);
    expect(text).not.toMatch(/https?:\/\/|www\.|10\.\d{4}|arXiv:/i);
    expect(text).toContain('Read our open dataset today.');
    expect(text).not.toContain('()');
    expect(report.counts.urlsAndDois).toBe(8);
  });
});

describe('stripAcademicText — References section removal', () => {
  it.each([
    'References',
    '# References',
    '## References',
    '7. References',
    'Bibliography',
    'Works Cited',
    'Literature Cited',
  ])('removes trailing section headed by "%s"', (heading) => {
    const input = [
      'Main paper body text.',
      '',
      heading,
      '[1] First citation entry.',
      '[2] Second citation entry.',
    ].join('\n');

    const { text, report } = stripAcademicText(input);
    expect(text).toBe('Main paper body text.');
    expect(report.counts.referencesLines).toBe(3);
  });

  it('does not count citations inside stripped References section', () => {
    const input = [
      'Body sentence (Smith et al., 2024).',
      '',
      'References',
      '[1] Smith et al. (2024). Paper title. https://example.com/1',
      '[2] Jones et al. (2023). Other title. doi:10.1000/abc',
    ].join('\n');

    const { report } = stripAcademicText(input);
    expect(report.counts.referencesLines).toBe(3);
    expect(report.counts.numericCitations).toBe(0);
    expect(report.counts.authorYearCitations).toBe(1);
    expect(report.counts.urlsAndDois).toBe(0);
  });
});

describe('stripAcademicText — de-hyphenation, polish & Skip Report', () => {
  it('joins PDF line-break hyphens while keeping inline compound hyphens intact', () => {
    const input = 'Our state-of-the-art trans-\nformer uses low-bit quantiza-\ntion.';
    const { text, report } = stripAcademicText(input);
    expect(text).toBe('Our state-of-the-art transformer uses low-bit quantization.');
    expect(report.counts.hyphenationsFixed).toBe(2);
    expect(report.samples.hyphenationsFixed).toEqual([
      'trans-\\nformer -> transformer',
      'quantiza-\\ntion -> quantization',
    ]);
  });

  it('respects dehyphenate: false', () => {
    const input = 'A trans-\nformer model.';
    const { text, report } = stripAcademicText(input, { dehyphenate: false });
    expect(text).toContain('trans-\nformer');
    expect(report.counts.hyphenationsFixed).toBe(0);
  });

  it('bounds samples per category and computes accurate Skip Report stats', () => {
    const manyCitations = Array.from({ length: 15 }, (_, idx) => `Point [${idx + 1}].`).join(' ');
    const { text, report } = stripAcademicText(manyCitations);
    expect(report.counts.numericCitations).toBe(15);
    expect(report.counts.totalItemsSkipped).toBe(15);
    expect(report.samples.numericCitations).toHaveLength(10);
    expect(report.stats.originalChars).toBe(manyCitations.length);
    expect(report.stats.cleanChars).toBe(text.length);
    expect(report.stats.charsRemoved).toBe(manyCitations.length - text.length);
    expect(report.stats.reductionPercent).toBeGreaterThan(0);
    expect(report.stats.estimatedSecondsSaved).toBeGreaterThan(0);
    expect(report.options).toEqual(DEFAULT_OPTIONS);
  });

  it('handles empty input and throws TypeError on non-string input', () => {
    const empty = stripAcademicText('');
    expect(empty.text).toBe('');
    expect(empty.report.stats.reductionPercent).toBe(0);
    expect(empty.report.counts.totalItemsSkipped).toBe(0);
    expect(() => stripAcademicText(/** @type {any} */ (null))).toThrow(TypeError);
  });

  it('cleans examples/sample-paper.txt cleanly with accurate Skip Report counts', () => {
    const sample = readFileSync(new URL('../examples/sample-paper.txt', import.meta.url), 'utf8');
    const { text, report } = stripAcademicText(sample);

    expect(text).toContain('I. Introduction');
    expect(text).toContain('state-of-the-art');
    expect(text).toContain('[Note: measured on a single laptop CPU]');
    expect(text).toContain('(about 80 MB)');
    expect(text).toContain('(e.g., Python and Rust)');
    expect(text).toContain('(see Figure 2)');
    expect(text).toContain('(1998–2024)');
    expect(text).toContain('the benchmark suite');
    expect(text).toContain('preprocessing');
    expect(text).toContain('transformer');

    expect(text).not.toContain('Preprint. Under review.');
    expect(text).not.toContain('Proceedings of NeurIPS 2025');
    expect(text).not.toContain('arXiv:2503.11428v2');
    expect(text).not.toContain('© 2025 IEEE');
    expect(text).not.toContain('Page 3 of 3');
    expect(text).not.toContain('Smith et al., 2024');
    expect(text).not.toContain('[1, 4-6]');
    expect(text).not.toContain('https://');
    expect(text).not.toContain('doi:10.1038');
    expect(text).not.toContain('Attention Is All You Need');

    expect(report.counts.runningHeaders).toBeGreaterThanOrEqual(6);
    expect(report.counts.pageNumbers).toBe(3);
    expect(report.counts.numericCitations).toBe(4);
    expect(report.counts.authorYearCitations).toBe(6);
    expect(report.counts.urlsAndDois).toBe(5);
    expect(report.counts.referencesLines).toBe(7);
    expect(report.counts.hyphenationsFixed).toBe(4);
    expect(report.counts.totalItemsSkipped).toBe(
      report.counts.runningHeaders +
        report.counts.pageNumbers +
        report.counts.numericCitations +
        report.counts.authorYearCitations +
        report.counts.urlsAndDois +
        report.counts.referencesLines,
    );
  });
});
