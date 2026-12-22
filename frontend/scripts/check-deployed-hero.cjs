const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const origin =
  process.env.HERO_CHECK_ORIGIN ||
  `http://127.0.0.1:${process.env.PORT || 3000}`;
const asset = '/assets/Hero/wellness-consultation.webp';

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
  console.log('Checking deployed homepage and hero asset...');
  const html = await waitForHomepage();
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
  const response = await fetch(new URL(asset, origin), {
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(
    response.status,
    200,
    'Deployed hero asset did not return HTTP 200.',
  );
  assert.match(
    response.headers.get('content-type') || '',
    /^image\/webp\b/,
    'Hero response is not a WebP image.',
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const bundled = fs.readFileSync(path.resolve(__dirname, '../public' + asset));
  assert.equal(
    bytes.subarray(0, 4).toString(),
    'RIFF',
    'Hero has an invalid WebP header.',
  );
  assert.equal(
    bytes.subarray(8, 12).toString(),
    'WEBP',
    'Hero has an invalid WebP signature.',
  );
  assert.ok(
    bytes.equals(bundled),
    'Served hero does not match the image bundled in this deployment.',
  );
  console.log(
    `PASS deployed hero: direct WebP responds HTTP 200 (${bytes.length} bytes), with no fallback caption.`,
  );
}

main().catch((error) => {
  console.error('Hero deployment check failed:', error.message);
  process.exitCode = 1;
});
