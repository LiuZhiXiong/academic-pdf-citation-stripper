/**
 * Running header, running footer, arXiv sidebar stamp, and journal copyright removal.
 * Combines explicit page-boundary detection (using \f form feeds when present),
 * document-wide frequency detection for repeated short lines, and standalone
 * academic boilerplate stamp recognition.
 */

import { isStandalonePageNumber } from './pageNumbers.js';

const PROTECTED_LINE_PATTERNS = [
  /^#{1,6}\s+/,
  /^[-*+•]\s+/,
  /^\d+[.)]\s+/,
  /^[-_*=]{3,}$/,
  /^(?:Figure|Fig\.|Table|Algorithm|Theorem|Lemma|Proposition|Corollary|Definition|Proof|Section|Sec\.|Appendix|Equation|Eq\.|Listing|Example)\s+[A-Za-z0-9]/i,
];

const STANDALONE_STAMP_PATTERNS = [
  // Standalone arXiv sidebar/stamp lines: arXiv:2401.12345v2 [cs.CL] 15 Jan 2024
  /^arXiv:\s*(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)(?:\s+\[[^\]]+\])?(?:\s+\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})?\.?$/i,
  /^arXiv\s+preprint\s+arXiv:\s*(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)\.?$/i,
  // Copyright, IEEE/ACM footer notices, ISSN/ISBN banners
  /^(?:©\s*(?:\d{4}\b|\w)|\(c\)\s*(?:\d{4}\b|\w)|Copyright\b)/i,
  /^\d{3}-\d-\d{4}-\d{4}-\d\/\d{2}\/\$\d+(?:\.\d{2})?\s*©\s*\d{4}\b/i,
  /^(?:ISSN|ISBN)\s+[\dX-]{7,}/i,
  /^Digital Object Identifier\s+10\.\d{4,9}\//i,
  /^Authorized licensed use limited to:/i,
  // Explicit preprint / conference / journal header banners
  /^Preprint\.?\s*(?:Under review\.?|Work in progress\.?)?$/i,
  /^Under review(?:\s+as\s+a\s+(?:conference|workshop)\s+paper.*)?\.?$/i,
  /^Published as a (?:conference|workshop) paper at\b.{1,90}$/i,
  /^Proceedings of (?:the\s+)?.{3,100}$/i,
  /^IEEE\s+TRANSACTIONS\s+ON\s+[A-Z0-9\s,&:-]{4,110}$/,
  /^ACM\s+Transactions\s+on\s+[A-Za-z0-9\s,&:-]{4,100}$/,
];

/**
 * Check whether a trimmed line should never be treated as a generic repeated header.
 * @param {string} trimmed
 * @returns {boolean}
 */
