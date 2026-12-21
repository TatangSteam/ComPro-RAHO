const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const file = path.resolve(
  __dirname,
  '../src/controllers/articleTranslationController.ts',
);
let stored,
  failDatabase = false;
let expectedSuffix = 'En';
const articleApi = {
  async findUnique() {
    if (failDatabase) throw Error('database');
    return stored ? { ...stored, updatedAt: new Date(stored.updatedAt) } : null;
  },
  async updateMany({ where, data }) {
    if (
      !stored ||
      where.id !== stored.id ||
      where.updatedAt.toISOString() !== stored.updatedAt
    )
      return { count: 0 };
    assert.deepEqual(Object.keys(data).sort(), [
      'content' + expectedSuffix,
      'excerpt' + expectedSuffix,
      'title' + expectedSuffix,
    ]);
    stored = { ...stored, ...data, updatedAt: '2026-12-02T02:00:00.000Z' };
    return { count: 1 };
  },
};
const mod = new Module(file, module);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
const original = mod.require.bind(mod);
const utilsFile = path.resolve(__dirname, '../src/utils/articleTranslation.ts');
const utils = new Module(utilsFile, module);
utils.filename = utilsFile;
utils._compile(
  ts.transpileModule(fs.readFileSync(utilsFile, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText,
  utilsFile,
);
mod.require = (name) =>
  name === '../utils/articleTranslation'
    ? utils.exports
    : name === '@prisma/client'
      ? {
          PrismaClient: class {
            article = articleApi;
          },
        }
      : original(name);
mod._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText,
  file,
);
const { saveArticleTranslation } = mod.exports;
const source = {
  id: 'a',
  title: 'Judul Indonesia',
  content: '<p>Isi Indonesia</p>',
  slug: 'artikel',
  published: true,
  updatedAt: '2026-12-02T01:00:00.000Z',
};
const body = {
  titleEn: 'English title',
  contentEn: '<p>English body</p>',
  excerptEn: 'English summary',
  sourceVersion: source.updatedAt,
  published: false,
  title: 'Must not be saved',
};
async function run(data) {
  const result = { code: 200 };
  const res = {
    status(code) {
      result.code = code;
      return this;
    },
    json(data) {
      result.data = data;
      return this;
    },
  };
  await saveArticleTranslation({ params: { id: 'a' }, body: data }, res);
  return result;
}
async function main() {
  stored = { ...source };
  const good = await run(body);
  assert.equal(good.code, 200);
  assert.equal(good.data.titleEn, body.titleEn);
  assert.equal(stored.published, true);
  assert.equal(stored.title, source.title);
  assert.equal(stored.content, source.content);
  assert.equal(stored.slug, source.slug);
  const stale = await run({ ...body, titleEn: 'stale' });
  assert.equal(stale.code, 409);
  assert.equal(stored.titleEn, body.titleEn);
  expectedSuffix = 'Zh';
  stored = {
    ...source,
    titleEn: 'Keep English',
    contentEn: '<p>Keep EN</p>',
    excerptEn: 'Keep summary',
  };
  const zhBody = {
    target: 'zh',
    titleZh: '中文标题',
    contentZh: '<h2>中文内容</h2><p>正文</p>',
    excerptZh: '中文摘要',
    sourceVersion: source.updatedAt,
    titleEn: 'Do not replace EN',
  };
  const zh = await run(zhBody);
  assert.equal(zh.code, 200);
  assert.equal(stored.titleZh, zhBody.titleZh);
  assert.equal(stored.titleEn, 'Keep English');
  assert.equal(stored.content, source.content);
  const before = { ...source };
  stored = {
    ...before,
    titleEn: 'Saved EN in another request',
    updatedAt: '2026-12-02T01:30:00.000Z',
  };
  const rebaseBody = {
    ...zhBody,
    sourceSnapshot: utils.exports.sourceSnapshot(before),
    targetSnapshot: utils.exports.targetSnapshot(before, 'zh'),
  };
  assert.equal((await run(rebaseBody)).code, 200);
  stored = {
    ...before,
    content: 'Changed Indonesian',
    updatedAt: '2026-12-02T01:30:00.000Z',
  };
  assert.equal((await run(rebaseBody)).code, 409);
  stored = {
    ...before,
    titleZh: 'Other manual Chinese',
    updatedAt: '2026-12-02T01:30:00.000Z',
  };
  assert.equal((await run(rebaseBody)).code, 409);
  assert.equal((await run({ ...zhBody, target: 'ja' })).code, 400);
  assert.equal((await run({ ...zhBody, contentZh: '<p><br></p>' })).code, 400);
  expectedSuffix = 'En';
  console.log(
    'PASS Chinese-only save, EN preservation, cross-language rebase and source/target conflicts',
  );
  for (const invalid of [
    { ...body, sourceVersion: 'invalid' },
    { ...body, titleEn: '' },
    { ...body, contentEn: '<p><br></p>' },
    { ...body, excerptEn: 42 },
  ])
    assert.equal((await run(invalid)).code, 400);
  stored = null;
  assert.equal((await run(body)).code, 404);
  failDatabase = true;
  assert.equal((await run(body)).code, 500);
  console.log(
    'PASS translation-only save, Indonesian/publication preservation, stale draft conflict, validation, missing article and database error',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
