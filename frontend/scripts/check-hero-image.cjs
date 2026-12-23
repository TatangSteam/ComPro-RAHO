const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const sharp = require('sharp');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '../src');
const cache = new Map();
assert.ok(sharp.versions.vips, 'Production image optimization requires the native Sharp runtime.');
const styles = require('postcss').parse(fs.readFileSync(path.join(root, 'app/globals.css'), 'utf8'));
let bubbleAnimation = false;
styles.walkAtRules('keyframes', rule => {
  if (rule.params !== 'rise-bubble') return;
  bubbleAnimation = true;
  rule.walkDecls(declaration => {
    assert.ok(['transform', 'opacity'].includes(declaration.prop), 'Bubble animation must not trigger layout or repaint every frame.');
  });
});
assert.ok(bubbleAnimation);

// Render the real Next Image component: a plain <img> mock cannot catch a
// regression in the URL/srcset selected by Next's production image loader.
function load(file) {
  if (!path.extname(file))
    file = ['.ts', '.tsx', '.json']
      .map((ext) => file + ext)
      .find(fs.existsSync);
  if (file.endsWith('.json'))
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  cache.set(file, mod);
  const original = mod.require.bind(mod);
  mod.require = (name) =>
    name === 'next/navigation'
      ? { usePathname: () => '/' }
      : name.startsWith('@/')
        ? load(path.join(root, name.slice(2)))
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

const Hero = load(
  path.join(root, 'components/home/WelcomeHeroSection.tsx'),
).default;
const ProgramJourney = load(
  path.join(root, 'components/home/ProgramJourneySection.tsx'),
).default;
const Home = load(path.join(root, 'app/page.tsx')).default;
const { LanguageContext } = load(
  path.join(root, 'components/LanguageProvider.tsx'),
);
const asset = '/assets/Hero/wellness-consultation.webp';
const bytes = fs.readFileSync(path.resolve(__dirname, '../public' + asset));
assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
const journeyAssets = ['consultation', 'assessment', 'personal-program', 'follow-up']
  .map(name => `/assets/program-journey/${name}.webp`);
for (const imagePath of journeyAssets) {
  const data = fs.readFileSync(path.resolve(__dirname, '../public' + imagePath));
  assert.equal(data.subarray(0, 4).toString(), 'RIFF', imagePath);
  assert.equal(data.subarray(8, 12).toString(), 'WEBP', imagePath);
}

for (const language of ['id', 'en', 'zh']) {
  const html = renderToStaticMarkup(
    React.createElement(
      LanguageContext.Provider,
      { value: { language, setLanguage() {} } },
      React.createElement(Hero),
    ),
  );
  const dom = new JSDOM(html);
  const img = dom.window.document.querySelector('img');
  assert.equal(img.getAttribute('src'), asset, language);
  assert.equal(img.getAttribute('srcset'), null, language);
  assert.equal(img.getAttribute('fetchpriority'), 'high', language);
  assert.equal(img.getAttribute('alt'), '', language);
  assert.equal(img.getAttribute('aria-hidden'), 'true', language);
  assert.doesNotMatch(html, /\/_next\/image\?/);
  assert.match(img.getAttribute('style'), /position:absolute/);
  dom.window.close();

  const journeyHtml = renderToStaticMarkup(
    React.createElement(
      LanguageContext.Provider,
      { value: { language, setLanguage() {} } },
      React.createElement(ProgramJourney),
    ),
  );
  const journeyDom = new JSDOM(journeyHtml);
  const images = [...journeyDom.window.document.querySelectorAll('#perjalanan-program img')];
  assert.equal(images.length, 4, language);
  images.forEach((image, index) => {
    assert.equal(image.getAttribute('src'), journeyAssets[index], language);
    assert.equal(image.getAttribute('srcset'), null, language);
    assert.ok(image.getAttribute('alt')?.trim(), 'Keep the translated illustration description.');
    if (language === 'zh') assert.match(image.getAttribute('alt'), /\p{Script=Han}/u);
    assert.match(image.getAttribute('style'), /position:absolute/);
  });
  assert.doesNotMatch(journeyHtml, /\/_next\/image\?/);
  journeyDom.window.close();

  const homepageHtml = renderToStaticMarkup(React.createElement(
    LanguageContext.Provider, {value: {language, setLanguage() {}}}, React.createElement(Home),
  ));
  assert.doesNotMatch(homepageHtml, /Section1BG\.svg|Section2,3,LokasiKmiBg\.svg|GIFNANOBUBBLE\.mp4/);
  const homepageDom = new JSDOM(homepageHtml);
  const video = homepageDom.window.document.querySelector('video');
  assert.equal(video.getAttribute('preload'), 'none');
  assert.equal(video.hasAttribute('autoplay'), false);
  assert.equal(video.hasAttribute('loop'), true);
  assert.equal(video.querySelector('source'), null);
  homepageDom.window.close();
}
console.log(
  'PASS real Next Image in ID/EN/ZH: hero and all four journey cards use bundled WebP directly, preserve fill and keep the correct translated/decorative alt attributes',
);
