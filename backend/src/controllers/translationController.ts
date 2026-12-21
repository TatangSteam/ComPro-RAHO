import { Request, Response } from 'express';
import {
  translationFields,
  isTranslationTarget,
  hasText,
} from '../utils/articleTranslation';

export async function generateArticleTranslation(
  req: Request,
  res: Response,
): Promise<void> {
  const target = req.body.target ?? 'en';
  if (!isTranslationTarget(target)) {
    res.status(400).json({ error: 'Bahasa target harus en atau zh.' });
    return;
  }
  const endpoint = process.env.TRANSLATION_API_URL;
  if (!endpoint) {
    res.status(503).json({
      error:
        'Layanan terjemahan belum dikonfigurasi. Atur TRANSLATION_API_URL pada backend.',
    });
    return;
  }
  const { title, content, excerpt } = req.body;
  if (
    typeof title !== 'string' ||
    typeof content !== 'string' ||
    (excerpt !== undefined && typeof excerpt !== 'string') ||
    !hasText(title) ||
    !hasText(content) ||
    title.length + content.length + (excerpt?.length || 0) > 100000
  ) {
    res.status(400).json({
      error: 'Judul dan konten wajib diisi; maksimal 100.000 karakter.',
    });
    return;
  }
  try {
    const translate = async (q: string, format: 'html' | 'text') => {
      if (!q.trim()) return '';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q,
          source: 'id',
          target,
          format,
          ...(process.env.TRANSLATION_API_KEY
            ? { api_key: process.env.TRANSLATION_API_KEY }
            : {}),
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw new Error('Translation service failed');
      const result = (await response.json()) as { translatedText?: unknown };
      if (
        typeof result.translatedText !== 'string' ||
        !hasText(result.translatedText)
      )
        throw new Error('Invalid translation');
      return result.translatedText;
    };
    const [titleEn, contentEn, excerptEn] = await Promise.all([
      translate(title, 'text'),
      translate(content, 'html'),
      translate(excerpt || '', 'text'),
    ]);
    // Return an editable draft only. The existing Save action persists it.
    const fields = translationFields[target];
    res.json({
      [fields.title]: titleEn,
      [fields.content]: contentEn,
      [fields.excerpt]: excerptEn,
    });
  } catch {
    res.status(502).json({
      error: `Terjemahan ${target.toUpperCase()} gagal dibuat. Pastikan model id, en, dan zh pada layanan terjemahan sudah siap, lalu coba lagi. Isian Anda tetap tersimpan di editor.`,
    });
  }
}
