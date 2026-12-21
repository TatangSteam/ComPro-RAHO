// Dry run by default. --write fills missing translations only after source matching.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const reference = JSON.parse(
  fs.readFileSync(
    path.resolve(
      __dirname,
      '../prisma/data/reviewed-article-translations.json',
    ),
    'utf8',
  ),
);
const hasText = (value) =>
  Boolean(
    value
      ?.replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim(),
  );
const hashSource = (article) =>
  crypto
    .createHash('sha256')
    .update(
      JSON.stringify([article.title, article.content, article.excerpt || '']),
    )
    .digest('hex');
const stableKeys = [
  'id',
  'title',
  'content',
  'excerpt',
  'slug',
  'imageUrl',
  'author',
  'category',
  'published',
  'createdAt',
];

async function main() {
  const write = process.argv.includes('--write');
  const report = {
    mode: write ? 'write' : 'dry-run',
    referenceArticles: reference.articles.length,
    matched: 0,
    updated: 0,
    alreadyFilled: 0,
    missing: [],
    sourceChanged: [],
    complete: {},
  };
  await prisma.$transaction(
    async (tx) => {
      for (const entry of reference.articles) {
        const article = await tx.article.findUnique({
          where: { slug: entry.slug },
        });
        if (!article) {
          report.missing.push(entry.slug);
          continue;
        }
        if (hashSource(article) !== entry.sourceHash) {
          report.sourceChanged.push(entry.slug);
          continue;
        }
        report.matched++;
        const data = {};
        for (const [target, suffix] of [
          ['en', 'En'],
          ['zh', 'Zh'],
        ]) {
          for (const field of ['title', 'content', 'excerpt']) {
            if (
              typeof entry[target]?.[field] !== 'string' ||
              !hasText(entry[target][field])
            )
              throw Error('REFERENCE_INCOMPLETE');
            if (!hasText(article[field + suffix]))
              data[field + suffix] = entry[target][field];
          }
        }
        if (!Object.keys(data).length) {
          report.alreadyFilled++;
          continue;
        }
        if (write) {
          const updated = await tx.article.updateMany({
            where: { id: article.id, updatedAt: article.updatedAt },
            data,
          });
          if (updated.count !== 1) throw Error('ARTICLE_CHANGED_DURING_SAVE');
          const saved = await tx.article.findUnique({
            where: { id: article.id },
          });
          if (
            stableKeys.some(
              (key) =>
                JSON.stringify(saved[key]) !== JSON.stringify(article[key]),
            )
          )
            throw Error('SOURCE_PRESERVATION_FAILED');
          for (const [key, value] of Object.entries(data))
            if (saved[key] !== value)
              throw Error('TRANSLATION_VERIFICATION_FAILED');
        }
        report.updated++;
      }
    },
    { timeout: 30000 },
  );
  const articles = await prisma.article.findMany();
  for (const [target, suffix] of [
    ['en', 'En'],
    ['zh', 'Zh'],
  ]) {
    report.complete[target] = articles.filter(
      (a) =>
        hasText(a['title' + suffix]) &&
        hasText(a['content' + suffix]) &&
        (!hasText(a.excerpt) || hasText(a['excerpt' + suffix])),
    ).length;
  }
  report.totalArticles = articles.length;
  console.log(JSON.stringify(report, null, 2));
  if (report.missing.length || report.sourceChanged.length)
    process.exitCode = 1;
}
main()
  .catch((error) => {
    console.error(
      'Terjemahan belum diterapkan:',
      error.code ||
        error.errorCode ||
        ([
          'REFERENCE_INCOMPLETE',
          'ARTICLE_CHANGED_DURING_SAVE',
          'SOURCE_PRESERVATION_FAILED',
          'TRANSLATION_VERIFICATION_FAILED',
        ].includes(error.message)
          ? error.message
          : 'DATABASE_ERROR'),
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
