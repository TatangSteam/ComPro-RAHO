import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { TranslationTarget } from './articleTranslation';
import { hasText, translationFields, sourceSnapshot } from './articleTranslation';

export const MAX_EXCEL_BYTES = 8 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 25 * 1024 * 1024;
export type ArticleExcelRow = {
  row: number;
  slug: string;
  sourceVersion?: string;
  sourceSnapshot?: string;
  values: { title: string; content: string; excerpt: string };
};

// XML/Excel normalizes CRLF and CR to LF, without changing the article text.
export function excelSourceSnapshot(article: Parameters<typeof sourceSnapshot>[0]) {
  const normalize = (value: string) => value.replace(/\r\n?/g, '\n');
  return sourceSnapshot({title: normalize(article.title), content: normalize(article.content), excerpt: normalize(article.excerpt || '')});
}

// Reject oversized archives from their ZIP metadata before parsing the XML.
export function validateWorkbookArchive(buffer: Buffer) {
  if (buffer.length > MAX_EXCEL_BYTES || buffer.length < 22) throw new Error('File Excel tidak valid atau melebihi 8 MB.');
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('Gunakan workbook .xlsx yang valid.');
  const entries = buffer.readUInt16LE(end + 10);
  const directorySize = buffer.readUInt32LE(end + 12);
  let position = buffer.readUInt32LE(end + 16);
  if (entries > 4000 || position + directorySize > end || buffer.readUInt16LE(end + 4) !== 0 || buffer.readUInt16LE(end + 6) !== 0) throw new Error('Struktur workbook tidak didukung.');
  let size = 0;
  for (let i = 0; i < entries; i++) {
    if (position + 46 > end || buffer.readUInt32LE(position) !== 0x02014b50) throw new Error('Struktur file Excel tidak valid.');
    size += buffer.readUInt32LE(position + 24);
    if (size > MAX_UNPACKED_BYTES || (buffer.readUInt16LE(position + 8) & 1)) throw new Error('Workbook terlalu besar setelah dibuka atau dilindungi password.');
    position += 46 + buffer.readUInt16LE(position + 28) + buffer.readUInt16LE(position + 30) + buffer.readUInt16LE(position + 32);
  }
  if (position > end) throw new Error('Struktur file Excel tidak valid.');
}

function cellText(cell: ExcelJS.Cell): string {
  const value = cell.value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && 'richText' in value) return value.richText.map(part => part.text).join('');
  throw new Error(`Sel ${cell.address} harus berupa teks biasa, bukan formula, tanggal, atau angka.`);
}

// ExcelJS expects the default SpreadsheetML namespace. Other XLSX writers may
// use a prefix for exactly the same namespace; preserve the XML values verbatim.
async function normalizeWorkbookXml(buffer: Buffer): Promise<ArrayBuffer> {
  const archive = await JSZip.loadAsync(buffer);
  let changed = false;
  for (const entry of Object.values(archive.files)) {
    if (entry.dir || !/^xl\/.*\.xml$/.test(entry.name)) continue;
    const xml = await entry.async('string');
    const declaration = xml.match(/\bxmlns:([A-Za-z_][\w.-]*)=["']http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main["']/);
    let normalized = xml;
    if (declaration) {
      const prefix = declaration[1];
      const element = new RegExp(`^(<\\/?)(?:${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}):`);
      normalized = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<[^>]+>/g, tag => {
        if (/^<!|^<\?/.test(tag)) return tag;
        return tag.replace(element, '$1').replace(declaration[0], 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"');
      });
    }
    // ExcelJS decodes t="str" twice. Inline strings preserve literal HTML
    // entities in article bodies and in the Indonesian source fingerprint.
    normalized = normalized.replace(/<c\b([^>]*\bt=(["'])str\2[^>]*)>\s*<v>([\s\S]*?)<\/v>\s*<\/c>/g,
      (_cell, attributes: string, _quote, value: string) => `<c${attributes.replace(/\bt=(["'])str\1/, 't="inlineStr"')}><is><t xml:space="preserve">${value}</t></is></c>`);
    if (normalized === xml) continue;
    archive.file(entry.name, normalized);
    changed = true;
  }
  return changed ? archive.generateAsync({type: 'arraybuffer'}) : Uint8Array.from(buffer).buffer;
}

export async function readArticleExcel(buffer: Buffer, target: TranslationTarget): Promise<ArticleExcelRow[]> {
  validateWorkbookArchive(buffer);
  const workbook = new ExcelJS.Workbook();
  // Import cell values only; table metadata is irrelevant to article content.
  await workbook.xlsx.load(await normalizeWorkbookXml(buffer), {ignoreNodes: ['tableParts']});
  const sheet = workbook.getWorksheet('Articles');
  if (!sheet) throw new Error('Sheet Articles tidak ditemukan. File acuan teks website belum berisi artikel; gunakan file impor artikel.');
  if (sheet.rowCount > 501 || sheet.columnCount > 32) throw new Error('Maksimal 500 artikel dan 32 kolom per sheet Articles.');
  const columns = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, index) => {
    const name = cellText(cell).replace(/^\uFEFF/, '').trim().toLowerCase();
    if (!name) return;
    if (columns.has(name)) throw new Error(`Header ${name} berulang.`);
    columns.set(name, index);
  });
  const keys = translationFields[target];
  for (const name of ['slug', keys.title, keys.content, keys.excerpt]) {
    if (!columns.has(name.toLowerCase())) throw new Error(`Kolom wajib belum ada: ${name}.`);
  }
  const read = (row: ExcelJS.Row, name: string) => columns.has(name.toLowerCase()) ? cellText(row.getCell(columns.get(name.toLowerCase())!)) : '';
  const result: ArticleExcelRow[] = [];
  const seen = new Set<string>();
  for (let index = 2; index <= sheet.rowCount; index++) {
    const row = sheet.getRow(index);
    const slug = read(row, 'slug').trim();
    const values = {title: read(row, keys.title).trim(), content: read(row, keys.content), excerpt: read(row, keys.excerpt).trim()};
    if (!slug && !Object.values(values).some(value => value.trim())) continue;
    if (!slug || slug.length > 500) throw new Error(`Baris ${index}: slug wajib diisi dan maksimal 500 karakter.`);
    if (seen.has(slug)) throw new Error(`Slug berulang pada baris ${index}: ${slug}.`);
    seen.add(slug);
    if (!hasText(values.title) || !hasText(values.content)) throw new Error(`Baris ${index}: judul dan isi ${target.toUpperCase()} wajib terisi.`);
    if (values.title.length + values.content.length + values.excerpt.length > 100000) throw new Error(`Baris ${index}: total teks maksimal 100.000 karakter.`);
    const versionCell = columns.has('sourceversion') ? row.getCell(columns.get('sourceversion')!) : undefined;
    const sourceVersion = versionCell?.value instanceof Date
      ? versionCell.value.toISOString() : read(row, 'sourceVersion').trim();
    if (sourceVersion && !Number.isFinite(Date.parse(sourceVersion))) throw new Error(`Baris ${index}: sourceVersion tidak valid.`);
    const snapshot = ['titleId','contentId','excerptId'].every(name => columns.has(name.toLowerCase()))
      ? excelSourceSnapshot({title: read(row, 'titleId'), content: read(row, 'contentId'), excerpt: read(row, 'excerptId')}) : undefined;
    result.push({row: index, slug, values, ...(sourceVersion ? {sourceVersion} : {}), ...(snapshot ? {sourceSnapshot: snapshot} : {})});
  }
  if (!result.length) throw new Error('Tidak ada artikel yang bisa diimpor pada sheet Articles.');
  return result;
}
