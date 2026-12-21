import type { Article } from '@/types';
export * from './translationDraftStorage';

export type QueueProgress = {
  completed: number;
  total: number;
  succeeded: number;
  failed: number;
  currentTitle: string;
};
export async function runTranslationQueue(
  articles: Article[],
  generate: (article: Article) => Promise<void>,
  onProgress: (progress: QueueProgress) => void,
  cancelled: () => boolean,
  onError: (article: Article, error: unknown) => boolean,
) {
  const progress: QueueProgress = {
    completed: 0,
    total: articles.length,
    succeeded: 0,
    failed: 0,
    currentTitle: '',
  };
  for (const article of articles) {
    if (cancelled()) break;
    progress.currentTitle = article.title;
    onProgress({ ...progress });
    let stop = false;
    try {
      await generate(article);
      progress.succeeded++;
    } catch (error) {
      if (cancelled()) break;
      progress.failed++;
      stop = onError(article, error);
    }
    progress.completed++;
    onProgress({ ...progress });
    if (stop) break;
  }
  return progress;
}
