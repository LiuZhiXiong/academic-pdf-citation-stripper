/**
 * Removal of URLs, DOIs, and arXiv IDs while preserving visible labels of Markdown links.
 * Handles balanced parentheses inside URLs (e.g., Wikipedia links) and avoids eating
 * sentence-ending punctuation.
 */

const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ':', '!', '?']);

/**
 * Split a raw URL/DOI match into the actual identifier and trailing prose punctuation.
 * Preserves balanced parentheses/brackets inside the URL while returning unbalanced
 * closing parens/brackets back to the surrounding sentence.
 *
 * @param {string} raw
 * @returns {{ target: string, trailing: string }}
 */
function splitTrailingPunctuation(raw) {
  let end = raw.length;

  while (end > 0) {
    const ch = raw[end - 1];
    if (TRAILING_PUNCTUATION.has(ch)) {
      end--;
      continue;
    }
    if (ch === ')') {
      const slice = raw.slice(0, end);
      const opens = (slice.match(/\(/g) || []).length;
      const closes = (slice.match(/\)/g) || []).length;
      if (closes > opens) {
        end--;
        continue;
      }
    }
    if (ch === ']') {
      const slice = raw.slice(0, end);
      const opens = (slice.match(/\[/g) || []).length;
      const closes = (slice.match(/\]/g) || []).length;
      if (closes > opens) {
        end--;
        continue;
      }
    }
    break;
  }

  return {
    target: raw.slice(0, end),
    trailing: raw.slice(end),
  };
}

const MARKDOWN_LINK_PATTERN = /\[([^\]\n]+)\]\(((?:https?:\/\/|www\.|mailto:)[^)\s]+)\)/gi;
const BARE_URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const PREFIXED_DOI_PATTERN = /\bdoi\s*:\s*10\.\d{4,9}\/[^\s<>"'`]+/gi;
const BARE_DOI_PATTERN = /\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/g;
const ARXIV_ID_PATTERN =
  /\barXiv\s*:\s*(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)\b/gi;

/**
 * Check if a string is itself just a URL.
 * @param {string} str
 * @returns {boolean}
 */
function isUrlText(str) {
  return /^(?:https?:\/\/|www\.)\S+$/i.test(str.trim());
}

/**
 * Strip URLs, DOIs, and arXiv IDs while keeping Markdown link labels.
 * @param {string} text
 * @param {ReturnType<import('../report.js').createReportCollector>} collector
 * @returns {string}
 */
export function stripUrlsAndDois(text, collector) {
  let result = text;

  // 1. Markdown links: [visible text](https://example.com) -> visible text
  result = result.replace(MARKDOWN_LINK_PATTERN, (_match, label, url) => {
    collector.record('urlsAndDois', url);
    if (isUrlText(label)) {
      return '';
    }
    return label;
  });

  // 2. Prefixed DOIs: doi:10.1038/..., DOI: 10.1145/...
  result = result.replace(PREFIXED_DOI_PATTERN, (match) => {
    const { target, trailing } = splitTrailingPunctuation(match);
    collector.record('urlsAndDois', target);
    return trailing;
  });

  // 3. Raw http(s):// and www. URLs
  result = result.replace(BARE_URL_PATTERN, (match) => {
    const { target, trailing } = splitTrailingPunctuation(match);
    collector.record('urlsAndDois', target);
    return trailing;
  });

  // 4. Bare DOIs: 10.1038/s41586-021-03819-2
  result = result.replace(BARE_DOI_PATTERN, (match) => {
    const { target, trailing } = splitTrailingPunctuation(match);
    collector.record('urlsAndDois', target);
    return trailing;
  });

  // 5. arXiv IDs: arXiv:2406.03807v1
  result = result.replace(ARXIV_ID_PATTERN, (match) => {
    collector.record('urlsAndDois', match);
    return '';
  });

  // Remove empty or punctuation-only parentheses left by stripping parenthesized URLs/DOIs/arXiv IDs
  result = result.replace(
    /(?<![A-Za-z0-9_])\(\s*(?:(?:see|at|available\s+at)\s*)?[,;:\s]*\)/gi,
    '',
  );

  return result;
}
