const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src/lib');
function load(name) {
  const file = path.join(root, name + '.ts');
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = (name) =>
    name.startsWith('.') ? load(name.slice(2)) : original(name);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    file,
  );
  return mod.exports;
}
const {
  readTranslationDraft,
  writeTranslationDraft,
  pendingTranslations,
  runTranslationQueue,
  readStoredTranslationDraft,
} = load('translationDrafts');
const articles = [1, 2, 3].map((id) => ({
  id: String(id),
  title: `Artikel ${id}`,
  content: '<p>Isi</p>',
  excerpt: 'Ringkasan',
  titleEn: null,
  contentEn: null,
  excerptEn: null,
  updatedAt: '2026-12-02T00:00:00Z',
}));
const fields = {
  titleEn: 'Title',
  contentEn: '<p>Content</p>',
  excerptEn: 'Summary',
};
async function main() {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) || null,
    setItem: (key, value) => data.set(key, value),
  };
  const draft = writeTranslationDraft(articles[0], fields, storage);
  assert.deepEqual(readTranslationDraft(articles[0], storage), draft);
  const zhFields = {
    titleZh: '中文标题',
    contentZh: '<p>中文内容</p>',
    excerptZh: '中文摘要',
  };
  const zhDraft = writeTranslationDraft(articles[0], zhFields, storage, 'zh');
  assert.deepEqual(readTranslationDraft(articles[0], storage, 'zh'), zhDraft);
  assert.deepEqual(readTranslationDraft(articles[0], storage), draft);
  const savedEnglish = {
    ...articles[0],
    ...fields,
    updatedAt: '2026-12-02T01:00:00Z',
  };
  assert.equal(
    readTranslationDraft(savedEnglish, storage, 'zh').sourceVersion,
    savedEnglish.updatedAt,
  );
  assert.equal(
    readTranslationDraft(
      { ...savedEnglish, content: '<p>Sumber baru</p>' },
      storage,
      'zh',
    ),
    null,
  );
  assert.equal(
    readTranslationDraft(
      { ...savedEnglish, titleZh: 'Manual baru' },
      storage,
      'zh',
    ),
    null,
  );
  assert.deepEqual(
    readStoredTranslationDraft(articles[0].id, 'zh', storage),
    zhDraft,
  );
  const partialZh = writeTranslationDraft(
    { ...articles[1], titleZh: 'Judul manual', titleEn: 'Existing English' },
    zhFields,
    storage,
    'zh',
  );
  assert.equal(partialZh.titleZh, 'Judul manual');
  assert.equal(partialZh.titleEn, undefined);
  const legacy = { ...draft };
  delete legacy.target;
  delete legacy.sourceSnapshot;
  delete legacy.targetSnapshot;
  data.set(
    'raho-translation-draft:3',
    JSON.stringify({ ...legacy, articleId: '3' }),
  );
  assert.equal(readTranslationDraft(articles[2], storage).target, 'en');
  console.log(
    'PASS separate EN/ZH drafts, legacy EN compatibility, safe cross-language rebase and changed source/target rejection',
  );
  assert.equal(
    readTranslationDraft({ ...articles[0], updatedAt: 'new-version' }, storage),
    null,
  );
  const partial = {
    ...articles[1],
    titleEn: 'Manually edited title',
    excerptEn: 'Manual summary',
  };
  const merged = writeTranslationDraft(partial, fields, storage);
  assert.equal(merged.titleEn, 'Manually edited title');
  assert.equal(merged.excerptEn, 'Manual summary');
  assert.equal(merged.contentEn, fields.contentEn);
  assert.equal(pendingTranslations(articles, { 1: draft }).length, 2);
  assert.equal(
    pendingTranslations([{ ...articles[2], ...fields }], {}).length,
    0,
  );
  assert.throws(
    () =>
      writeTranslationDraft(articles[0], fields, {
        setItem() {
          throw Error('quota');
        },
      }),
    /penuh/,
  );
  assert.throws(
    () =>
      writeTranslationDraft(
        articles[0],
        { ...fields, contentEn: '<p><br></p>' },
        storage,
      ),
    /tidak lengkap/,
  );
  assert.equal(
    readTranslationDraft(articles[0], {
      getItem() {
        throw Error('disabled');
      },
    }),
    null,
  );
  console.log(
    'PASS draft persistence, version checks, partial English preservation, eligibility, validation and quota errors',
  );
  let inFlight = 0,
    maxFlight = 0;
  const order = [],
    updates = [];
  const result = await runTranslationQueue(
    articles,
    async (article) => {
      maxFlight = Math.max(maxFlight, ++inFlight);
      order.push(article.id);
      await Promise.resolve();
      inFlight--;
      if (article.id === '2') throw Error('temporary');
    },
    (p) => updates.push(p),
    () => false,
    () => false,
  );
  assert.equal(maxFlight, 1);
  assert.deepEqual(order, ['1', '2', '3']);
  assert.equal(result.succeeded, 2);
  assert.equal(result.failed, 1);
  assert.equal(result.completed, 3);
  assert.equal(updates.at(-1).completed, 3);
  console.log(
    'PASS sequential batch, progress, per-article failure and continuation',
  );
  let calls = 0;
  const stopped = await runTranslationQueue(
    articles,
    async () => {
      calls++;
      throw Error('configuration');
    },
    () => {},
    () => false,
    () => true,
  );
  assert.equal(calls, 1);
  assert.equal(stopped.failed, 1);
  assert.equal(stopped.completed, 1);
  let cancelled = false;
  const cancelledResult = await runTranslationQueue(
    articles,
    async () => {
      cancelled = true;
      throw Error('abort');
    },
    () => {},
    () => cancelled,
    () => {
      throw Error('must not report cancellation as failure');
    },
  );
  assert.equal(cancelledResult.completed, 0);
  assert.equal(cancelledResult.failed, 0);
  console.log(
    'PASS service failure stops batch; cancellation does not create a failed draft',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
