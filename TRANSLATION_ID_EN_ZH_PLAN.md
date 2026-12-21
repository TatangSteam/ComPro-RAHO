# Rencana Penambahan Terjemahan Indonesia, Inggris, dan Mandarin

Tanggal: 21 Desember 2026.

Tujuan: menyediakan pilihan ID / EN / 中文 pada website RAHO Premier, mengikuti terjemahan yang sudah ditinjau dalam Excel, melengkapi teks di luar Excel, dan menyediakan terjemahan artikel yang tersimpan serta tampil di seluruh bagian website.

Dokumen ini adalah rencana implementasi. Pemeriksaan dilakukan pada workbook dan source code; konfigurasi layanan yang sedang berjalan dan isi database artikel belum diperiksa.

## 1. Dasar pemeriksaan

Sumber utama: `C:/Users/jovan/Downloads/RAHO_Premier_Website_Translation_Reviewed_ID_EN_ZH.xlsx`.

| Sheet | Baris konten | Kolom |
| --- | ---: | --- |
| 01 Homepage | 67 | Indonesia, English, Mandarin sederhana |
| 02 About and Partnership | 35 | Indonesia, English, Mandarin sederhana |
| 04 Navigation and Footer | 9 | Indonesia, English, Mandarin sederhana |
| Total | 111 | Seluruh kolom EN dan ZH terisi |

Hasil pencocokan dengan kamus website saat ini:

- Ada 104 teks Indonesia unik setelah normalisasi spasi. Baris berulang mempunyai terjemahan EN dan ZH yang konsisten.
- Seluruh 111 baris mempunyai kunci yang cocok dalam kamus website. Pencocokan ini belum membuktikan bahwa setiap teks benar-benar dirender utuh di semua halaman.
- Kamus website memiliki 309 entri. Ada 205 entri di luar 104 kunci Excel yang harus diaudit untuk kebutuhan Mandarin.
- Ada dua terjemahan Inggris yang berbeda dari Excel: `02 About and Partnership!B36` dan `04 Navigation and Footer!B2`. Implementasi mengikuti nilai Excel pada kedua entri tersebut.
- Excel tidak memuat isi artikel lengkap. Artikel harus diambil dari database, bukan dibentuk dari potongan teks halaman.

Kondisi kode saat ini:

- `Language`, tombol bahasa, penyimpanan preferensi, dan pemilihan locale baru mendukung ID dan EN.
- Database artikel baru mempunyai `titleEn`, `contentEn`, dan `excerptEn` sebagai pasangan terjemahan Indonesia.
- Generator, editor, penyimpanan draf, antrean terjemahan, dan API penyimpanan artikel masih khusus Inggris.
- Compose lokal dan produksi mengatur `LT_LOAD_ONLY: en,id`; dukungan Mandarin pada layanan aktif belum diverifikasi.
- Perkiraan waktu baca menggunakan pemisahan kata berdasarkan spasi, sehingga perlu penanganan khusus untuk tulisan Mandarin.

## 2. Aturan bahasa dan konten

| Bahasa | Kode aplikasi | Label pilihan | Locale tanggal | Atribut bahasa halaman |
| --- | --- | --- | --- | --- |
| Indonesia | `id` | ID | `id-ID` | `id` |
| Inggris | `en` | EN | `en-GB` | `en` |
| Mandarin sederhana | `zh` | 中文 | `zh-CN` | `zh-Hans` |

- Gunakan Mandarin sederhana, sesuai kolom `Mandarin (简体中文)` pada Excel.
- Untuk 104 kunci yang tersedia, nilai Excel menjadi acuan terjemahan EN dan ZH. Jangan menerjemahkan ulang nilai yang sudah ditinjau.
- Tambahan teks di luar Excel mengikuti istilah dan gaya Excel. Pisahkan catatan asal terjemahan: Excel atau tambahan baru.
- Pertahankan nama merek, nama orang, nomor kontak, URL, dan data lokasi sesuai sumber. Terjemahkan label serta deskripsi yang memang memerlukan terjemahan.
- Terjemahkan artikel dari naskah Indonesia. Arti, angka, istilah, tautan, dan isi pembahasan mengikuti sumber; jangan menambahkan klaim baru.
- Bahasa antarmuka admin tetap Indonesia, dengan bagian penyuntingan terjemahan Inggris dan Mandarin.

