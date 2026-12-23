# Website and article translations: ID / EN / 中文

The public website supports Indonesian, English and Simplified Chinese. Admin remains in Indonesian and provides separate English and Mandarin article editors.

## Reviewed website copy

The source workbook is RAHO_Premier_Website_Translation_Reviewed_ID_EN_ZH.xlsx. Its 111 content rows represent 104 unique Indonesian keys. The checked-in reference is frontend/scripts/fixtures/reviewed-translations.json, with sheet and row provenance. Both dictionaries match every reviewed EN/ZH value, including the two English entries corrected during this implementation.

frontend/src/lib/translations.json remains the English dictionary. frontend/src/lib/translations.zh.json contains Simplified Chinese, including labels outside the workbook. Keep both dictionaries complete when adding public text. Use LocalizedText or useLanguage().t for UI text. Saved article content is selected from language-specific database fields and is not translated with the static UI dictionary.

The preference persists in raho-language and synchronises across tabs. Chinese uses internal code zh, document language zh-Hans and date locale zh-CN. Switching to admin uses Indonesian without erasing the public preference. Desktop/mobile navbar and microsite have the same three options. Chinese fonts use installed CJK fallbacks; canvas redraws after fonts become ready.

## Article fields and fallback

Indonesian uses title/content/excerpt. English uses titleEn/contentEn/excerptEn. Chinese uses titleZh/contentZh/excerptZh. The additive migrations preserve existing articles and must run before deploying the new backend.

A target title and body must both be non-empty before the public site selects that version. Otherwise, the full Indonesian version is used and article cards/detail identify the fallback. A missing translated summary is derived from the translated body. Admin considers a translation complete when it also has a summary if the Indonesian source has one. Dates follow the selected UI language. Chinese reading time is estimated at 400 Han characters per minute plus 220 Latin words per minute for mixed text.

The article selector is shared by detail pages, cards, related articles, home carousels and patient stories. Public reads use fresh article data. Existing slugs and publication status are preserved.

## Translation engine

Start Docker Desktop, then run from the repository root:

~~~sh
docker compose --profile translation up -d --build --wait --wait-timeout 600 translation
docker compose --profile translation ps translation
docker compose --profile translation exec -T translation ./venv/bin/python scripts/check-raho-translation.py
~~~

The included service loads id/en/zh models and stores them in its persistent volume. Model installation takes time on the first run. Health checks verify that /languages advertises Indonesian with English and Chinese targets; a running container alone does not establish readiness. Depending on the engine version, the Chinese target may be advertised as zh or zh-Hans.

The translation image is built from `translation/Dockerfile`, based on a tested LibreTranslate 1.10.0 image pinned by digest. It pins ONNX Runtime 1.32.0, which supports `ORT_INTRA_OP_NUM_THREADS` and `ORT_INTER_OP_NUM_THREADS`; both are explicitly set to 1 so MiniSBD does not create a host-sized pool or pin threads to CPUs outside a container's permitted CPU set. `ARGOS_INTRA_THREADS` / `ARGOS_INTER_THREADS` also bound CTranslate2, and `LT_THREADS=1` runs one HTTP worker. These are separate thread pools; setting only the Argos or OpenMP variables does not fix stock MiniSBD. The image pins chardet 5.2.0 to satisfy the bundled Requests compatibility check. `TRANSLATION_IMAGE`, if set, selects the upstream build base; the resulting service image is `raho-compro-translation:1.10.0`.

For `pthread_setaffinity_np ... Invalid argument` or the Requests dependency warning on an existing production server, rebuild and recreate only the translation service:

~~~sh
docker compose -f docker-compose.prod.yml up -d --build --wait --wait-timeout 600 translation
docker compose -f docker-compose.prod.yml exec -T translation ./venv/bin/python scripts/check-raho-translation.py
docker compose -f docker-compose.prod.yml logs --since 5m --tail 150 translation
~~~

The check performs actual ID-to-EN and ID-to-ZH translations, including article HTML. CI builds/deploys the translation image and runs this check before updating the web/API applications. Language-model volumes are reused; this fix does not require a database migration.

