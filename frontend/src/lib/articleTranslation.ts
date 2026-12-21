import { Article } from '@/types';
import type { TranslationTarget } from './languages';

export const translationFieldNames = {
  en: { title: 'titleEn', content: 'contentEn', excerpt: 'excerptEn' },
  zh: { title: 'titleZh', content: 'contentZh', excerpt: 'excerptZh' },
} as const;
export type TranslationFields = Partial<
  Record<
    | 'titleEn'
    | 'contentEn'
    | 'excerptEn'
    | 'titleZh'
    | 'contentZh'
    | 'excerptZh',
    string
  >
>;
export function articleTranslation(
  article: Partial<Article>,
  target: TranslationTarget,
) {
  const fields = translationFieldNames[target];
  return {
    title: article[fields.title] ?? '',
    content: article[fields.content] ?? '',
    excerpt: article[fields.excerpt] ?? '',
  };
}
export function translationFields(
  values: { title: string; content: string; excerpt: string },
  target: TranslationTarget,
): TranslationFields {
  const fields = translationFieldNames[target];
  return {
    [fields.title]: values.title,
    [fields.content]: values.content,
    [fields.excerpt]: values.excerpt,
  };
}
export function hasText(value?: string | null) {
  return Boolean(
    value
      ?.replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim(),
  );
}
export function translationComplete(
  article: Article,
  target: TranslationTarget = 'en',
) {
  const values = articleTranslation(article, target);
  return (
    hasText(values.title) &&
    hasText(values.content) &&
    (!hasText(article.excerpt) || hasText(values.excerpt))
  );
}
