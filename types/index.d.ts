export interface StripOptions {
  /** Strip repeated running headers, footers, arXiv sidebar stamps, and copyright notices. Default: true */
  stripHeaders?: boolean;
  /** Strip standalone page numbers and Roman numerals. Default: true */
  stripPageNumbers?: boolean;
  /** Strip IEEE/Vancouver/Springer numeric citations like [12] or [1–3, 7]. Default: true */
  stripNumericCitations?: boolean;
  /** Strip APA/Harvard/ACL/NeurIPS author-year citations like (Smith et al., 2024). Default: true */
  stripAuthorYearCitations?: boolean;
  /** Convenience shorthand to toggle both numeric and author-year citation stripping. */
  stripCitations?: boolean;
  /** Strip raw URLs, DOIs, and arXiv IDs while preserving visible Markdown link labels. Default: true */
  stripUrlsAndDois?: boolean;
  /** Strip trailing References / Bibliography section. Default: true */
  stripReferences?: boolean;
  /** Join PDF line-break hyphens (e.g. trans-\\nformer -> transformer). Default: true */
  dehyphenate?: boolean;
  /** Normalize orphaned punctuation spaces and excess blank lines. Default: true */
  polishWhitespace?: boolean;
  /** Maximum number of sample snippets stored per report category. Default: 10 */
  maxSamplesPerCategory?: number;
}

export interface EffectiveStripOptions {
  stripHeaders: boolean;
  stripPageNumbers: boolean;
  stripNumericCitations: boolean;
  stripAuthorYearCitations: boolean;
  stripUrlsAndDois: boolean;
  stripReferences: boolean;
  dehyphenate: boolean;
  polishWhitespace: boolean;
}

export interface SkipReportCounts {
  runningHeaders: number;
  pageNumbers: number;
  numericCitations: number;
  authorYearCitations: number;
  urlsAndDois: number;
  referencesLines: number;
  hyphenationsFixed: number;
  totalItemsSkipped: number;
}

export interface SkipReportSamples {
  runningHeaders: string[];
  pageNumbers: string[];
  numericCitations: string[];
  authorYearCitations: string[];
  urlsAndDois: string[];
  referencesLines: string[];
  hyphenationsFixed: string[];
}

export interface SkipReportStats {
  originalChars: number;
  cleanChars: number;
  charsRemoved: number;
  reductionPercent: number;
  estimatedSecondsSaved: number;
}

export interface SkipReport {
  counts: SkipReportCounts;
  samples: SkipReportSamples;
  stats: SkipReportStats;
  options: EffectiveStripOptions;
}

export interface StripResult {
  text: string;
  report: SkipReport;
}

export declare const DEFAULT_OPTIONS: Readonly<EffectiveStripOptions>;

export declare function stripAcademicText(input: string, options?: StripOptions): StripResult;