For an npm backend, configure backend/.env and restart the backend:

~~~text
TRANSLATION_API_URL=http://127.0.0.1:5100/translate
TRANSLATION_API_KEY=
~~~

For production Compose, the service is internal and the backend defaults to http://translation:5000/translate. No translation port is published. Hosted compatible services can override TRANSLATION_API_URL and TRANSLATION_API_KEY through Compose environment configuration. Keep provider credentials server-side.

Check actual database coverage and model readiness from backend:

~~~sh
npm run translations:status
~~~

The generator accepts target en or zh; old requests without target default to en. It returns the matching title/content/excerpt fields as an editable draft. It sends text format for title/summary and HTML format for article bodies. Missing configuration or failed generation leaves editor content unchanged. Generation and translation-only saving require an authenticated admin token.

## Admin workflow for existing and new articles

1. Open Admin > Articles and select Inggris (EN) or Mandarin (中文).
2. Filter incomplete translations, generate one draft or generate all incomplete articles across categories.
3. Open Periksa Draf, review the target title, summary and body, and correct them as needed.
4. Save through Simpan Artikel, or use Simpan Semua Draf ke Artikel after reviewing the drafts. Only saved database fields appear publicly.
5. For a new article, write the Indonesian source and complete/generate the English and Mandarin sections before saving.

Generation of incomplete articles preserves existing manually entered target fields. The editor asks before regenerating a non-empty target. Editing Indonesian source during generation causes the outdated result to be rejected. Editing English does not replace Mandarin, and vice versa.

Batch generation/saving runs sequentially, reports progress and failures, supports cancellation, and preserves completed drafts. Authentication, configuration, rate-limit and browser-storage failures stop generation. Retry failed articles after resolving the cause; complete articles are skipped.

Temporary drafts remain in sessionStorage in the current tab. EN keeps the legacy storage key; ZH has its own key. Old EN drafts remain readable. Closing the tab clears temporary drafts, so save reviewed work first. A changed source or target makes a draft stale without deleting its stored contents; the admin list reports stale drafts. Saving the other language may safely rebase a draft only if both the Indonesian source and the selected target still match the snapshots from generation.

PATCH /api/articles/:id/translation only updates fields of the requested language. It checks sourceVersion and uses an atomic version condition. Safe rebase additionally requires sourceSnapshot and targetSnapshot. Conflicts return 409. The edit form also sends its loaded version to avoid overwriting newer changes from another tab.

The rich-text editor has a separate recovery boundary and editable HTML fallback. Indonesian, English and Mandarin editors retain independent values. Generating a translation never changes publication status.

## Upload article translations from Excel

After deploying both applications, open Admin > Articles > **Upload Terjemahan Artikel dari Excel**. Select Mandarin or English, upload the `.xlsx`, choose **Lihat Pratinjau**, inspect the titles, summaries and expanded bodies, then choose **Terapkan Impor**. Import each language separately using the same workbook. Existing target translations can be replaced; the preview states how many. Import does not require the translation engine.

The prepared workbook is `outputs/article-translations-20261222/RAHO_Article_Translations_ID_EN_ZH.xlsx`. It contains the 18 published articles retrieved from the production API on 22 December 2026, with complete English and Simplified Chinese titles, summaries and bodies translated from the Indonesian source. Terminology follows the supplied website workbook where applicable. The original website workbook contains UI copy rather than complete articles. Machine drafts were corrected for terminology, headings, names and selected passages; review the language before publishing. Medical claims and testimonials remain the source authors' content.

Use **Review** to read the text. Make corrections in **Articles**, because that is the only sheet the importer reads. Keep its first-row headers. Each row matches an existing article by `slug`; the importer does not create new articles. The selected language requires `titleEn`, `excerptEn`, `contentEn` or `titleZh`, `excerptZh`, `contentZh`. The body columns contain HTML. The supplied file also carries `sourceVersion`, exact `titleId` / `excerptId` / `contentId` source fields, and a source URL. Keep the source fields intact when editing translations.

