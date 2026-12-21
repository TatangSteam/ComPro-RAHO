import dictionary from './translations.json';
import chineseDictionary from './translations.zh.json';
import type { Language } from './languages';
export type { Language } from './languages';
const dictionaries: Record<'en' | 'zh', Record<string, string>> = {
  en: dictionary,
  zh: chineseDictionary,
};
export const normaliseText = (text: string) => text.replace(/\s+/g, ' ').trim();
export function translateText(text: string, language: Language): string {
  if (language === 'id' || !text.trim()) return text;
  const key = normaliseText(text);
  const translated = dictionaries[language][key];
  if (translated)
    return `${/^\s/.test(text) ? ' ' : ''}${translated}${/\s$/.test(text) ? ' ' : ''}`;
  const patterns: [RegExp, string][] =
    language === 'zh'
      ? [
          [/^Halaman (\d+)$/, '第$1页'],
          [/^Langkah (\d+)$/, '第$1步'],
          [/^Ke halaman (\d+)$/, '前往第$1页'],
          [/^Ke kelompok artikel (\d+)$/, '前往第$1组文章'],
          [/^Lihat (.+) di Maps$/, '在地图上查看$1'],
          [/^Hubungi (.+)$/, '联系$1'],
          [/^(\d+) menit baca$/, '阅读约$1分钟'],
          [
            /^Menampilkan (\d+)[–-](\d+) dari (\d+) artikel$/,
            '共$3篇文章，显示第$1–$2篇',
          ],
          [/^Go to slide (\d+)$/, '前往第$1张幻灯片'],
          [/^Memuat halaman\.\.\. (\d+)%$/, '正在加载页面……$1%'],
        ]
      : [
          [/^Halaman (\d+)$/, 'Page $1'],
          [/^Langkah (\d+)$/, 'Step $1'],
          [/^Ke halaman (\d+)$/, 'Go to page $1'],
          [/^Ke kelompok artikel (\d+)$/, 'Go to article group $1'],
          [/^Lihat (.+) di Maps$/, 'View $1 on Maps'],
          [/^Hubungi (.+)$/, 'Contact $1'],
          [/^(\d+) menit baca$/, '$1 min read'],
          [/^Memuat halaman\.\.\. (\d+)%$/, 'Loading page... $1%'],
          [
            /^Menampilkan (\d+)[–-](\d+) dari (\d+) artikel$/,
            'Showing $1–$2 of $3 articles',
          ],
        ];
  for (const [pattern, replacement] of patterns)
    if (pattern.test(key)) return key.replace(pattern, replacement);
  return text;
}
