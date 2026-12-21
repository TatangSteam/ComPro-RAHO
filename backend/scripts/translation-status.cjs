const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const report = {};
  try {
    const columns =
      await prisma.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_name = 'Article' AND table_schema = current_schema()`;
    const zhReady = ['titleZh', 'contentZh', 'excerptZh'].every((name) =>
      columns.some((c) => c.column_name === name),
    );
    const articles = await prisma.article.findMany({
      select: {
        id: true,
        title: true,
        content: true,
        excerpt: true,
        published: true,
        titleEn: true,
        contentEn: true,
        excerptEn: true,
        ...(zhReady ? { titleZh: true, contentZh: true, excerptZh: true } : {}),
      },
    });
    const text = (value) =>
      Boolean(
        value
          ?.replace(/<[^>]*>/g, '')
          .replace(/&nbsp;|&#160;/g, ' ')
          .trim(),
      );
    report.database = {
      available: true,
      chineseMigrationApplied: zhReady,
      articles: articles.length,
      published: articles.filter((a) => a.published).length,
    };
    for (const [target, suffix] of [
      ['en', 'En'],
      ['zh', 'Zh'],
    ]) {
      const complete = (a) =>
        text(a['title' + suffix]) &&
        text(a['content' + suffix]) &&
        (!text(a.excerpt) || text(a['excerpt' + suffix]));
      report.database[target] = {
        complete: articles.filter(complete).length,
        incomplete: articles.filter((a) => !complete(a)).length,
      };
    }
  } catch (error) {
    report.database = {
      available: false,
      code: error.code || error.errorCode || error.name || 'CONNECTION_FAILED',
    };
  } finally {
    await prisma.$disconnect();
  }
  try {
    if (!process.env.TRANSLATION_API_URL) throw Error('NOT_CONFIGURED');
    const url = new URL('languages', process.env.TRANSLATION_API_URL);
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error('SERVICE_HTTP_' + response.status);
    const languages = await response.json();
    const source = languages.find((item) => item.code === 'id');
    report.translationService = {
      available: true,
      sourceId: Boolean(source),
      englishTarget: source?.targets?.includes('en') || false,
      chineseTarget:
        source?.targets?.some((code) => code === 'zh' || code === 'zh-Hans') ||
        false,
    };
  } catch (error) {
    report.translationService = {
      available: false,
      code:
        error.message === 'NOT_CONFIGURED'
          ? error.message
          : 'SERVICE_UNAVAILABLE',
    };
  }
  console.log(JSON.stringify(report, null, 2));
  if (
    !report.database.available ||
    !report.translationService.available ||
    !report.translationService.chineseTarget
  )
    process.exitCode = 1;
}
main().catch(() => {
  console.error('Status belum dapat diperiksa.');
  process.exitCode = 1;
});
