const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
function load(relative) {
  const file = path.resolve(__dirname, relative);
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  const original = mod.require.bind(mod);
  mod.require = (name) =>
    name === '../utils/articleTranslation'
      ? load('../src/utils/articleTranslation.ts')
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
  return mod.exports;
}
const { generateArticleTranslation } = load(
  '../src/controllers/translationController.ts',
);
async function run(body) {
  const result = { status: 200 };
  await generateArticleTranslation(
    { body },
    {
      status(code) {
        result.status = code;
        return this;
      },
      json(data) {
        result.data = data;
        return this;
      },
    },
  );
  return result;
}
async function main() {
  const oldFetch = global.fetch,
    oldUrl = process.env.TRANSLATION_API_URL;
  const oldKey = process.env.TRANSLATION_API_KEY;
  const requests = [];
  try {
    process.env.TRANSLATION_API_URL = 'http://translation.test/translate';
    delete process.env.TRANSLATION_API_KEY;
    global.fetch = async (url, options) => {
      const body = JSON.parse(options.body);
      requests.push(body);
      return {
        ok: true,
        json: async () => ({
          translatedText:
            body.format === 'html'
              ? '<h2>中文标题</h2><p>中文正文</p>'
              : '中文译文',
        }),
      };
    };
    const source = {
      title: 'Judul',
      content: '<h2>Judul</h2><p>Isi</p>',
      excerpt: 'Ringkasan',
    };
    const zh = await run({ ...source, target: 'zh' });
    assert.equal(zh.status, 200);
    assert.equal(zh.data.titleZh, '中文译文');
    assert.match(zh.data.contentZh, /<h2>/);
    assert.equal(zh.data.titleEn, undefined);
    assert.equal(requests.length, 3);
    assert.ok(requests.every((r) => r.source === 'id' && r.target === 'zh'));
    assert.equal(requests.filter((r) => r.format === 'html').length, 1);
    assert.equal(source.content, '<h2>Judul</h2><p>Isi</p>');
    requests.length = 0;
    const en = await run({ ...source, excerpt: '' });
    assert.equal(en.status, 200);
    assert.equal(en.data.excerptEn, '');
    assert.equal(requests.length, 2);
    assert.ok(requests.every((r) => r.target === 'en'));
    const before = requests.length;
    for (const body of [
      { ...source, target: 'ja' },
      { ...source, title: '' },
      { ...source, content: '<p><br></p>' },
      { ...source, excerpt: 42 },
    ])
      assert.equal((await run(body)).status, 400);
    assert.equal(requests.length, before);
    global.fetch = async () => ({ ok: false });
    assert.equal((await run({ ...source, target: 'zh' })).status, 502);
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ translatedText: '<p><br></p>' }),
    });
    assert.equal((await run({ ...source, target: 'zh' })).status, 502);
    delete process.env.TRANSLATION_API_URL;
    assert.equal((await run(source)).status, 503);
    console.log(
      'PASS ID→ZH generator, legacy default EN, HTML format, optional summary, invalid target/input, provider failure and configuration errors',
    );
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.TRANSLATION_API_URL;
    else process.env.TRANSLATION_API_URL = oldUrl;
    if (oldKey === undefined) delete process.env.TRANSLATION_API_KEY;
    else process.env.TRANSLATION_API_KEY = oldKey;
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
