export const LANGUAGES = {
  id: {
    label: 'ID',
    name: 'Bahasa Indonesia',
    locale: 'id-ID',
    htmlLang: 'id',
  },
  en: { label: 'EN', name: 'English', locale: 'en-GB', htmlLang: 'en' },
  zh: { label: '中文', name: '简体中文', locale: 'zh-CN', htmlLang: 'zh-Hans' },
} as const;
export type Language = keyof typeof LANGUAGES;
export type TranslationTarget = Exclude<Language, 'id'>;
export function parseLanguage(value: string | null): Language {
  return value === 'en' || value === 'zh' ? value : 'id';
}
