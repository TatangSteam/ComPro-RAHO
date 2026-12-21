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
  { createRoot } = require('react-dom/client');
const sourceRoot = path.resolve(__dirname, '../src'),
  cache = new Map();
let pathname = '/';
function load(file) {
  if (!path.extname(file))
    file = ['.ts', '.tsx', '.json']
      .map((ext) => file + ext)
      .find(fs.existsSync);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  cache.set(file, mod);
  const original = mod.require.bind(mod);
  mod.require = (name) =>
    name === 'next/navigation'
      ? { usePathname: () => pathname }
      : name.startsWith('@/')
        ? load(path.join(sourceRoot, name.slice(2)))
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
const {
  default: LanguageProvider,
  LanguageSwitcher,
  useLanguage,
} = load(path.join(sourceRoot, 'components/LanguageProvider.tsx'));
function Probe() {
  const { language, locale } = useLanguage();
  return React.createElement('output', null, `${language}|${locale}`);
}
function App() {
  return React.createElement(
    LanguageProvider,
    null,
    React.createElement(LanguageSwitcher),
    React.createElement(Probe),
  );
}
async function main() {
  let root = createRoot(document.getElementById('root'));
  localStorage.setItem('raho-language', 'zh');
  await React.act(async () => root.render(React.createElement(App)));
  assert.equal(document.querySelector('output').textContent, 'zh|zh-CN');
  assert.equal(document.documentElement.lang, 'zh-Hans');
  assert.equal(
    document
      .querySelector('button[aria-label="简体中文"]')
      .getAttribute('aria-pressed'),
    'true',
  );
  await React.act(async () =>
    document.querySelector('button[aria-label="English"]').click(),
  );
  assert.equal(localStorage.getItem('raho-language'), 'en');
  assert.equal(document.querySelector('output').textContent, 'en|en-GB');
  await React.act(async () => {
    localStorage.setItem('raho-language', 'zh');
    window.dispatchEvent(
      new window.StorageEvent('storage', {
        key: 'raho-language',
        newValue: 'zh',
      }),
    );
  });
  assert.equal(document.querySelector('output').textContent, 'zh|zh-CN');
  pathname = '/admin/articles';
  await React.act(async () => root.render(React.createElement(App)));
  assert.equal(document.querySelector('output').textContent, 'id|id-ID');
  assert.equal(localStorage.getItem('raho-language'), 'zh');
  pathname = '/artikel-kesehatan';
  await React.act(async () => root.render(React.createElement(App)));
  assert.equal(document.querySelector('output').textContent, 'zh|zh-CN');
  await React.act(async () => root.unmount());
  root = createRoot(document.getElementById('root'));
  await React.act(async () => root.render(React.createElement(App)));
  assert.equal(document.querySelector('output').textContent, 'zh|zh-CN');
  await React.act(async () => root.unmount());
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    get() {
      throw Error('storage disabled');
    },
  });
  root = createRoot(document.getElementById('root'));
  await React.act(async () => root.render(React.createElement(App)));
  await React.act(async () =>
    document.querySelector('button[aria-label="简体中文"]').click(),
  );
  assert.equal(document.querySelector('output').textContent, 'zh|zh-CN');
  await React.act(async () => root.unmount());
  dom.window.close();
  console.log(
    'PASS Chinese preference restoration, switching, reload, cross-tab events, Indonesian admin and storage-disabled recovery',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
