import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import {
  translationFields,
  isTranslationTarget,
  sourceSnapshot,
  targetSnapshot,
} from '../utils/articleTranslation';
const prisma = new PrismaClient();
const hasText = (value: string) =>
  Boolean(
    value
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim(),
  );

// Save only the selected language, without changing the source or publication status.
export async function saveArticleTranslation(
  req: Request,
  res: Response,
): Promise<void> {
  const target = req.body.target ?? 'en';
  if (!isTranslationTarget(target)) {
    res.status(400).json({ error: 'Bahasa target harus en atau zh.' });
    return;
  }
  const fields = translationFields[target];
  const titleEn = req.body[fields.title];
  const contentEn = req.body[fields.content];
  const excerptEn = req.body[fields.excerpt];
  const { sourceVersion } = req.body;
  if (
    typeof titleEn !== 'string' ||
    typeof contentEn !== 'string' ||
    typeof excerptEn !== 'string' ||
    !hasText(titleEn) ||
    !hasText(contentEn) ||
    titleEn.length + contentEn.length + excerptEn.length > 100000 ||
    typeof sourceVersion !== 'string' ||
    !Number.isFinite(Date.parse(sourceVersion))
  ) {
    res.status(400).json({
      error: 'Draf terjemahan tidak lengkap atau versi artikel tidak valid.',
    });
    return;
  }
  try {
    const existing = await prisma.article.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }
    // A save in the other language may advance updatedAt. Rebase only when
    // BOTH the Indonesian source and this target are unchanged since generation.
    const canRebase =
      req.body.sourceSnapshot === sourceSnapshot(existing) &&
      req.body.targetSnapshot === targetSnapshot(existing, target);
    const version = canRebase ? existing.updatedAt : new Date(sourceVersion);
    const updated = await prisma.article.updateMany({
      where: { id: req.params.id, updatedAt: version },
      data: {
        [fields.title]: titleEn.trim(),
        [fields.content]: contentEn,
        [fields.excerpt]: excerptEn.trim(),
      },
    });
    if (updated.count !== 1) {
      res.status(409).json({
        error:
          'Artikel sudah berubah sejak draf dibuat. Muat ulang daftar dan buat atau periksa terjemahan terbaru.',
      });
      return;
    }
    const article = await prisma.article.findUnique({
      where: { id: req.params.id },
    });
    res.json(article);
  } catch {
    res.status(500).json({
      error:
        'Terjemahan belum dapat disimpan. Draf tetap tersedia; silakan coba lagi.',
    });
  }
}