## 3. Tahap A — Pemetaan dan penyelarasan Excel

1. Bentuk daftar pemetaan dengan lokasi sheet/baris, teks Indonesia, EN, ZH, dan lokasi pemakaian pada komponen.
2. Gunakan normalisasi spasi yang sama dengan `normaliseText`; jangan menghilangkan tanda baca atau membedakan teks hanya berdasarkan terjemahan target.
3. Satukan baris berulang yang identik dan laporkan konflik jika ditemukan pada pembaruan Excel berikutnya.
4. Selaraskan dua entri EN yang berbeda dengan workbook.
5. Masukkan 104 nilai ZH yang sudah ditinjau ke kamus Mandarin.
6. Periksa teks yang dirender sebagai beberapa bagian, seperti judul terpisah, agar hasil keseluruhan tetap mengikuti makna dan urutan Excel.

Hasil tahap ini: pemetaan 111 baris sumber ke 104 kunci, dua koreksi EN, dan kamus dasar Mandarin yang dapat diperiksa kembali terhadap Excel.

## 4. Tahap B — Pilihan bahasa dan kelengkapan teks website

1. Tambahkan `zh` pada tipe bahasa dan konfigurasi bahasa terpusat.
2. Pertahankan `translations.json` sebagai kamus EN; tambahkan `translations.zh.json` untuk Mandarin agar struktur lama tetap mudah ditelusuri.
3. Perluas `translateText` agar memilih kamus dan pola kalimat dinamis berdasarkan bahasa, termasuk pagination, jumlah artikel, menit baca, tombol Maps, dan kontak.
4. Tambahkan pilihan 中文 pada navbar desktop, menu mobile, dan microsite.
5. Simpan pilihan `zh` pada preferensi browser, pulihkan setelah reload, sinkronkan antartab, dan perbarui atribut bahasa halaman.
6. Audit 205 entri kamus di luar Excel dan teks publik lain yang belum terdaftar. Tambahkan EN/ZH jika diperlukan dan pastikan dipanggil melalui `LocalizedText` atau `t`.
7. Cakupan audit: beranda, tentang kami, partnership, lokasi, kontak, microsite, daftar/detail artikel, navbar/footer, formulir, loading, error, empty state, placeholder, label aksesibilitas, dan teks pada canvas.
8. Periksa font untuk karakter Mandarin, pemenggalan baris, ukuran tombol, tampilan mobile, dan pengukuran teks canvas setelah font siap.

Aturan teks belum tersedia: tampilkan sumber Indonesia sebagai fallback dan masukkan ke daftar kekurangan. Fallback bukan tanda bahwa cakupan Mandarin sudah selesai.

Hasil tahap ini: tiga bahasa dapat dipilih dan seluruh teks publik yang termasuk cakupan mempunyai terjemahan yang terpetakan.

## 5. Tahap C — Database dan API artikel Mandarin

1. Tambahkan kolom nullable `titleZh`, `contentZh`, dan `excerptZh` pada model `Article` melalui migrasi tambahan.
2. Perbarui tipe frontend, pembacaan artikel, serta create/update artikel untuk menerima dan mengembalikan ketiga kolom tersebut, baik melalui JSON maupun multipart.
3. Perluas generator artikel dengan target `en` atau `zh`; request lama tanpa target tetap menghasilkan EN.
4. Kembalikan field sesuai bahasa target: `titleEn/contentEn/excerptEn` atau `titleZh/contentZh/excerptZh`.
5. Perluas endpoint penyimpanan terjemahan agar hanya memperbarui field bahasa yang dipilih. Validasi target, isi, batas panjang, autentikasi, dan versi artikel.
6. Pertahankan pemeriksaan konflik sebelum menyimpan draf. Konten Indonesia, bahasa lainnya, slug, gambar, kategori, dan status publikasi harus tetap terjaga.

Hasil tahap ini: terjemahan Mandarin tersimpan di database dan dapat dibaca melalui API, termasuk setelah aplikasi dimuat ulang.

## 6. Tahap D — Layanan terjemahan artikel

