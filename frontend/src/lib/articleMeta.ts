import { stripHtml } from '@/lib/sanitizeHtml';

export const ARTICLE_CATEGORIES = [
  {
    value: 'semua',
    label: 'Semua',
    description: 'Seluruh artikel kesehatan',
  },
  {
    value: 'penyakit',
    label: 'Kesehatan',
    description: 'Insight kesehatan dan pencegahan',
  },
  {
    value: 'tindakan-medis',
    label: 'Teknologi',
    description: 'Inovasi dan teknologi kesehatan',
  },
  {
    value: 'kisah-pasien',
    label: 'Kisah Inspiratif',
    description: 'Cerita pemulihan dan pengalaman inspiratif',
  },
] as const;

export type CategoryFilterType = (typeof ARTICLE_CATEGORIES)[number]['value'];

const ARTICLE_CATEGORY_LABELS: Record<string, string> = {
  semua: 'Semua',
  penyakit: 'Kesehatan',
  'tindakan-medis': 'Teknologi',
  'kisah-pasien': 'Kisah Inspiratif',
  umum: 'Umum',
};

export function parseCategoryFilter(value: string | null): CategoryFilterType {
  const category = ARTICLE_CATEGORIES.find((item) => item.value === value);
  return category?.value ?? 'semua';
}

export function getCategoryLabel(category: string): string {
  return ARTICLE_CATEGORY_LABELS[category] ?? 'Artikel';
}

export function getCategoryDescription(category: CategoryFilterType): string {
  return (
    ARTICLE_CATEGORIES.find((item) => item.value === category)?.description ??
    'Artikel kesehatan'
  );
}

export function formatArticleDate(
  dateString: string,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  },
  locale: string = 'id-ID',
) {
  return new Intl.DateTimeFormat(locale, options).format(new Date(dateString));
}

export function getReadingTime(
  content?: string | null,
  language: string = 'id',
) {
  const text = stripHtml(content ?? '');
  // Estimate CJK reading by characters, with a separate word count for Latin text.
  if (language.startsWith('zh')) {
    const characters = text.match(/[\p{Script=Han}]/gu)?.length ?? 0;
    const otherWords = text
      .replace(/[\p{Script=Han}]/gu, ' ')
      .split(/\s+/)
      .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    return Math.max(1, Math.ceil(characters / 400 + otherWords / 220));
  }
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export function getArticleSummary(article: {
  excerpt?: string | null;
  content: string;
}) {
  const summary = article.excerpt?.trim() || stripHtml(article.content);
  return summary.length > 170 ? `${summary.slice(0, 167).trim()}...` : summary;
}
