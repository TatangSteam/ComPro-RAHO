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
docker compose --profile translation up -d translation
docker compose --profile translation ps translation
~~~

The included service loads id/en/zh models and stores them in its persistent volume. Model installation takes time on the first run. Health checks verify that /languages advertises Indonesian with English and Chinese targets; a running container alone does not establish readiness. Depending on the engine version, the Chinese target may be advertised as zh or zh-Hans.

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
docker compose -f docker-compose.prod.yml build backend frontend
docker compose -f docker-compose.prod.yml up -d translation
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

## Hero image deployment checks

The hero uses the bundled, already-compressed WebP directly. It is decorative and has an empty alt attribute, so a failed image does not expose the old description as visible fallback text. The Docker build runs `npm run check:hero-image` with the real Next Image component for ID/EN/ZH. After the frontend is deployed, CI runs `scripts/check-deployed-hero.cjs` inside the frontend container to verify the rendered URL, empty alt attribute, HTTP 200, WebP content type and exact bundled image bytes. A failed check fails the deployment job. This image fix requires a frontend deployment and no database migration.

## Verification

~~~sh
# frontend
npm run check:i18n
npm run check:language
npm run check:translations
npm run check:translation-editor
npm run check:editor
npx tsc --noEmit
npm run build

# backend
npm run check:translation-generate
npm run check:translation-save
npm run build
npm run translations:status
~~~

Regression checks cover exact Excel mappings, all dictionary keys, all article surfaces, CJK reading estimates, language persistence/reload/tab synchronisation, admin language isolation, three independent editors and their fallback, partial-translation preservation, legacy drafts, safe rebasing, conflicts, cancellation and service errors. Local HTTP checks also exercised real ID-to-ZH generation, HTML preservation, authentication, stale-save rejection and article reads.

Interactive visual review could not run in this session because the Computer Use native pipe was unavailable. Automated component checks and HTTP/build checks passed; desktop/mobile appearance should still receive a visual check before public deployment.

References: [LibreTranslate models](https://docs.libretranslate.com/guides/supported_languages/), [language capability API](https://docs.libretranslate.com/api/operations/languages/), [translation API](https://docs.libretranslate.com/api/operations/translate/).