1. Periksa kemampuan layanan aktif melalui `GET /languages`: pastikan sumber `id` tersedia dan target `zh` dapat dipakai.
2. Untuk deployment LibreTranslate bawaan, rencanakan penambahan model `zh` di konfigurasi lokal dan produksi, sambil mempertahankan `id,en`. Verifikasi kembali hasil instalasi; perubahan konfigurasi saja belum membuktikan model siap digunakan.
3. Uji permintaan `id -> zh` pada judul, ringkasan, dan isi HTML. LibreTranslate mendokumentasikan pivot otomatis ketika pasangan langsung tidak tersedia; hasil aktual tetap harus diuji pada layanan yang dipakai.
4. Gunakan format `text` untuk judul/ringkasan dan `html` untuk isi artikel. Verifikasi heading, daftar, gambar, dan tautan tetap benar; hasil HTML tetap melewati sanitasi aplikasi.
5. Terapkan istilah dari Excel sebagai acuan peninjauan tambahan dan artikel. Jangan menganggap layanan otomatis sudah mengikuti seluruh istilah Excel tanpa pemeriksaan hasil.
6. Tangani timeout, batas layanan, model yang belum siap, dan hasil kosong dengan pesan yang jelas serta draf yang sudah ada tetap tersedia.
7. Bila model aktif tidak dapat menghasilkan Mandarin yang layak, catat kebutuhan konfigurasi/provider yang mendukung ID–ZH sebelum memproses seluruh artikel.

Referensi layanan:

- [Daftar model dan perilaku pivot LibreTranslate](https://docs.libretranslate.com/guides/supported_languages/).
- [Pemeriksaan bahasa dan target melalui /languages](https://docs.libretranslate.com/api/operations/languages/).
- [Parameter terjemahan teks dan HTML](https://docs.libretranslate.com/api/operations/translate/).

Hasil tahap ini: satu artikel contoh berhasil diterjemahkan, diperiksa, disimpan, dan dibaca kembali melalui API.

## 7. Tahap E — Editor admin dan pemrosesan artikel

1. Tambahkan bagian Inggris dan Mandarin pada halaman buat/edit artikel, masing-masing berisi judul, ringkasan, dan editor isi.
2. Sediakan pilihan target bahasa pada daftar artikel beserta status kelengkapan per bahasa: belum lengkap, draf tersedia, atau lengkap tersimpan.
3. Sediakan tindakan membuat draf per artikel, membuat semua draf yang belum lengkap untuk bahasa terpilih, membuka draf untuk diperiksa, dan menyimpan draf yang sudah diperiksa.
4. Simpan draf dengan kunci gabungan artikel + target bahasa agar draf EN dan ZH tidak saling menimpa. Draf EN lama harus tetap terbaca sebagai EN saat format penyimpanan diperbarui.
5. Pertahankan terjemahan manual yang sudah terisi saat melengkapi artikel. Penggantian seluruh terjemahan harus merupakan tindakan yang jelas di editor.
6. Pertahankan progres, pembatalan, laporan kegagalan, dan kemampuan mengulang artikel gagal tanpa memproses ulang artikel yang sudah lengkap.
7. Tangani konflik dua bahasa secara eksplisit: penyimpanan EN mengubah `updatedAt` dan dapat membuat versi draf ZH lama. Jangan menghapus draf bahasa lain secara diam-diam; muat versi terbaru dan verifikasi sumber Indonesia serta field target sebelum melanjutkan penyimpanan. Jika sumber berubah, draf perlu diperiksa/dibuat ulang.
8. Draf tetap menggunakan penyimpanan sementara per tab seperti alur saat ini. Tampilkan instruksi simpan sebelum menutup tab; hanya terjemahan yang sudah disimpan di database yang digunakan di website publik.

Hasil tahap ini: admin dapat membuat, mengoreksi, dan menyimpan terjemahan EN serta ZH untuk artikel lama maupun baru.

## 8. Tahap F — Terjemahan artikel di website publik

1. Perluas pemilihan artikel berdasarkan bahasa agar `zh` membaca field ZH, bukan melewati cabang EN yang sekarang berlaku untuk semua bahasa non-ID.
2. Gunakan pemilih bahasa artikel yang sama untuk kartu, halaman detail, artikel terkait, carousel beranda, kisah pasien, dan bagian beranda lain yang memakai artikel.
3. Judul dan isi target harus tersedia sebelum menampilkan versi terjemahan. Jika belum tersedia, tampilkan satu versi Indonesia yang utuh dengan keterangan dalam bahasa pilihan agar tidak mencampur judul Mandarin dengan isi Indonesia.
4. Jika judul/isi Mandarin tersedia tetapi ringkasan kosong, buat cuplikan dari isi Mandarin. Status kelengkapan admin tetap menunjukkan ringkasan perlu dilengkapi bila artikel Indonesia mempunyai ringkasan.
5. Format tanggal mengikuti locale. Sesuaikan perhitungan waktu baca untuk teks Mandarin yang tidak memisahkan setiap kata dengan spasi; tetapkan dan uji aturan estimasinya.
6. Pastikan kategori, pagination, label baca selengkapnya, label aksesibilitas, dan pesan fallback juga mengikuti bahasa pilihan.
7. Pastikan pergantian bahasa tidak mengubah kategori atau slug artikel dan terjemahan yang baru disimpan tampil setelah pemuatan data terbaru.

Batas metadata: pilihan bahasa saat ini disimpan di browser, sedangkan metadata server dibuat sebelum preferensi itu dibaca. Peluncuran ini mencakup tampilan website dan artikel; belum menjanjikan URL, metadata berbagi, atau indeks pencarian terpisah untuk Mandarin. Lokalisasi SEO penuh memerlukan tahap tersendiri untuk bahasa pada URL atau request, metadata server, canonical/hreflang, dan sitemap. JSON-LD yang mengikuti artikel pada halaman perlu memakai bahasa konten yang benar-benar ditampilkan.

Hasil tahap ini: versi Mandarin artikel tampil konsisten di seluruh permukaan publik yang menggunakan artikel.

## 9. Tahap G — Mengisi artikel yang sudah ada

1. Inventaris artikel dari database: ID/slug, kategori, status publikasi, dan kelengkapan EN/ZH. Jumlah artikel belum diketahui dari pemeriksaan source code ini.
2. Dahulukan artikel yang sudah dipublikasikan, termasuk kategori kesehatan, teknologi/tindakan medis, dan kisah pasien; lanjutkan artikel berstatus draf.
3. Buat draf Mandarin dari naskah Indonesia, tinjau istilah dan maknanya, lalu simpan. Lengkapi EN yang masih kurang tanpa mengganti hasil manual yang sudah lengkap.
4. Verifikasi artikel tersimpan dari halaman publik pada bahasa terkait.
5. Buat laporan jumlah artikel lengkap, belum lengkap, gagal diproses, dan perlu pemeriksaan ulang per bahasa.

Penambahan tombol terjemahan saja belum memenuhi pekerjaan ini. Pengisian artikel lama dan verifikasi hasil tersimpan termasuk dalam cakupan implementasi.

## 10. Tahap H — Pengujian dan deployment

Pemeriksaan utama:

- Nilai EN/ZH untuk 104 kunci sesuai Excel, termasuk dua koreksi EN dan pemakaian teks yang terpisah pada komponen.
- Tiga bahasa tetap terpilih setelah navigasi, reload, dan sinkronisasi antartab; menu mobile dan microsite berfungsi.
- Teks tambahan, pola dinamis, tanggal, font Mandarin, canvas, dan ringkasan artikel tampil benar.
- Migrasi menambah kolom Mandarin tanpa merusak data lama; API lama untuk EN tetap bekerja.
- Membuat dan menyimpan draf ZH hanya mengubah field ZH. Uji juga arah sebaliknya untuk EN.
- Uji kelengkapan per bahasa, draf terpisah, draf EN lama, isi HTML, sumber berubah, konflik setelah penyimpanan bahasa lain, layanan gagal, dan batch dibatalkan.
- Seluruh lokasi artikel memakai versi bahasa yang sama dan mempunyai fallback yang utuh.

Perintah verifikasi yang dipakai setelah implementasi:

```text
frontend: npm run check:i18n
frontend: npm run check:translations
frontend: npm run check:editor
frontend: npx tsc --noEmit
frontend: npm run build
backend:  npm run check:translation-save
backend:  npm run build
```

Perluas pemeriksaan yang ada untuk kasus ZH dan target bahasa; tambahkan pemeriksaan generator bila belum tercakup. Lakukan pemeriksaan integrasi dengan database dan layanan terjemahan serta pemeriksaan visual desktop/mobile.

Urutan deployment: siapkan model terjemahan dan pastikan sehat, cadangkan database, jalankan migrasi tambahan, deploy backend, deploy frontend, lalu uji artikel contoh sebelum menjalankan pengisian artikel lama secara menyeluruh. Siapkan versi aplikasi sebelumnya untuk pemulihan bila pemeriksaan deployment gagal; jangan menghapus kolom/data terjemahan ketika mengembalikan versi aplikasi.

## 11. Peta berkas implementasi

| Bagian | Berkas/area utama |
| --- | --- |
| Kamus EN dan Mandarin | `frontend/src/lib/translations.json`, rencana `frontend/src/lib/translations.zh.json` |
| Pemilihan bahasa dan artikel | `frontend/src/lib/i18n.ts`, `frontend/src/components/LanguageProvider.tsx` |
| Tipe, kelengkapan, dan draf | `frontend/src/types/index.ts`, `frontend/src/lib/articleTranslation.ts`, `frontend/src/lib/translationDrafts.ts` |
| Editor dan daftar admin | `frontend/src/app/admin/articles/` |
| Tampilan artikel dan beranda | `frontend/src/components/artikel/`, `frontend/src/components/home/` |
| Cuplikan dan waktu baca | `frontend/src/lib/articleMeta.ts` |
| Font, navbar, dan canvas | `frontend/src/app/globals.css`, komponen layout dan canvas terkait |
| Model dan migrasi | `backend/prisma/schema.prisma`, migrasi tambahan dalam `backend/prisma/migrations/` |
| API artikel dan terjemahan | `backend/src/controllers/articleController.ts`, `articleTranslationController.ts`, `translationController.ts`, `backend/src/routes/articles.ts` |
| Konfigurasi mesin | `docker-compose.yml`, `docker-compose.prod.yml`, `backend/.env.translation.example` |
| Pemeriksaan dan panduan | skrip pemeriksaan frontend/backend, `ARTICLE_TRANSLATION.md` |

## 12. Kriteria selesai

- Pengunjung dapat memilih ID, EN, dan 中文 pada desktop/mobile serta microsite.
- Semua teks dalam Excel mengikuti terjemahan yang sudah ditinjau; teks publik tambahan mempunyai EN/ZH yang konsisten.
- Admin dapat membuat, mengedit, dan menyimpan judul, ringkasan, serta isi artikel Mandarin.
- Artikel lama telah diproses dan diverifikasi, dengan laporan jumlah aktual dan sisa pekerjaan bila ada; kegagalan tidak dianggap selesai.
- Artikel baru dapat mengikuti alur tiga bahasa yang sama.
- Data Indonesia dan EN yang sudah ada tetap terjaga, dan terjemahan yang tersimpan tampil konsisten di website publik.
- Pemeriksaan kode, integrasi, build, dan visual yang relevan lulus sebelum hasil dinyatakan siap deploy.

## 13. Hasil pelaksanaan lokal — 21 Desember 2026

- Pilihan ID / EN / 中文, kamus Mandarin, penyelarasan seluruh 111 baris Excel, dan tambahan teks publik telah diimplementasikan.
- Database lokal dicadangkan ke `temp/company-profile-before-zh.dump` sebelum migrasi tambahan EN/ZH diterapkan.
- Ditemukan 16 artikel lokal terpublikasi. Seluruh judul, ringkasan, dan isi EN/ZH telah diterjemahkan, diperiksa terhadap sumber, dan disimpan: EN 16/16 lengkap, ZH 16/16 lengkap.
- Pemeriksaan sebelum/sesudah memastikan konten Indonesia, slug, gambar, penulis, kategori, tanggal pembuatan, dan status publikasi tetap terjaga. Pengulangan importer menghasilkan nol pembaruan.
- Model id/en/zh telah dimuat pada mesin lokal. Permintaan generator artikel melalui API terautentikasi berhasil menghasilkan Mandarin dan mempertahankan struktur HTML.
- Pemeriksaan regresi mencakup kamus, semua permukaan artikel, preferensi browser, draf dua bahasa, konflik sumber/target, editor tiga bahasa, dan pemulihan kegagalan. Build frontend/backend berhasil.
- Panduan operasi, migrasi, impor terjemahan yang sumbernya cocok, dan deployment tersedia di `ARTICLE_TRANSLATION.md`.
- Pemeriksaan visual interaktif belum dapat dijalankan karena koneksi Computer Use native pipe tidak tersedia. Deployment ke hosting produksi belum dilakukan; jumlah dan kecocokan sumber artikel produksi harus diperiksa di server tujuan.