Uploads are limited to 8 MB, 500 article rows and 32 columns. Duplicate slugs, missing fields, formula cells, invalid archives, unknown articles and conflicting Indonesian source versions block import. `sourceVersion` accepts ISO text or an Excel date. When a version changes but all three Indonesian source fields still match, the preview can use the current version, allowing English and Mandarin to be imported consecutively. Source comparison normalizes CR/CRLF to LF because Excel XML normalizes line endings. Applying uses the existing authenticated translation-only endpoint and rejects changes made after preview. Repeated uploads with identical translations produce no writes.

`POST /api/articles/translation-import/preview` accepts authenticated multipart fields `target` and `file` and never writes to the database. Saving runs sequentially for the selected language, supports cancellation and refreshes the article list. Saved rows remain saved if a later row fails or the process is stopped. Reload the preview before retrying. Publication status, Indonesian text, images and other language fields are preserved.

This feature needs a backend and frontend deployment, with no additional database migration. Both Docker builds run `npm run check:excel-import`. The workbook was checked against the actual server parser for all 18 slugs, exact source snapshots, versions and EN/ZH content. HTTP upload checks and component checks cover preview, selected-language saves, overwrite notices, invalid rows, concurrent changes and cancellation. Preparing and previewing the workbook did not change production article data.

## Reviewed translations for the initial 16 local articles

backend/prisma/data/reviewed-article-translations.json contains complete EN/ZH titles, summaries and bodies for the 16 articles present in the configured local database on 21 December 2026. Translations were checked against the supplied Indonesian source for meaning, paragraph/list coverage, names and numbers. Medical statements and testimonials remain source content; this is a language review.

The importer matches each article by slug and a SHA-256 fingerprint of its exact Indonesian title, body and summary. It fills only missing fields, preserves existing translations and article properties, and checks version conflicts. Articles absent or changed on another server are reported rather than overwritten. Repeated application leaves already-filled articles unchanged.

From backend, preview and then apply to the configured database:

~~~sh
npm run translations:apply-reviewed
npm run translations:apply-reviewed -- --write
npm run translations:status
~~~

Local result: 16/16 articles complete in EN and 16/16 complete in ZH. The source and publication properties were compared before/after, and a second importer pass reported zero updates. The pre-migration local backup is temp/company-profile-before-zh.dump. This local result does not establish the article count or coverage of a separate production database.

## Production deployment

Back up the deployment database. Build both API and web images, apply the additive migrations, and deploy both applications:

~~~sh
docker compose -f docker-compose.prod.yml build backend frontend translation
docker compose -f docker-compose.prod.yml up -d --wait --wait-timeout 600 translation
docker compose -f docker-compose.prod.yml exec -T translation ./venv/bin/python scripts/check-raho-translation.py
docker compose -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.prod.yml up -d --force-recreate backend frontend
~~~

Use the container entrypoint for commands that need DATABASE_URL from Docker secrets. docker compose exec does not run that entrypoint automatically:

~~~sh
docker compose -f docker-compose.prod.yml exec backend /usr/local/bin/entrypoint.sh npm run translations:apply-reviewed
docker compose -f docker-compose.prod.yml exec backend /usr/local/bin/entrypoint.sh npm run translations:apply-reviewed -- --write
docker compose -f docker-compose.prod.yml exec backend /usr/local/bin/entrypoint.sh npm run translations:status
~~~

Review the import report on the target server. If its source differs from the local reference, generate/review translations through admin for those articles. No seed/reset command is required. The backend runner includes the importer, reference data and status script.

The browser language preference does not create separate locale URLs. Server metadata, canonical URLs and sitemap continue to use the current route strategy. Separate Mandarin indexing and server-rendered share previews require a further SEO routing change. Article JSON-LD records the language of the selected article content.

## Homepage image deployment checks

