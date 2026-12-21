const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM(
  '<!doctype html><html><body><div id="root"></div></body></html>',
  { url: 'http://localhost' },
);
for (const name of [
  'window',
  'document',
  'HTMLElement',
  'Node',
  'localStorage',
])
  global[name] = dom.window[name];
Object.defineProperty(global, 'navigator', {
  value: dom.window.navigator,
  configurable: true,
});
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react'),
  { createRoot } = require('react-dom/client'),
  { Simulate } = require('react-dom/test-utils');
const rootPath = path.resolve(__dirname, '../src'),
  cache = new Map();
let confirmResult = true,
  resolveRequest,
  requestCount = 0,
  lastRequest;
global.confirm = () => confirmResult;
const axios = {
  post: async (url, body) => {
    requestCount++;
    lastRequest = body;
    return new Promise((resolve) => {
      resolveRequest = resolve;
    });
  },
  isAxiosError: () => false,
};
function MockRichEditor({ value, onChange, readOnly }) {
  return React.createElement('textarea', {
    'data-rich-editor': true,
    value,
    readOnly,
    onChange: (e) => onChange(e.target.value),
  });
}
function load(file) {
  if (!path.extname(file))
    file = ['.ts', '.tsx'].map((ext) => file + ext).find(fs.existsSync);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  cache.set(file, mod);
  const original = mod.require.bind(mod);
  mod.require = (name) =>
    name === 'axios'
      ? { __esModule: true, default: axios }
      : name === '@/components/Shared/RichTextEditor'
        ? { __esModule: true, default: MockRichEditor }
        : name.startsWith('@/')
          ? load(path.join(rootPath, name.slice(2)))
          : name.startsWith('.')
            ? load(path.resolve(path.dirname(file), name))
            : original(name);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return mod.exports;
}
const Editor = load(
  path.join(rootPath, 'components/admin/ArticleTranslationEditor.tsx'),
).default;
let values, busy;
function Form() {
  const [form, setForm] = React.useState({
    title: 'Judul ID',
    content: '<p>Isi ID</p>',
    excerpt: 'Ringkasan ID',
    titleEn: 'Manual EN',
    contentEn: '<p>Existing EN</p>',
    excerptEn: 'Summary EN',
    titleZh: '',
    contentZh: '',
    excerptZh: '',
  });
  values = form;
  return React.createElement(
    React.Fragment,
    null,
    React.createElement('input', {
      id: 'source',
      value: form.title,
      onChange: (e) => setForm((f) => ({ ...f, title: e.target.value })),
    }),
    React.createElement(Editor, {
      value: form,
      onChange: (fields) => setForm((f) => ({ ...f, ...fields })),
      onBusyChange: (value) => {
        busy = value;
      },
    }),
  );
}
async function main() {
  const root = createRoot(document.getElementById('root'));
  await React.act(async () => root.render(React.createElement(Form)));
  const buttons = () => [...document.querySelectorAll('button')];
  confirmResult = false;
  await React.act(async () => buttons()[0].click());
  assert.equal(requestCount, 0);
  await React.act(async () => buttons()[1].click());
  assert.equal(lastRequest.target, 'zh');
  assert.equal(busy, true);
  assert.ok(buttons().every((b) => b.disabled));
  assert.ok(
    [...document.querySelectorAll('[data-rich-editor]')].every(
      (e) => e.readOnly,
    ),
  );
  await React.act(async () =>
    Simulate.change(document.getElementById('source'), {
      target: { value: 'Sumber baru' },
    }),
  );
  await React.act(async () =>
    resolveRequest({
      data: {
        titleZh: '旧译文',
        contentZh: '<p>旧内容</p>',
        excerptZh: '旧摘要',
      },
    }),
  );
  assert.equal(values.titleZh, '');
  assert.match(
    document.querySelector('[role="status"]').textContent,
    /Sumber Indonesia berubah/,
  );
  assert.equal(busy, false);
  await React.act(async () => buttons()[1].click());
  assert.equal(lastRequest.title, 'Sumber baru');
  await React.act(async () =>
    resolveRequest({
      data: {
        titleZh: '中文标题',
        contentZh: '<p>中文正文</p>',
        excerptZh: '中文摘要',
      },
    }),
  );
  assert.equal(values.titleZh, '中文标题');
  assert.equal(values.contentZh, '<p>中文正文</p>');
  assert.equal(values.excerptZh, '中文摘要');
  assert.equal(values.titleEn, 'Manual EN');
  assert.equal(values.content, '<p>Isi ID</p>');
  await React.act(async () =>
    Simulate.change(document.getElementById('translation-title-zh'), {
      target: { value: '已校对标题' },
    }),
  );
  assert.equal(values.titleZh, '已校对标题');
  assert.equal(values.titleEn, 'Manual EN');
  await React.act(async () => root.unmount());
  dom.window.close();
  console.log(
    'PASS actual translation editor: target selection, overwrite cancellation, busy state, changed-source rejection, Mandarin editing and EN/ID preservation',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
