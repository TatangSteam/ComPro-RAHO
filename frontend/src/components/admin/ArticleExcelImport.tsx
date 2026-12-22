'use client';

import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import type { TranslationTarget } from '@/lib/languages';
import { translationFields } from '@/lib/articleTranslation';
import { stripHtml } from '@/lib/sanitizeHtml';

type ImportRow = {
  row: number; slug: string; id?: string; title: string; sourceVersion?: string;
  values: {title: string; excerpt: string; content: string};
  status: 'ready' | 'unchanged' | 'error' | 'saved'; error: string;
  replacesTranslation: boolean;
};
type Props = {disabled: boolean; onBusyChange: (busy: boolean) => void; onImported: () => Promise<void>};

export default function ArticleExcelImport({disabled, onBusyChange, onImported}: Props) {
  const [target, setTarget] = useState<TranslationTarget>('zh');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const ready = rows.filter(row => row.status === 'ready');
  const errors = rows.filter(row => row.status === 'error');
  const reset = () => {setRows([]); setMessage(''); setProgress(0);};
  const preview = async () => {
    if (!file || busy || disabled) return;
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 8 * 1024 * 1024) {setMessage('Gunakan file .xlsx dengan ukuran maksimal 8 MB.'); return;}
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); onBusyChange(true); reset();
    try {
      const form = new FormData(); form.append('target', target); form.append('file', file);
      const response = await axios.post<{rows: ImportRow[]}>(`${process.env.NEXT_PUBLIC_API_URL}/articles/translation-import/preview`, form, {
        headers: {Authorization: `Bearer ${localStorage.getItem('adminToken')}`}, signal: abort.signal, timeout: 60000,
      });
      setRows(response.data.rows);
      setMessage('Periksa hasil pencocokan dan isi terjemahan sebelum menerapkan impor.');
    } catch (error) {
      setMessage(abort.signal.aborted ? 'Pratinjau dibatalkan.' : axios.isAxiosError(error) ? error.response?.data?.error || 'File belum dapat diunggah. Coba lagi.' : 'File belum dapat dibaca.');
    } finally {setBusy(false); onBusyChange(false); controller.current = null;}
  };
  const apply = async () => {
    if (!ready.length || busy || disabled || errors.length) return;
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); setSaving(true); onBusyChange(true); setProgress(0); setTotal(ready.length);
    let saved = 0, failed = 0, processed = 0;
    try {
      for (const row of ready) {
        if (abort.signal.aborted) break;
        try {
          await axios.patch(`${process.env.NEXT_PUBLIC_API_URL}/articles/${row.id}/translation`, {
            target, ...translationFields(row.values, target), sourceVersion: row.sourceVersion,
          }, {headers: {Authorization: `Bearer ${localStorage.getItem('adminToken')}`}, signal: abort.signal, timeout: 30000});
          saved++;
          setRows(current => current.map(item => item.row === row.row ? {...item, status: 'saved'} : item));
        } catch (error) {
          if (abort.signal.aborted) break;
          failed++;
          const errorMessage = axios.isAxiosError(error) ? error.response?.data?.error || 'Terjemahan gagal disimpan. Muat ulang pratinjau untuk mencoba lagi.' : 'Terjemahan gagal disimpan.';
          setRows(current => current.map(item => item.row === row.row ? {...item, status: 'error', error: errorMessage} : item));
          if (axios.isAxiosError(error) && (!error.response || [401, 403].includes(error.response.status))) break;
        }
        setProgress(++processed);
      }
      setMessage(`${saved} artikel berhasil disimpan, ${failed} gagal.${abort.signal.aborted ? ' Proses dihentikan. Artikel yang sudah tersimpan tetap tersedia.' : failed ? ' Periksa pesan per baris, lalu unggah ulang file untuk pratinjau terbaru.' : ' Terjemahan sudah tersedia pada artikel yang dipublikasikan.'}`);
    } finally {
      try { await onImported(); }
      finally { setBusy(false); setSaving(false); onBusyChange(false); controller.current = null; }
    }
  };

  return <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="Impor terjemahan dari Excel">
    <h2 className="text-lg font-semibold text-gray-900">Upload Terjemahan Artikel dari Excel</h2>
    <p className="mt-2 text-sm text-gray-600">Gunakan sheet <strong>Articles</strong> dengan slug artikel, judul, ringkasan, dan isi terjemahan. Pilih bahasa, unggah file, lalu periksa pratinjau sebelum menyimpan.</p>
    <p className="mt-1 text-sm text-gray-600">File acuan teks website belum berisi artikel. Gunakan workbook artikel yang sudah disiapkan. Maksimal 8 MB dan 500 artikel.</p>
    <div className="mt-4 flex flex-wrap items-end gap-4">
      <label className="block text-sm font-medium">Bahasa impor<select aria-label="Bahasa impor Excel" className="mt-1 block rounded border p-2" value={target} disabled={busy || disabled} onChange={event => {setTarget(event.target.value as TranslationTarget); reset();}}><option value="zh">Mandarin (中文)</option><option value="en">Inggris (EN)</option></select></label>
      <label className="block text-sm font-medium">File Excel<input aria-label="File Excel terjemahan artikel" className="mt-1 block max-w-full text-sm" type="file" accept=".xlsx" disabled={busy || disabled} onChange={event => {setFile(event.target.files?.[0] || null); reset();}} /></label>
      <button className="rounded-lg bg-yellow-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" type="button" disabled={!file || busy || disabled} onClick={preview}>{busy && !saving ? 'Membaca Excel...' : 'Lihat Pratinjau'}</button>
    </div>
    {message && <p className="mt-4 text-sm text-gray-700" role="status">{message}</p>}
    {rows.length > 0 && <>
      <p className="mt-4 text-sm">{ready.length} siap disimpan, {rows.filter(row => row.status === 'unchanged').length} sudah sama, {errors.length} perlu diperbaiki.</p>
      {ready.some(row => row.replacesTranslation) && <p className="mt-2 text-sm font-medium text-amber-800">{ready.filter(row => row.replacesTranslation).length} artikel akan mengganti terjemahan {target === 'zh' ? 'Mandarin' : 'Inggris'} yang sudah terisi. Periksa hasilnya sebelum menerapkan impor.</p>}
      <div className="mt-3 max-h-[32rem] overflow-auto rounded border"><table className="w-full min-w-[640px] text-left text-sm"><thead className="sticky top-0 bg-gray-100"><tr><th className="p-3">Baris</th><th className="p-3">Artikel</th><th className="p-3">Terjemahan</th><th className="p-3">Status</th></tr></thead><tbody>{rows.map(row => <tr key={row.row} className="border-t align-top"><td className="p-3">{row.row}</td><td className="max-w-xs break-words p-3"><p className="font-medium">{row.title}</p><p className="mt-1 text-xs text-gray-500">{row.slug}</p></td><td className="max-w-md break-words p-3" lang={target === 'zh' ? 'zh-Hans' : 'en'}><p className="font-medium">{row.values.title}</p><p className="mt-1">{row.values.excerpt}</p><details className="mt-2"><summary className="cursor-pointer text-yellow-800" lang="id">Lihat isi artikel</summary><p className="mt-2 whitespace-pre-wrap">{stripHtml(row.values.content)}</p></details></td><td className="max-w-xs p-3">{row.status === 'saved' ? 'Tersimpan' : row.status === 'unchanged' ? 'Sudah sama' : row.status === 'ready' ? 'Siap' : <span className="text-red-700">{row.error}</span>}</td></tr>)}</tbody></table></div>
      {errors.length > 0 && !saving && <p role="alert" className="mt-3 text-sm text-red-700">Perbaiki baris yang bermasalah dan unggah ulang file sebelum melanjutkan impor.</p>}
      <button type="button" className="mt-4 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || disabled || !ready.length || errors.length > 0} onClick={apply}>{saving ? `Menyimpan ${progress}/${total}...` : `Terapkan Impor ke ${ready.length} Artikel`}</button>
    </>}
    {busy && <button type="button" className="ml-3 mt-3 rounded border px-3 py-2 text-sm" onClick={() => controller.current?.abort()}>Hentikan</button>}
  </section>;
}
