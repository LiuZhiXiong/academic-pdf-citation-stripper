/**
 * Trailing References / Bibliography section detection and removal.
 * Matches plain text, Markdown headings, and numbered section headings such as:
 * "References", "# References", "## References", "7. References", "Bibliography",
 * "Works Cited", "Literature Cited".
 */

const REFERENCES_HEADING_PATTERN =
  /^(?:#{1,6}\s+)?(?:(?:\d+(?:\.\d+)*|[IVX]+)[.)]?\s+)?(?:References|Bibliography|Works\s+Cited|Literature\s+Cited|References\s+and\s+Notes)\s*:?\s*$/i;

/**
 * Strip the trailing References / Bibliography section from the heading onward.
 * Searches from the bottom up so an earlier Table of Contents entry does not
 * prematurely truncate the document.
 *
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripReferencesSection(text, collector) {
  const lines = text.split('\n');
  let headingIndex = -1;

  for (let i = lines.length - 1; i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (trimmed && REFERENCES_HEADING_PATTERN.test(trimmed)) {
      headingIndex = i;
      break;
    }
  }

  if (headingIndex === -1) {
    return text;
  }

  const keptLines = lines.slice(0, headingIndex);
  const removedLines = lines.slice(headingIndex);

  for (const line of removedLines) {
    const trimmed = line.trim();
    if (trimmed) {
      collector.record('referencesLines', trimmed);
    }
  }

  return keptLines.join('\n');
}
