/**
 * Standalone page number detection and removal.
 * Handles Arabic numerals, decorated numbers (- 12 -, — 12 —), Page X of Y,
 * fractions (4 / 18), and standalone Roman numerals (iv, xii) without touching
 * section headings such as "I. Introduction".
 */

const LOWER_ROMAN = /^(?=[ivxlc]+$)c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/;
const UPPER_ROMAN_MULTI = /^(?=[IVXLC]{2,}$)C{0,3}(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
const ANY_ROMAN =
  '(?:(?=[ivxlc]+)c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})|(?=[IVXLC]+)C{0,3}(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3}))';

const PAGE_NUMBER_PATTERNS = [
  // Pure Arabic page numbers: 12, 148
  /^[1-9]\d{0,3}$/,
  // Decorated Arabic page numbers: - 12 -, — 12 —, – 4 –, | 12 |
  /^[-–—·•|]\s*[1-9]\d{0,3}\s*[-–—·•|]$/,
  // Explicit page labels: Page 4, Page 4 of 18, Page 4 / 18
  /^Page\s+[1-9]\d{0,3}(?:\s*(?:of|\/)\s*[1-9]\d{0,3})?$/i,
  // Abbreviated page label: p. 12
  /^p\.\s*[1-9]\d{0,3}$/i,
  // Fractional page numbers: 4 / 18, 4/18
  /^[1-9]\d{0,3}\s*\/\s*[1-9]\d{0,3}$/,
  // Standalone lowercase Roman numerals: i, ii, iv, xii
  LOWER_ROMAN,
  // Standalone multi-char uppercase Roman numerals: II, IV, XII (avoids single I/V/X)
  UPPER_ROMAN_MULTI,
  // Decorated Roman numerals: - iv -, — XII —
  new RegExp(`^[-–—·•|]\\s*${ANY_ROMAN}\\s*[-–—·•|]$`),
  // Explicit Roman page labels: Page iv, Page XII
  new RegExp(`^Page\\s+${ANY_ROMAN}$`, 'i'),
];

/**
 * Determine whether a single line is a standalone page number.
 * @param {string} line
 * @returns {boolean}
 */
export function isStandalonePageNumber(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 32) {
    return false;
  }
  return PAGE_NUMBER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Strip standalone page number lines from text.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripPageNumbers(text, collector) {
  const lines = text.split('\n');
  const kept = [];

  for (const line of lines) {
    if (isStandalonePageNumber(line)) {
      collector.record('pageNumbers', line.trim());
      continue;
    }
    kept.push(line);
  }

  return kept.join('\n');
}
