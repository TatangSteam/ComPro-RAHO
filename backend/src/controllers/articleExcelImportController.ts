import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { readArticleExcel, excelSourceSnapshot } from '../utils/articleExcelImport';
import { hasText, isTranslationTarget, translationFields } from '../utils/articleTranslation';

const prisma = new PrismaClient();
export async function previewArticleExcelImport(req: Request, res: Response): Promise<void> {
  const target = req.body.target;
  if (!isTranslationTarget(target)) { res.status(400).json({error: 'Pilih bahasa impor Inggris atau Mandarin.'}); return; }
  if (!req.file) { res.status(400).json({error: 'Pilih file .xlsx terlebih dahulu.'}); return; }
  let source;
  try { source = await readArticleExcel(req.file.buffer, target); }
  catch (error) { res.status(400).json({error: error instanceof Error ? error.message : 'Workbook belum dapat dibaca.'}); return; }
  try {
    const articles = await prisma.article.findMany({where: {slug: {in: source.map(row => row.slug)}}});
    const bySlug = new Map(articles.map(article => [article.slug, article]));
    const keys = translationFields[target];
    const rows = source.map(row => {
      const article = bySlug.get(row.slug);
      const unchanged = article && article[keys.title] === row.values.title && article[keys.content] === row.values.content && (article[keys.excerpt] || '') === row.values.excerpt;
      let error = '';
      if (!article) error = 'Artikel dengan slug ini tidak ditemukan.';
      else if (!unchanged && row.sourceVersion && new Date(row.sourceVersion).getTime() !== article.updatedAt.getTime() && row.sourceSnapshot !== excelSourceSnapshot(article)) error = 'Artikel berubah sejak file dibuat. Cocokkan isi dengan artikel terbaru sebelum mengunggah ulang.';
      else if (hasText(article.excerpt || '') && !hasText(row.values.excerpt)) error = 'Ringkasan terjemahan wajib dilengkapi.';
      return {
        row: row.row, slug: row.slug, id: article?.id, title: article?.title || row.slug,
        sourceVersion: article?.updatedAt.toISOString(),
        values: row.values,
        status: error ? 'error' : unchanged ? 'unchanged' : 'ready', error,
        replacesTranslation: Boolean(article && [article[keys.title], article[keys.content], article[keys.excerpt]].some(value => hasText(value || ''))),
      };
    });
    res.json({target, rows});
  } catch { res.status(500).json({error: 'Artikel belum dapat dicocokkan. Coba lagi setelah database siap.'}); }
}