function isProtectedLine(trimmed) {
  if (!trimmed || trimmed.length < 4 || trimmed.length > 140) {
    return true;
  }
  if (isStandalonePageNumber(trimmed)) {
    return true;
  }
  return PROTECTED_LINE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Check whether a line is an unmistakable standalone academic stamp or copyright footer.
 * @param {string} trimmed
 * @returns {boolean}
 */
function isStandaloneStamp(trimmed) {
  if (!trimmed || trimmed.length > 180) {
    return false;
  }
  return STANDALONE_STAMP_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Normalize a header/footer candidate so running headers that include a changing
 * page number (e.g. "Proceedings of NeurIPS 2025   3" vs "...   4") map to one key.
 * @param {string} line
 * @returns {string}
 */
function normalizeHeaderKey(line) {
  let key = line.trim();
  // Strip trailing "Page 4 of 18" or "Page 4"
  key = key.replace(/(?:\s*[-–—|·•]?\s*|\s{2,})Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?$/i, '');
  // Strip trailing separated page number: "Header   4" or "Header | 4" or "Header - 4"
  key = key.replace(/(?:\s{2,}|\s*[-–—|·•]\s*)\d{1,4}$/, '');
  // Strip leading separated page number: "4   Header" or "4 | Header"
  key = key.replace(/^\d{1,4}(?:\s{2,}|\s*[-–—|·•]\s*)/, '');
  // Collapse whitespace and lowercase
  return key.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Check if a line qualifies for document-wide frequency-based repeated header removal.
 * @param {string} trimmed
 * @returns {boolean}
 */
function isFrequencyHeaderCandidate(trimmed) {
  if (isProtectedLine(trimmed)) {
    return false;
  }
  if (trimmed.length < 6 || trimmed.length > 120) {
    return false;
  }
  // Running headers start with uppercase, digits, ©, or arXiv (not lowercase prose continuations)
  if (/^[a-z]/.test(trimmed) && !/^arXiv:/i.test(trimmed)) {
    return false;
  }
  // Avoid stripping repeated exclamatory/interrogative prose lines
  if (/[?!]$/.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Strip running headers, running footers, arXiv sidebar stamps, and copyright lines.
 * Expects raw text with \f form-feeds still intact if present.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripRunningHeaders(text, collector) {
  const hasFormFeeds = text.includes('\f');
  const pages = hasFormFeeds ? text.split('\f') : [text];

  // Phase 1: Page-boundary header/footer detection across \f-separated pages
  const boundaryKeys = new Set();
  if (pages.length >= 2) {
    const keyPageCounts = new Map();

    for (const page of pages) {
      const lines = page.split('\n');
      const nonEmptyIndices = [];
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim()) {
          nonEmptyIndices.push(i);
        }
      }
      if (nonEmptyIndices.length === 0) {
        continue;
      }

      const boundaryIndices = new Set([
        ...nonEmptyIndices.slice(0, 2),
        ...nonEmptyIndices.slice(-2),
      ]);

      const seenOnThisPage = new Set();
      for (const idx of boundaryIndices) {
        const trimmed = lines[idx].trim();
        if (isProtectedLine(trimmed)) {
          continue;
        }
        const key = normalizeHeaderKey(trimmed);
        if (key.length >= 4 && !seenOnThisPage.has(key)) {
          seenOnThisPage.add(key);
          keyPageCounts.set(key, (keyPageCounts.get(key) || 0) + 1);
        }
      }
    }

    for (const [key, count] of keyPageCounts.entries()) {
      if (count >= 2) {
        boundaryKeys.add(key);
      }
    }
  }

  // Strip boundary-matched lines per page first, tracking remaining lines for Phase 2
  const afterBoundaryPages = pages.map((page) => {
    const lines = page.split('\n');
    const nonEmptyIndices = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim()) {
        nonEmptyIndices.push(i);
      }
    }
    const boundaryIndices = new Set([
      ...nonEmptyIndices.slice(0, 2),
      ...nonEmptyIndices.slice(-2),
    ]);

    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed && boundaryIndices.has(i) && !isProtectedLine(trimmed)) {
        const key = normalizeHeaderKey(trimmed);
        if (boundaryKeys.has(key)) {
          collector.record('runningHeaders', trimmed);
          continue;
        }
      }
      kept.push(line);
    }
    return kept.join('\n');
  });

  // Join pages back with paragraph break now that form-feed boundaries are processed
  const joined = afterBoundaryPages.join('\n\n');
  const allLines = joined.split('\n');

  // Phase 2: Document-wide frequency detection + standalone stamp removal
  const frequencyCounts = new Map();
  for (const line of allLines) {
    const trimmed = line.trim();
    if (!isFrequencyHeaderCandidate(trimmed)) {
      continue;
    }
    const key = normalizeHeaderKey(trimmed);
    if (key.length >= 6) {
      frequencyCounts.set(key, (frequencyCounts.get(key) || 0) + 1);
    }
  }

  const repeatedKeys = new Set();
  for (const [key, count] of frequencyCounts.entries()) {
    if (count >= 2) {
      repeatedKeys.add(key);
    }
  }

  const finalLines = [];
  for (const line of allLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      finalLines.push(line);
      continue;
    }

    if (isStandaloneStamp(trimmed)) {
      collector.record('runningHeaders', trimmed);
      continue;
    }

    if (isFrequencyHeaderCandidate(trimmed)) {
      const key = normalizeHeaderKey(trimmed);
      if (repeatedKeys.has(key)) {
        collector.record('runningHeaders', trimmed);
        continue;
      }
    }

    finalLines.push(line);
  }

  return finalLines.join('\n');
}
