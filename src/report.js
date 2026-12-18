/**
 * Skip Report collector and statistics calculator.
 * Tracks every stripped category with bounded sample snippets and TTS time savings.
 */

const DEFAULT_MAX_SAMPLES = 10;
const TTS_CHARS_PER_SECOND = 15; // ~150 wpm speaking rate

const CATEGORIES = [
  'runningHeaders',
  'pageNumbers',
  'numericCitations',
  'authorYearCitations',
  'urlsAndDois',
  'referencesLines',
  'hyphenationsFixed',
];

const SKIPPED_COUNT_CATEGORIES = [
  'runningHeaders',
  'pageNumbers',
  'numericCitations',
  'authorYearCitations',
  'urlsAndDois',
  'referencesLines',
];

/**
 * Normalize and truncate a sample snippet for clean JSON reporting.
 * @param {string} raw
 * @param {number} [maxLen=120]
 * @returns {string}
 */
function formatSample(raw, maxLen = 120) {
  const compact = String(raw).replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLen) {
    return compact;
  }
  return `${compact.slice(0, maxLen - 1)}…`;
}

/**
 * Create a mutable collector used across cleaning passes.
 * @param {number} [maxSamples=10]
 */
export function createReportCollector(maxSamples = DEFAULT_MAX_SAMPLES) {
  const counts = {};
  const samples = {};

  for (const key of CATEGORIES) {
    counts[key] = 0;
    samples[key] = [];
  }

  return {
    counts,
    samples,
    /**
     * Record a stripped or fixed item.
     * @param {string} category
     * @param {string} [snippet]
     * @param {number} [amount=1]
     */
    record(category, snippet, amount = 1) {
      if (!(category in counts)) {
        throw new Error(`Unknown report category: ${category}`);
      }
      counts[category] += amount;
      if (snippet !== undefined && snippet !== null && samples[category].length < maxSamples) {
        const formatted = formatSample(snippet);
        if (formatted) {
          samples[category].push(formatted);
        }
      }
    },
  };
}

/**
 * Finalize the Skip Report JSON object.
 * @param {object} params
 * @param {string} params.originalText
 * @param {string} params.cleanText
 * @param {ReturnType<typeof createReportCollector>} params.collector
 * @param {Record<string, boolean>} params.options
 */
export function buildSkipReport({ originalText, cleanText, collector, options }) {
  const totalItemsSkipped = SKIPPED_COUNT_CATEGORIES.reduce(
    (sum, key) => sum + collector.counts[key],
    0,
  );

  const originalChars = originalText.length;
  const cleanChars = cleanText.length;
  const charsRemoved = Math.max(0, originalChars - cleanChars);
  const reductionPercent =
    originalChars === 0 ? 0 : Number(((charsRemoved / originalChars) * 100).toFixed(1));
  const estimatedSecondsSaved = Number((charsRemoved / TTS_CHARS_PER_SECOND).toFixed(1));

  return {
    counts: {
      ...collector.counts,
      totalItemsSkipped,
    },
    samples: {
      ...collector.samples,
    },
    stats: {
      originalChars,
      cleanChars,
      charsRemoved,
      reductionPercent,
      estimatedSecondsSaved,
    },
    options: { ...options },
  };
}
