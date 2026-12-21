'use client';

import { useRef, useState } from 'react';
import axios from 'axios';
import RichTextEditor from '@/components/Shared/RichTextEditor';
import {
  articleTranslation,
  hasText,
  translationFields,
  type TranslationFields,
} from '@/lib/articleTranslation';
import type { TranslationTarget } from '@/lib/languages';

type Props = {
  value: {
    title: string;
    content: string;
    excerpt: string;
  } & TranslationFields;
  onChange: (fields: TranslationFields) => void;
  onBusyChange: (busy: boolean) => void;
  initialMessage?: string;
};

export default function ArticleTranslationEditor({
  value,
  onChange,
  onBusyChange,
  initialMessage,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef(value);
  latest.current = value;
  const generate = async (target: TranslationTarget) => {
    if (busy) return;
    if (!hasText(value.title) || !hasText(value.content)) {
      setMessage('Isi judul dan konten Indonesia terlebih dahulu.');
      return;
    }
    const label = target === 'zh' ? 'Mandarin' : 'Inggris';
    if (
      Object.values(articleTranslation(value, target)).some(hasText) &&
      !confirm(`Ganti terjemahan ${label} di editor dengan draf baru?`)
    )
      return;
    // Keep a snapshot so an async result never silently replaces newer source text.
    setBusy(true);
    onBusyChange(true);
    setMessage('');
    try {
      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/articles/translate`,
        {
          target,
          title: value.title,
          content: value.content,
          excerpt: value.excerpt,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('adminToken')}`,
          },
          timeout: 70000,
        },
      );
      const fields = articleTranslation(response.data, target);
      if (!hasText(fields.title) || !hasText(fields.content))
        throw new Error('Hasil terjemahan tidak lengkap.');
      if (
        JSON.stringify([value.title, value.content, value.excerpt]) !==
        JSON.stringify([
          latest.current.title,
          latest.current.content,
          latest.current.excerpt,
        ])
      ) {
        setMessage(
          'Sumber Indonesia berubah selama penerjemahan. Hasil belum diterapkan; buat ulang dari sumber terbaru.',
        );
        return;
      }
      onChange(translationFields(fields, target));
      setMessage(
        `Draf ${label} selesai. Periksa dan edit, lalu klik Simpan Artikel.`,
      );
    } catch (error) {
      setMessage(
        axios.isAxiosError(error)
          ? error.response?.data?.error ||
              'Layanan terjemahan tidak dapat dihubungi.'
          : 'Hasil terjemahan tidak lengkap. Silakan coba lagi.',
      );
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  };

  return (
    <section
      id="translation"
      className="space-y-5"
      aria-label="Terjemahan artikel"
    >
      <p className="text-sm text-gray-600" role="status">
        {message ||
          initialMessage ||
          'Terjemahan disimpan setelah Anda klik Simpan Artikel. Jika belum lengkap, website menampilkan artikel Indonesia.'}
      </p>
      {(['en', 'zh'] as const).map((target) => {
        const values = articleTranslation(value, target);
        const label =
          target === 'zh' ? 'Mandarin (简体中文)' : 'Inggris (English)';
        const update = (field: 'title' | 'content' | 'excerpt', text: string) =>
          onChange(translationFields({ ...values, [field]: text }, target));
        return (
          <fieldset
            key={target}
            disabled={busy}
            className="space-y-4 rounded-lg border p-4"
            lang={target === 'zh' ? 'zh-Hans' : 'en'}
          >
            <legend className="px-2 font-semibold" lang="id">
              Terjemahan {label} (opsional)
            </legend>
            <button
              lang="id"
              type="button"
              disabled={busy}
              onClick={() => generate(target)}
              className="rounded bg-yellow-600 px-4 py-2 text-white disabled:opacity-50"
            >
              {busy
                ? 'Menerjemahkan...'
                : `Buat Terjemahan ID → ${target.toUpperCase()}`}
            </button>
            <label
              className="block"
              lang="id"
              htmlFor={`translation-title-${target}`}
            >
              Judul {label}
            </label>
            <input
              id={`translation-title-${target}`}
              className="block w-full rounded border p-2"
              value={values.title}
              onChange={(e) => update('title', e.target.value)}
            />
            <label
              className="block"
              lang="id"
              htmlFor={`translation-summary-${target}`}
            >
              Ringkasan {label}
            </label>
            <textarea
              id={`translation-summary-${target}`}
              className="block w-full rounded border p-2"
              value={values.excerpt}
              onChange={(e) => update('excerpt', e.target.value)}
            />
            <div>
              <p className="mb-2" lang="id">
                Isi artikel {label}
              </p>
              <RichTextEditor
                value={values.content}
                onChange={(text) => update('content', text)}
                readOnly={busy}
              />
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}