The hero and four program journey cards use the bundled, already-compressed WebP files directly through Next Image's `unoptimized` option. They do not depend on the runtime `/_next/image` optimizer. The decorative hero has an empty alt attribute; journey illustrations retain their translated descriptions. The Docker build runs `npm run check:hero-image` with the real Next Image component for ID/EN/ZH and verifies all five static paths, image files and fill behavior. After deployment, CI runs `scripts/check-deployed-hero.cjs` inside the frontend container to verify the rendered URLs and alt attributes, HTTP 200, WebP content types and exact bundled bytes for all five images. A failed check fails the deployment job. These fixes require a frontend deployment and no database migration.

## Verification

### Homepage loading

The old Nano Bubble/program backgrounds were two SVGs of approximately 12.5 MB each, containing embedded PNG textures. The homepage now uses cream CSS gradients instead of requesting those files. It renders immediately without the full-screen image preloader. The Nano Bubble video has no source or preload request until its section enters the homepage scroll viewport, and pauses when it leaves. Below-fold logos no longer have priority, and the collaboration background is a lazy image instead of an eagerly fetched CSS background.

The homepage requests `GET /api/articles?category=kisah-pasien&published=true&limit=6` instead of downloading every article and all its translations. The endpoint accepts optional category/publication filters and a limit of 1–50; requests without filters retain the existing complete listing for admin and article pages. No schema migration is needed. Deploy both backend and frontend for the payload reduction.

Sharp is a production dependency for native optimization of remaining images such as logos. Both the frontend builder and Alpine runner verify that its native binary loads; the deployment check also decodes a real optimized logo response. This avoids silently falling back to Next 14's Squoosh path when Sharp is missing. See [Next.js production image guidance](https://nextjs.org/docs/messages/sharp-missing-in-production).

Decorative bubbles now animate only transforms and opacity, using their container height for travel. They pause outside the visible shared panel and are omitted on small screens. The shared white background no longer runs an inherited-color animation with identical endpoints. The video uses the browser's native loop instead of seeking backward on every animation frame. The component check rejects layout-changing bubble keyframes. These rendering changes are separate from production request latency; low Docker CPU limits and proxy/network behavior still require runtime measurements on the production host.

`AuthImage` starts its authenticated blob request only when the image is near the viewport, using the homepage scroll container when present. Previously its `loading="lazy"` attribute delayed decoding while JavaScript still fetched every image immediately. Source changes/unmounts abort pending requests and revoke old blob URLs. Eager images and browsers without IntersectionObserver still load normally. Navbar links also defer prefetching until navigation, so opening the homepage does not additionally render/download the article listing in the background. The Docker build runs `npm run check:auth-image` to verify deferred requests, preserved authentication and cancellation.

Browser checks reproduced four incomplete journey images after more than 20 seconds on the production homepage. The revised production build was checked in isolated headless Chrome sessions at desktop and mobile widths: all four images decoded, no old SVGs or initial video request occurred, and the video played after scrolling into view and paused after scrolling away. These are local build results, not a production latency guarantee. `npm run check:hero-image` and the deployment image check reject the old background/video loading behavior. Backend Docker builds run `npm run check:article-list` for listing compatibility and filter validation.

~~~sh
# frontend
npm run check:i18n
npm run check:language
npm run check:translations
npm run check:translation-editor
npm run check:editor
npm run check:excel-import
npm run check:hero-image
npm run check:auth-image
npx tsc --noEmit
npm run build

# backend
npm run check:translation-generate
npm run check:translation-save
npm run check:excel-import
npm run check:article-list
npm run build
npm run translations:status
~~~

Regression checks cover exact Excel mappings, all dictionary keys, all article surfaces, CJK reading estimates, language persistence/reload/tab synchronisation, admin language isolation, three independent editors and their fallback, partial-translation preservation, legacy drafts, safe rebasing, conflicts, cancellation and service errors. Local HTTP checks also exercised real ID-to-ZH generation, HTML preservation, authentication, stale-save rejection and article reads.

Interactive desktop automation was unavailable. The revised homepage was visually checked in isolated headless Chrome sessions at desktop and mobile widths, alongside component, HTTP and build checks.

References: [LibreTranslate models](https://docs.libretranslate.com/guides/supported_languages/), [language capability API](https://docs.libretranslate.com/api/operations/languages/), [translation API](https://docs.libretranslate.com/api/operations/translate/).
