import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { uploadToMinio, deleteFromMinio } from '../utils/fileUpload';

const prisma = new PrismaClient();

export const getAllArticles = async (
  req: Request,
  res: Response,
): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  const {category, published, limit} = req.query;
  if (
    (category !== undefined && (typeof category !== 'string' || !category.trim() || category.length > 100)) ||
    (published !== undefined && published !== 'true' && published !== 'false') ||
    (limit !== undefined && (typeof limit !== 'string' || !/^[1-9]\d?$/.test(limit) || Number(limit) > 50))
  ) {
    res.status(400).json({error: 'Filter artikel tidak valid.'});
    return;
  }
  try {
    const articles = await prisma.article.findMany({
      orderBy: { createdAt: 'desc' },
      ...((category !== undefined || published !== undefined) ? {where: {
        ...(typeof category === 'string' ? {category: category.trim()} : {}),
        ...(published !== undefined ? {published: published === 'true'} : {}),
      }} : {}),
      ...(typeof limit === 'string' ? {take: Number(limit)} : {}),
    });
    res.json(articles);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
};

export const getArticleById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const article = await prisma.article.findUnique({
      where: { id: req.params.id },
    });
    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }
    res.json(article);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
};

export const getArticleBySlug = async (
  req: Request,
  res: Response,
): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const article = await prisma.article.findUnique({
      where: { slug: req.params.slug },
    });
    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }
    res.json(article);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
};

export const createArticle = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      title,
      slug,
      content,
      excerpt,
      author,
      category,
      published,
      titleEn,
      contentEn,
      excerptEn,
      titleZh,
      contentZh,
      excerptZh,
    } = req.body;
    let imageUrl: string | null = null;

    if (req.file) {
      imageUrl = await uploadToMinio(req.file);
    }

    const article = await prisma.article.create({
      data: {
        title,
        titleEn,
        contentEn,
        excerptEn,
        titleZh,
        contentZh,
        excerptZh,
        slug,
        content,
        excerpt: excerpt || '',
        author: author || 'Admin',
        category: category || 'umum',
        imageUrl,
        published:
          typeof published === 'boolean' ? published : published === 'true',
      },
    });

    res.status(201).json(article);
  } catch (error) {
    console.error('Error creating article:', error);
    res.status(500).json({ error: (error as Error).message });
  }
};

export const updateArticle = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      title,
      slug,
      content,
      excerpt,
      author,
      category,
      published,
      titleEn,
      contentEn,
      excerptEn,
      titleZh,
      contentZh,
      excerptZh,
    } = req.body;
    const existingArticle = await prisma.article.findUnique({
      where: { id: req.params.id },
    });

    if (!existingArticle) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    if (
      req.body.sourceVersion !== undefined &&
      (typeof req.body.sourceVersion !== 'string' ||
        !Number.isFinite(Date.parse(req.body.sourceVersion)))
    ) {
      res
        .status(400)
        .json({ error: 'Versi artikel tidak valid. Muat ulang editor.' });
      return;
    }
    if (
      req.body.sourceVersion &&
      new Date(req.body.sourceVersion).getTime() !==
        existingArticle.updatedAt.getTime()
    ) {
      res.status(409).json({
        error:
          'Artikel sudah diubah di tempat lain. Isian editor belum disimpan; salin perubahan Anda sebelum memuat ulang artikel terbaru.',
      });
      return;
    }

    let imageUrl = existingArticle.imageUrl;

    if (req.file) {
      if (existingArticle.imageUrl) {
        await deleteFromMinio(existingArticle.imageUrl);
      }
      imageUrl = await uploadToMinio(req.file);
    }

    const article = await prisma.article.update({
      where: { id: req.params.id, updatedAt: existingArticle.updatedAt },
      data: {
        title,
        titleEn,
        contentEn,
        excerptEn,
        titleZh,
        contentZh,
        excerptZh,
        slug,
        content,
        excerpt: excerpt || '',
        author: author || existingArticle.author,
        category: category || existingArticle.category,
        imageUrl,
        published:
          typeof published === 'boolean' ? published : published === 'true',
      },
    });

    res.json(article);
  } catch (error) {
    console.error('Error updating article:', error);
    if ((error as { code?: string }).code === 'P2025') {
      res.status(409).json({
        error:
          'Artikel berubah selama penyimpanan. Isian Anda belum disimpan; periksa versi artikel terbaru.',
      });
      return;
    }
    res.status(500).json({ error: (error as Error).message });
  }
};

export const deleteArticle = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const article = await prisma.article.findUnique({
      where: { id: req.params.id },
    });

    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    if (article.imageUrl) {
      await deleteFromMinio(article.imageUrl);
    }

    await prisma.article.delete({
      where: { id: req.params.id },
    });

    res.json({ message: 'Article deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
};
