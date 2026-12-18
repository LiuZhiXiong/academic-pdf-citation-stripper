/**
 * TTS readability polish:
 * 1. PDF line-break de-hyphenation (trans-\nformer -> transformer) while keeping
 *    in-line compound hyphens (state-of-the-art) untouched.
 * 2. Orphaned punctuation spacing cleanup (models . -> models.) and whitespace normalization.
 */

// Matches word fragments broken across a single newline by a hyphen or soft hyphen.
// Does not cross blank lines (\n\n) and preserves hyphenated compounds not broken across lines.
const LINE_BREAK_HYPHEN_PATTERN = /([A-Za-z]+)[-\u00AD][ \t]*\n[ \t]*([a-z]+)/g;

/**
 * De-hyphenate words broken across PDF line wraps.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function dehyphenateText(text, collector) {
  let result = text.replace(LINE_BREAK_HYPHEN_PATTERN, (_match, left, right) => {
    const joined = `${left}${right}`;
    collector.record('hyphenationsFixed', `${left}-\\n${right} -> ${joined}`);
    return joined;
  });

  // Remove any remaining invisible soft hyphens
  result = result.replace(/\u00AD/g, '');
  return result;
}

/**
 * Clean up orphaned spaces before punctuation, repeated horizontal spaces,
 * and excess blank lines so TTS engines pause naturally.
 * @param {string} text
 * @returns {string}
 */
export function polishTextForTts(text) {
  let result = text;

  // Collapse repeated horizontal spaces/tabs inside lines
  result = result.replace(/[ \t]{2,}/g, ' ');

  // Remove orphaned space before punctuation: "models ." -> "models."
  result = result.replace(/[ \t]+([,.;:?!])/g, '$1');

  // Remove orphaned space immediately inside opening brackets/parens if left after stripping
  result = result.replace(/([(\[])[ \t]+/g, '$1');
  result = result.replace(/[ \t]+([)\]])/g, '$1');

  // Collapse accidental duplicate punctuation left after stripping (e.g., "., ." or ";.")
  // Preserve ellipses ("...") untouched.
  result = result.replace(/,\s*\./g, '.');
  result = result.replace(/;\s*\./g, '.');

  // Trim trailing whitespace on each line and drop lines that became empty whitespace
  result = result
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, '').replace(/^[ \t]+$/g, ''))
    .join('\n');

  // Collapse 3+ newlines into a clean single blank line paragraph separator
  result = result.replace(/\n{3,}/g, '\n\n');

  return result.trim();
}
