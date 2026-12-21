import type { Article } from '@/types';
import type { TranslationTarget } from './languages';
import {
  articleTranslation,
  hasText,
  translationComplete,
  translationFieldNames,
  translationFields,
  type TranslationFields,
} from './articleTranslation';

export type { TranslationFields } from './articleTranslation';
export type TranslationDraft = TranslationFields & {
  articleId: string;
  target: TranslationTarget;
  sourceVersion: string;
  sourceSnapshot?: string;
  targetSnapshot?: string;
  createdAt: string;
};
const draftKey = (id: string, target: TranslationTarget) =>
  `raho-translation-draft:${id}${target === 'en' ? '' : ':zh'}`;
export const sourceSnapshot = (article: Article) =>
  JSON.stringify([article.title, article.content, article.excerpt || '']);
export const targetSnapshot = (article: Article, target: TranslationTarget) => {
  const values = articleTranslation(article, target);
  return JSON.stringify([values.title, values.content, values.excerpt]);
};

export function readStoredTranslationDraft(
  id: string,
  target: TranslationTarget = 'en',
  storage?: Pick<Storage, 'getItem'>,
): TranslationDraft | null {
  try {
    const raw = (storage ?? sessionStorage).getItem(draftKey(id, target));
    if (!raw) return null;
    const draft = JSON.parse(raw);
    const fields = translationFieldNames[target];
    if (
      draft.articleId !== id ||
      (draft.target ?? 'en') !== target ||
      typeof draft.sourceVersion !== 'string' ||
      !Object.values(fields).every((key) => typeof draft[key] === 'string') ||
      !hasText(draft[fields.title]) ||
      !hasText(draft[fields.content])
    )
      return null;
    return { ...draft, target };
  } catch {
    return null;
  }
}

export function readTranslationDraft(
  article: Article,
  storage?: Pick<Storage, 'getItem'>,
  target: TranslationTarget = 'en',
): TranslationDraft | null {
  const draft = readStoredTranslationDraft(article.id, target, storage);
  if (!draft) return null;
  if (!Number.isFinite(Date.parse(article.updatedAt))) return null;
  if (draft.sourceVersion === article.updatedAt) return draft;
  // Saving the other language is safe to rebase only if source AND target match.
  if (
    draft.sourceSnapshot === sourceSnapshot(article) &&
    draft.targetSnapshot === targetSnapshot(article, target)
  )
    return { ...draft, sourceVersion: article.updatedAt };
  return null;
}

export function writeTranslationDraft(
  article: Article,
  fields: TranslationFields,
  storage?: Pick<Storage, 'setItem'>,
  target: TranslationTarget = 'en',
): TranslationDraft {
  const keys = translationFieldNames[target];
  if (
    !fields ||
    !Object.values(keys).every((key) => typeof fields[key] === 'string') ||
    !hasText(fields[keys.title]) ||
    !hasText(fields[keys.content])
  )
    throw new Error('Hasil terjemahan tidak lengkap. Silakan coba lagi.');
  const existing = articleTranslation(article, target);
  const generated = articleTranslation(fields, target);
  const draft: TranslationDraft = {
    articleId: article.id,
    target,
    sourceVersion: article.updatedAt,
    sourceSnapshot: sourceSnapshot(article),
    targetSnapshot: targetSnapshot(article, target),
    createdAt: new Date().toISOString(),
    ...translationFields(
      {
        title: hasText(existing.title) ? existing.title : generated.title,
        content: hasText(existing.content)
          ? existing.content
          : generated.content,
        excerpt: hasText(existing.excerpt)
          ? existing.excerpt
          : generated.excerpt,
      },
      target,
    ),
  };
  try {
    (storage ?? sessionStorage).setItem(
      draftKey(article.id, target),
      JSON.stringify(draft),
    );
  } catch {
    throw new Error(
      'Penyimpanan draf browser penuh atau tidak tersedia. Periksa dan simpan draf yang sudah dibuat sebelum melanjutkan.',
    );
  }
  return draft;
}

export function removeTranslationDraft(
  id: string,
  target: TranslationTarget = 'en',
) {
  try {
    sessionStorage.removeItem(draftKey(id, target));
  } catch {
    /* Save still succeeds. */
  }
}

export function pendingTranslations(
  articles: Article[],
  drafts: Record<string, TranslationDraft>,
  target: TranslationTarget = 'en',
) {
  return articles.filter(
    (article) =>
      !translationComplete(article, target) &&
      !(
        drafts[article.id]?.target === target &&
        drafts[article.id]?.sourceVersion === article.updatedAt
      ),
  );
}
