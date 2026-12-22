const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const origin =
  process.env.HERO_CHECK_ORIGIN ||
  `http://127.0.0.1:${process.env.PORT || 3000}`;
const asset = '/assets/Hero/wellness-consultation.webp';
const journeyAssets = ['consultation', 'assessment', 'personal-program', 'follow-up']
  .map(name => `/assets/program-journey/${name}.webp`);

async function waitForHomepage() {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const response = await fetch(new URL('/', origin), {
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return await response.text();
      await response.body?.cancel();
    } catch {
      /* next start may still be binding its port after compose up. */
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('Frontend did not become ready for the deployed hero check.');
}

async function main() {
  console.log('Checking deployed homepage, hero and program journey images...');
  const html = await waitForHomepage();
  assert.doesNotMatch(html, /Section1BG\.svg|Section2,3,LokasiKmiBg\.svg/, 'Homepage must not request the old 12 MB raster backgrounds.');
  assert.doesNotMatch(html, /GIFNANOBUBBLE\.mp4/, 'Below-fold video must not download before its section is visible.');
  const image = (html.match(/<img\b[^>]*>/g) || []).find((tag) =>
    tag.includes('wellness-consultation.webp'),
  );
  assert.ok(image, 'Hero image is missing from the deployed homepage.');
  assert.match(
    image,
    /\bsrc="\/assets\/Hero\/wellness-consultation\.webp"/,
    'Hero must use the direct static URL.',
  );
  assert.doesNotMatch(
    image,
    /\/_next\/image\?/,
    'Hero must not depend on image optimization at runtime.',
  );
  assert.match(
    image,
    /\balt=""/,
    'Decorative hero must not expose fallback text.',
  );
  const journey = html.match(/<section\b[^>]*id="perjalanan-program"[\s\S]*?<\/section>/)?.[0];
  assert.ok(journey, 'Program journey section is missing from the deployed homepage.');
  const journeyImages = journey.match(/<img\b[^>]*>/g) || [];
  assert.equal(journeyImages.length, 4, 'All four program journey images must be rendered.');
  for (const imagePath of journeyAssets) {
    const image = journeyImages.find(tag => tag.includes(path.basename(imagePath)));
    assert.ok(image, `Journey image is missing: ${imagePath}`);
    assert.ok(image.includes(`src="${imagePath}"`), `Journey image must use its direct static URL: ${imagePath}`);
    assert.doesNotMatch(image, /\/_next\/image\?|\bsrcset=/i, imagePath);
    assert.match(image, /\balt="[^"]+"/, `Journey image must keep its accessible description: ${imagePath}`);
  }
  await Promise.all([asset, ...journeyAssets].map(checkAsset));
  const optimized = await fetch(new URL('/_next/image?url=%2Fassets%2FLOGORAHO.png&w=128&q=75', origin), {
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(optimized.status, 200, 'Native logo optimization failed.');
  const metadata = await sharp(Buffer.from(await optimized.arrayBuffer())).metadata();
  assert.equal(metadata.width, 128);
  assert.ok(metadata.height > 0);
  console.log('PASS deployed hero and all four program journey images: direct WebP URLs and exact bundled bytes.');
}

async function checkAsset(imagePath) {
  const response = await fetch(new URL(imagePath, origin), {
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(
    response.status,
    200,
    `Deployed image did not return HTTP 200: ${imagePath}`,
  );
  assert.match(
    response.headers.get('content-type') || '',
    /^image\/webp\b/,
    `Response is not a WebP image: ${imagePath}`,
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const bundled = fs.readFileSync(path.resolve(__dirname, '../public' + imagePath));
  assert.equal(
    bytes.subarray(0, 4).toString(),
    'RIFF',
    `Invalid WebP header: ${imagePath}`,
  );
  assert.equal(
    bytes.subarray(8, 12).toString(),
    'WEBP',
    `Invalid WebP signature: ${imagePath}`,
  );
  assert.ok(
    bytes.equals(bundled),
    `Served image does not match the image bundled in this deployment: ${imagePath}`,
  );
  console.log(
    `PASS ${imagePath}: HTTP 200 (${bytes.length} bytes)`,
  );
}

main().catch((error) => {
  console.error('Homepage image deployment check failed:', error.message);
  process.exitCode = 1;
});
