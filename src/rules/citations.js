/**
 * Numeric (IEEE/Vancouver/Springer) and Author-Year (APA/Harvard/ACL/NeurIPS)
 * citation detection and removal with strict false-positive protection.
 */

// Numeric citations: [12], [12, 14-16], [1–3, 7, 10–12], [1; 4; 9], [1,2,3]
// Negative lookahead (?!\() protects Markdown links like [12](https://...).
const NUMERIC_CITATION_PATTERN =
  /\[\s*[1-9]\d{0,3}(?:\s*[-–—]\s*[1-9]\d{0,3})?(?:\s*[,;]\s*[1-9]\d{0,3}(?:\s*[-–—]\s*[1-9]\d{0,3})?)*\s*\](?!\()/g;

// Non-nested parenthetical spans for author-year inspection
const PARENTHETICAL_PATTERN = /\(([^()]{4,400})\)/g;

// Optional leading citation signal phrases inside parentheses
const CITATION_SIGNAL_PREFIX =
  /^(?:(?:for\s+(?:a\s+)?(?:review|overview|details|discussion|surveys?),?\s*)?(?:see\s+also\b|see\b|e\.g\.|i\.e\.|cf\.|compare\b|also\b|inter\s+alia\b|reviewed\s+in\b|adapted\s+from\b|cited\s+in\b|following\b)[,\s:]*)+/i;

// Year block + optional page/section/figure locator at the end of a citation clause
const YEAR_AND_LOCATOR_SUFFIX =
  /(?:,\s*|\s+)((?:1[89]\d{2}|20\d{2})[a-z]?(?:\s*,\s*(?:(?:1[89]\d{2}|20\d{2})[a-z]?|[a-z](?=\b)))*)(?:\s*,\s*(?:pp?\.\s*\d+(?:\s*[-–—]\s*\d+)?|(?:ch|chap|chapter|sec|section|fig|figure|table|eq|appendix|vol)\.?\s*[A-Za-z0-9.-]+))*\s*$/i;

// Words that indicate prose/references rather than an author or organization name
const NON_AUTHOR_LEAD_WORDS = new Set([
  'figure',
  'fig',
  'fig.',
  'table',
  'section',
  'sec',
  'sec.',
  'chapter',
  'ch',
  'ch.',
  'equation',
  'eq',
  'eq.',
  'appendix',
  'algorithm',
  'theorem',
  'lemma',
  'proposition',
  'corollary',
  'definition',
  'page',
  'version',
  'model',
  'dataset',
  'in',
  'since',
  'from',
  'between',
  'during',
  'before',
  'after',
  'around',
  'circa',
  'about',
  'over',
  'under',
  'until',
  'by',
  'copyright',
  'published',
  'updated',
  'accessed',
  'retrieved',
  'born',
  'died',
  'established',
  'founded',
  'released',
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'jan',
  'feb',
  'mar',
  'apr',
  'jun',
  'jul',
  'aug',
  'sep',
  'sept',
  'oct',
  'nov',
  'dec',
  'spring',
  'summer',
  'fall',
  'autumn',
  'winter',
  'q1',
  'q2',
  'q3',
  'q4',
]);

// Valid lowercase connectors / nobiliary particles inside author names & org titles
const ALLOWED_LOWERCASE_PARTICLES = new Set([
  'and',
  'et',
  'al',
  'al.',
  'de',
  'del',
  'della',
  'da',
  'di',
  'du',
  'la',
  'le',
  'van',
  'von',
  'der',
  'den',
  'ter',
  'ten',
  'of',
  'for',
  'the',
  'bin',
  'ibn',
  'ibn.',
  'el',
  'des',
  'dos',
]);

// A capitalized surname, initial, hyphenated name, apostrophe name, or organization acronym
const AUTHOR_NAME_TOKEN = /^[\p{Lu}][\p{L}\p{M}'’.-]*$/u;

/**
 * Validate whether the author portion of a citation clause looks like real author(s)
 * or an organization (e.g., "Smith et al.", "Smith & Jones", "OpenAI", "van der Berg & O'Connor").
 * @param {string} authorPart
 * @returns {boolean}
 */
function isValidAuthorPart(authorPart) {
  const cleaned = authorPart.trim().replace(/,\s*$/, '');
  if (!cleaned || cleaned.length > 140) {
    return false;
  }

  // Author lists should not contain digits, URLs, or math/code symbols
  if (/[0-9=<>@#$%^*+\\/[\]{}]/.test(cleaned)) {
    return false;
  }

  // Split into tokens while keeping & separate
  const tokens = cleaned
    .replace(/&/g, ' & ')
    .split(/[\s,]+/)
    .filter(Boolean);

  if (tokens.length === 0 || tokens.length > 14) {
    return false;
  }

  // Reject if first token is a known non-author lead word (e.g. "Figure", "Since", "January")
  const firstLower = tokens[0].toLowerCase().replace(/\.$/, '');
  if (NON_AUTHOR_LEAD_WORDS.has(tokens[0].toLowerCase()) || NON_AUTHOR_LEAD_WORDS.has(firstLower)) {
    return false;
  }

  let capitalizedCount = 0;

  for (const token of tokens) {
    if (token === '&') {
      continue;
    }
    const lower = token.toLowerCase();
    if (ALLOWED_LOWERCASE_PARTICLES.has(lower)) {
      continue;
    }
    if (AUTHOR_NAME_TOKEN.test(token)) {
      capitalizedCount++;
      continue;
    }
    // Any other lowercase prose word (e.g. "improved", "results", "about") rejects the clause
    return false;
  }

  return capitalizedCount >= 1;
}

/**
 * Validate a single semicolon-separated clause inside a parenthetical citation.
 * @param {string} rawClause
 * @returns {boolean}
 */
function isAuthorYearClause(rawClause) {
  let clause = rawClause.replace(/\s+/g, ' ').trim();
  if (!clause) {
    return false;
  }

  // Strip optional leading signal ("e.g.,", "see", "cf.", "for a review, see")
  clause = clause.replace(CITATION_SIGNAL_PREFIX, '').trim();
  if (!clause) {
    return false;
  }

  const suffixMatch = YEAR_AND_LOCATOR_SUFFIX.exec(clause);
  if (!suffixMatch) {
    return false;
  }

  const authorPart = clause.slice(0, suffixMatch.index).trim();
  return isValidAuthorPart(authorPart);
}

/**
 * Determine if the inner text of (...) is an author-year parenthetical citation.
 * @param {string} inner
 * @returns {boolean}
 */
export function isAuthorYearCitation(inner) {
  const trimmed = inner.trim();
  if (!trimmed) {
    return false;
  }

  const clauses = trimmed.split(';').map((part) => part.trim()).filter(Boolean);
  if (clauses.length === 0) {
    return false;
  }

  return clauses.every((clause) => isAuthorYearClause(clause));
}

/**
 * Strip IEEE/Vancouver/Springer numeric citations.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripNumericCitations(text, collector) {
  return text.replace(NUMERIC_CITATION_PATTERN, (match) => {
    collector.record('numericCitations', match);
    return '';
  });
}

/**
 * Strip APA/Harvard/ACL/NeurIPS parenthetical author-year citations.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripAuthorYearCitations(text, collector) {
  return text.replace(PARENTHETICAL_PATTERN, (fullMatch, inner) => {
    if (!isAuthorYearCitation(inner)) {
      return fullMatch;
    }
    collector.record('authorYearCitations', fullMatch);
    return '';
  });
}
