/**
 * academic-pdf-citation-stripper
 * Zero-dependency ESM library for cleaning extracted academic paper text for TTS playback.
 */

import { buildSkipReport, createReportCollector } from './report.js';
import { stripRunningHeaders } from './rules/headers.js';
import { stripPageNumbers } from './rules/pageNumbers.js';
import { stripReferencesSection } from './rules/references.js';
import { stripUrlsAndDois } from './rules/urls.js';
import { stripAuthorYearCitations, stripNumericCitations } from './rules/citations.js';
import { dehyphenateText, polishTextForTts } from './rules/polish.js';

export const DEFAULT_OPTIONS = Object.freeze({
  stripHeaders: true,
  stripPageNumbers: true,
  stripNumericCitations: true,
  stripAuthorYearCitations: true,
  stripUrlsAndDois: true,
  stripReferences: true,
  dehyphenate: true,
  polishWhitespace: true,
});

/**
 * Resolve user options into normalized boolean flags.
 * Supports optional convenience shorthand `stripCitations: boolean`.
 * @param {object} [userOptions]
 * @returns {Record<string, boolean>}
 */
function resolveOptions(userOptions = {}) {
  const opts = userOptions && typeof userOptions === 'object' ? userOptions : {};
  const citationsShorthand =
    typeof opts.stripCitations === 'boolean' ? opts.stripCitations : undefined;

  return {
    stripHeaders:
      typeof opts.stripHeaders === 'boolean' ? opts.stripHeaders : DEFAULT_OPTIONS.stripHeaders,
    stripPageNumbers:
      typeof opts.stripPageNumbers === 'boolean'
        ? opts.stripPageNumbers
        : DEFAULT_OPTIONS.stripPageNumbers,
    stripNumericCitations:
      typeof opts.stripNumericCitations === 'boolean'
        ? opts.stripNumericCitations
        : (citationsShorthand ?? DEFAULT_OPTIONS.stripNumericCitations),
    stripAuthorYearCitations:
      typeof opts.stripAuthorYearCitations === 'boolean'
        ? opts.stripAuthorYearCitations
        : (citationsShorthand ?? DEFAULT_OPTIONS.stripAuthorYearCitations),
    stripUrlsAndDois:
      typeof opts.stripUrlsAndDois === 'boolean'
        ? opts.stripUrlsAndDois
        : DEFAULT_OPTIONS.stripUrlsAndDois,
    stripReferences:
      typeof opts.stripReferences === 'boolean'
        ? opts.stripReferences
        : DEFAULT_OPTIONS.stripReferences,
    dehyphenate:
      typeof opts.dehyphenate === 'boolean' ? opts.dehyphenate : DEFAULT_OPTIONS.dehyphenate,
    polishWhitespace:
      typeof opts.polishWhitespace === 'boolean'
        ? opts.polishWhitespace
        : DEFAULT_OPTIONS.polishWhitespace,
  };
}

/**
 * Clean raw extracted academic paper plain text or Markdown for Text-to-Speech (TTS)
 * playback and generate a structured Skip Report.
 *
 * @param {string} input Raw extracted academic paper text or Markdown.
 * @param {Partial<typeof DEFAULT_OPTIONS> & { stripCitations?: boolean; maxSamplesPerCategory?: number }} [options]
 * @returns {{ text: string, report: ReturnType<typeof buildSkipReport> }}
 */
export function stripAcademicText(input, options = {}) {
  if (typeof input !== 'string') {
    throw new TypeError('stripAcademicText expects a string as the first argument.');
  }

  const effectiveOptions = resolveOptions(options);
  const maxSamples =
    typeof options?.maxSamplesPerCategory === 'number' && options.maxSamplesPerCategory >= 0
      ? Math.floor(options.maxSamplesPerCategory)
      : 10;

  const collector = createReportCollector(maxSamples);

  // Normalize line endings while preserving \f form-feeds for page boundary detection
  let text = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 1. Running headers, footers, arXiv sidebar stamps, copyright lines
  if (effectiveOptions.stripHeaders) {
    text = stripRunningHeaders(text, collector);
  } else if (text.includes('\f')) {
    text = text.replace(/\f/g, '\n\n');
  }

  // 2. Standalone page numbers
  if (effectiveOptions.stripPageNumbers) {
    text = stripPageNumbers(text, collector);
  }

  // 3. Trailing References / Bibliography section (before citations/URLs so ref entries are counted once)
  if (effectiveOptions.stripReferences) {
    text = stripReferencesSection(text, collector);
  }

  // 4. Line-break de-hyphenation
  if (effectiveOptions.dehyphenate) {
    text = dehyphenateText(text, collector);
  }

  // 5. URLs, DOIs, arXiv IDs (handles Markdown links before citation rules)
  if (effectiveOptions.stripUrlsAndDois) {
    text = stripUrlsAndDois(text, collector);
  }

  // 6. Numeric citations ([12], [12, 14-16], etc.)
  if (effectiveOptions.stripNumericCitations) {
    text = stripNumericCitations(text, collector);
  }

  // 7. Author-year parenthetical citations ((Smith et al., 2024), etc.)
  if (effectiveOptions.stripAuthorYearCitations) {
    text = stripAuthorYearCitations(text, collector);
  }

  // 8. Whitespace and orphaned punctuation polish
  if (effectiveOptions.polishWhitespace) {
    text = polishTextForTts(text);
  }

  const report = buildSkipReport({
    originalText: input,
    cleanText: text,
    collector,
    options: effectiveOptions,
  });

  return { text, report };
}

export {
  stripRunningHeaders,
  stripPageNumbers,
  stripReferencesSection,
  stripUrlsAndDois,
  stripNumericCitations,
  stripAuthorYearCitations,
  dehyphenateText,
  polishTextForTts,
};
