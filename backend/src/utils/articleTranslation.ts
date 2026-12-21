export const translationFields = {
  en: { title: 'titleEn', content: 'contentEn', excerpt: 'excerptEn' },
  zh: { title: 'titleZh', content: 'contentZh', excerpt: 'excerptZh' },
} as const;
export type TranslationTarget = keyof typeof translationFields;
export function isTranslationTarget(
  value: unknown,
): value is TranslationTarget {
  return value === 'en' || value === 'zh';
}
export function hasText(value: string) {
  return Boolean(
    value
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim(),
  );
}

export function sourceSnapshot(article: {
  title: string;
  content: string;
  excerpt?: string | null;
}) {
  return JSON.stringify([
    article.title,
    article.content,
    article.excerpt || '',
  ]);
}

export function targetSnapshot(
  article: Record<string, unknown>,
  target: TranslationTarget,
) {
  const fields = translationFields[target];
  return JSON.stringify([
    article[fields.title] || '',
    article[fields.content] || '',
    article[fields.excerpt] || '',
  ]);
}
