# Panduan Agen

Dokumen ini untuk sesi berikutnya yang mengerjakan project ini.

## Ringkasan singkat
Apps Script + satu spreadsheet: `Kode.js` (server), `Index.html` (web app), `memory.md` (skema & keputusan).
Baca `memory.md` dulu sebelum mengubah apa pun.

## Aturan kerja
- Semua posisi kolom, baris awal data, dan nama sheet didefinisikan di bagian `KONFIGURASI` pada
  `Kode.js` (`SHEET_PERMINTAAN`, `BARIS_AWAL_DATA`, `KOLOM`, `KOLOM_AKHIR`, `STATUS_KONTEN`).
  Jangan menulis indeks kolom langsung di fungsi atau di HTML — ubah konstanta itu.
- Kontrak data server → halaman: `{ ok, items: [...] }` dengan field
  `nama, tenggat, daysLeft, referensiProduk, referensiKonten, konsep, jumlah, status, lokasi,
  peminta, handleBy, handledAt, processingAt, successAt, urgent, berulang, baris, komentar`.
  `referensiProduk`/`referensiKonten` = array tautan dari kolom C.
  `komentar` = array `{ waktu, konten, isi, induk }` dari kolom P (`bacaKomentarSel`).
  Komentar hanya dicatat lewat `catatKomentar(baris, contentId, isi)` (server memeriksa
  status `Sudah`, konten ada di `dataKonten` dan milik `request_id` baris itu) untuk
  permintaan yang kontennya sudah terdaftar. Balasan dicatat lewat
  `balasKomentar(baris, indeks, isi)`; `induk` = indeks komentar yang dibalas (`""` untuk
  komentar utama). Format sel P: `[waktu | konten | isi],...` atau
  `[waktu | konten | isi | induk]` dengan escape; jangan menimpa sel P dari `ubahPermintaan`.
  `handledAt`/`processingAt`/`successAt` = `null` atau `{ teks: "dd/MM/yyyy HH:mm", ms }`.
  Jika menambah kolom, ubah `KOLOM`, `getPermintaan`, lalu `renderItem`/`isiRincian`
  di `Index.html`.
- Baris dianggap data sah hanya jika kolom A (nama produk) terisi.
- Kolom O `request_id` adalah UUID tetap. `siapkanIndeksDanSheetKonten()` melakukan backfill ID lama,
  menyiapkan sheet `dataKonten`, dan membuat baris untuk konten permintaan lama yang sudah berstatus
  Proses/Sudah serta memiliki waktu Proses. Transisi baru ke Proses membuat satu baris per konten.
  Progres parsial dicatat per baris konten; penyelesaian semua konten memerlukan lokasi HDD dan
  mengalihkan status master menjadi Sudah. Aktivitas rampung per konten dirender dari sheet ini.
- `dataKonten` hanya 8 kolom (`HEADER_KONTEN`): identitas dan status konten. Performa harian
  ada di sheet `dataHarian` (`HEADER_HARIAN`): `tanggal, content_id, request_id, lead, paid,
  biaya, dicatat_at`; satu baris = satu konten pada satu tanggal, angkanya **tambahan hari
  itu**. `bacaKontenPerPermintaan()` mengirim
  `{ id, nama, status, petugas, mulai, selesai, lead, paid, biaya, tayang, terakhir, harian,
  lokasi }` per baris; `lead/paid/biaya` = jumlah seluruh baris harian, `tayang` = tanggal
  catatan paling awal, `terakhir` = tanggal catatan paling akhir, dan `harian` = rincian
  `{ tanggal, lead, paid, biaya }` per tanggal. Sheet
  harian hanya dibaca saat `getPermintaan("semua")`; daftar aktif/selesai tidak membacanya.
  `catatHarianKonten(contentId, tanggal, lead, paid, biaya)` **menambahkan** angka ke baris
  (`content_id`, `tanggal`) yang sudah ada di `dataHarian`, atau membuat baris baru bila
  tanggal itu belum tercatat. Baris harian tidak pernah ditimpa/dihapus, jadi total konten
  adalah akumulasi perjalanan.
  CPA tidak disimpan; klien menghitung **CPA lead** = `biaya / lead` (acuan klasifikasi) dan
  CPA paid = `biaya / paid` (informasi tambahan). Batasan di klien **dan** server:
  bilangan bulat ≥ 0, total paid kumulatif ≤ total lead, tanggal catatan ≥ `processing_at`
  konten dan ≤ hari ini. Lama catatan = `terakhir` − `tayang` (tanggal catatan paling awal
  sampai paling akhir, bukan sampai hari ini), dihitung klien (`rentangCatatan`) dan tidak
  disimpan. Klasifikasi sepenuhnya di klien dan dihitung per **produk**
  (`produkKlasifikasi`): lead/paid/biaya dijumlahkan dari seluruh baris konten produk itu,
  lama catatan = rentang terlebar dari konten-kontennya (catatan paling awal sampai paling
  akhir). CPA yang dinilai adalah CPA lead (biaya per lead), bukan CPA paid. Penilaian ketat
  — Winning banget =
  CPA <50rb + leads >400 + >1 bulan; Agak winning = CPA 50-55rb + leads 200-400 + 1 bulan;
  Under winning = CPA 55-59rb + leads 150-200 + 2 minggu. Bila 2 dari 3 acuan terpenuhi dan
  yang gagal CPA/leads, produk dicek **sekali** ke tingkat di bawahnya; gagal di situ =
  **Anggeran** (tidak turun dua tingkat). Bila yang gagal hanya rentang catatan, arahnya yang
  menentukan: lebih cepat dari batas tingkat itu (`BATAS_WAKTU_TINGKAT`) naik satu tingkat
  (maks Winning banget), lebih lambat = **Anggeran**. Aturan arah ini hanya untuk dimensi
  waktu. Data belum lengkap = **Belum dinilai**.
- Kolom C menyimpan dua kelompok tautan dalam satu sel: `produk: [url],[url]; konten: [url]`
  (array bertanda, tetap 1 kolom). Server menulisnya lewat `formatReferensiSel()` dan membacanya
  lewat `bacaReferensiSel()`; data lama berupa URL biasa dibaca sebagai referensi produk.
  Form menampilkan dua daftar input (produk wajib diisi bila ada, konten opsional); tombol
  `+ Tambah tautan referensi produk/konten` menambah input. Referensi hanya dirender sebagai
  tautan bila diawali `http://` atau `https://`.
- Status konten: `Belum`, `Proses`, `Sudah` (`rapikanStatus` menyamakan kapitalisasi).
- Kolom N `isUrgent` hanya berisi boolean (`bacaBoolean` menerima `true`/`TRUE`/`ya`/`1`/`v`).
  Permintaan urgent boleh tanpa tenggat (sel B kosong), selalu diurutkan paling atas oleh
  `getPermintaan`, dan wajib menampilkan badge **Dahulukan** di daftar, grid, dan sidebar.
  Jangan menambahkan kewajiban tenggat untuk item urgent, baik di klien maupun server.
- `berulang` dihitung di `getPermintaan` (jangan di klien): nama produk sama setelah
  `trim().toLowerCase()`, `created_at` (I) paling awal = permintaan pertama, item yang
  lebih baru = `true`. Tampilkan badge **R** di pojok area data: `.badge.ulang` di baris
  daftar, `.card-ulang` + kelas `is-ulang` di kartu grid, dan `#drawerUlang` di sidebar.
  Server juga mengirim `pernahDibuat` (created_at paling awal) dan `kembaliDiminta`
  (created_at berikutnya) dalam bentuk `{ teks, ms }` untuk baris pelacakan aktivitas
  `Sudah pernah dibuat` / `Kembali diminta untuk dibuat` (`daftarAktivitas`).
- Gerbang duplikat form **Produk baru** ada di klien: `cariPermintaanKembar()` (nama **mirip**
  via `kemiripanNama`/`diceBigram` dengan `AMBANG_MIRIP` 0,66, tautan produk via `kunciReferensi`/`adaTautanSama`)
  memunculkan `#overlayDuplikat` berisi kartu
  permintaan lama, dengan pilihan **Batalkan permintaan** atau **Produk ini berbeda**.
  Pilihan berbeda wajib mengisi link referensi; link yang sama = produk sama (permintaan
  dibatalkan), link berbeda = lanjut `kirimPermintaan(data)`. Jangan memindahkan cek ini ke
  `tambahPermintaan`, karena mode **Produk yang sudah ada** memang boleh mengulang produk.
- Border jenis permintaan: biasa abu bawaan, berulang `#d9a530` (`is-ulang`), urgent
  `#b00020` (`is-urgent`). Urgent selalu menimpa berulang. Jangan memakai `className =`
  untuk kelas tambahan baris — pakai `classList.add` agar `is-ulang`/`is-urgent` tidak
  terhapus saat menandai `is-done`.
- Petugas pengerjaan (kolom J `handle_by`) hanya `Farhan`/`Arga` (`PETUGAS_TETAP`).
  Status `Belum` tidak boleh diubah sebelum J terisi — aturan ada di `ubahStatus` dan
  di menu bersama `isiMenuAksi` pada `Index.html` (dipakai dropdown panah di daftar
  maupun chip status di sidebar rincian; jangan menduplikasi aturan di tempat lain).
- Waktu pelacakan K/L/M hanya ditulis server: `tetapkanPetugas` → K, `ubahStatus` →
  `catatWaktu` → L/M. Jangan mengirim/menulis waktu dari klien, dan jangan memakai
  kolom I (`created_at`) di sidebar rincian.
- Edit & hapus permintaan hanya dari dua ikon di kepala sidebar rincian (`#editDrawer`,
  `#hapusDrawer`), bukan dari baris/kartu. `ubahPermintaan(data)` menulis **hanya**
  A–E, H, dan N (nama, tenggat, referensi, konsep, jumlah, peminta, urgent); F (status),
  G (lokasi), I–M (created_at, petugas, waktu) tidak boleh ikut ditimpa karena punya
  alur sendiri. `hapusPermintaan(baris)` menghapus satu baris utuh lewat `deleteRow`.
  Keduanya menolak baris yang kolom A-nya kosong. Tenggat lama boleh dipertahankan walau
  sudah < H+2 (bandingkan dengan sel B sekarang); tanggal yang diubah tetap wajib H+2.
  Setelah sukses klien memanggil `load()`; hapus juga memanggil `tutupRincian()`.
- Gaya visual: minimalis monokrom. Tambahan UI harus tetap memakai variabel CSS yang ada
  (`--ink`, `--muted`, `--line`, dst), tanpa library atau font eksternal.
- Halaman **Performa** (`#performa`) bukan halaman terpisah: `#headerDaftar` dan `#app`
  disembunyikan, isinya dihitung klien dari `dataPerforma()` (cache `getPermintaan("semua")`)
  lewat `ringkasanPerforma()`.
  Jangan menambah fungsi server khusus chart; cukup jaga `status`, `handleBy`, dan `jumlah`
  tetap ada di kontrak data. Filter petugas memakai nilai `none` untuk kolom J kosong.
- Penyaringan status **wajib di server**: `getPermintaan("aktif")` (Belum/Proses) untuk
  daftar utama, `getPermintaan("selesai")` untuk tombol ikon checklist `#openSelesai`,
  `getPermintaan("semua")` hanya untuk performa. Jangan memuat seluruh item selesai untuk
  daftar utama — data bisa ribuan. Respons tetap membawa `produk` (nama unik seluruh data)
  untuk dropdown produk lama. Badge `berulang`/riwayat dihitung sebelum penyaringan.
  Filter **Pemohon** memakai `PEMOHON`/`PEMINTA_TETAP`; nilai `__lain__` = di luar daftar.
- Pagination daftar dikerjakan di klien: `gambarDaftar()` memotong hasil filter dengan
  `perHalaman` (20/50/100, default 20) dan `buatPager()` merender kontrol halaman. Jangan
  menambah parameter offset/limit ke `getPermintaan`; penyaringan status sudah di server.
  `halamanAktif` wajib direset ke 1 saat pencarian, filter, atau mode berubah, dan pilihan
  ukuran halaman harus memakai `window.confirm` peringatan performa (batal = nilai kembali).
  Rata-rata waktu pengerjaan = rata-rata selisih L (`processingAt`) ke M (`successAt`)
  item Sudah; line tracker memakai qty semua status, dan rincian produk hanya di popup
  hover tracker (dipisah Sudah dan Belum/Proses), bukan daftar gamblang.
  Di bawah `hr.perf-divider` ada tab `#tabPetugas` dan `#tabKonten`; tab kedua menyatukan
  daftar konten expandable (`renderKontenPerforma()` ke `#performaKonten`) dan klasifikasi
  produk (`renderKlasifikasiPerforma()` ke `#performaKlasifikasi`) sebagai dua bagian berurutan
  di dalam `#panelKonten`. Grafik di `#performaIsi` berganti antara pie `.perf-pie` per petugas
  dan top 5 `.perf-top` per konten. Rincian petugas dirender ke `#performaDetail`.
  Perpindahan tab memakai `pindahTabPerforma()` (kelas `masuk-*`/`keluar-*`,
  `.perf-panels.is-geser` 280ms, arah dari urutan `TAB_PERFORMA`) dan memanggil
  `renderGrafikPerforma(semuaKonten())`. Kelompok produk memakai `item.berulang` dari server (jangan
  menghitung ulang di klien) dan status buka grup disimpan di `grupKontenBuka`.
  Jangan memberi `overflow: hidden` permanen pada `.perf-panels` — popup `.perf-tip` akan
  terpotong.
- Animasi: pakai keyframes yang sudah ada (`naik-muncul`, `pop-muncul`, `modal-muncul`,
  `halaman-muncul`) dan helper `tutupBeranimasi()`/`bukaSegera()` untuk elemen ber-`hidden`.
  Jangan menyetel `hidden = true` langsung pada elemen yang dianimasikan.

## Jangan
- **Jangan menjalankan `clasp push` dan jangan membuat/mengubah deployment** (`clasp deploy`,
  `clasp create-deployment`, `clasp undeploy`, atau tombol Deploy di editor). Push & deploy
  adalah wewenang pengguna; agen hanya mengubah file di folder ini dan memverifikasi sintaks.
  Jangan pula memanggil perintah clasp lain yang menyentuh proyek remote (mis. `clasp pull`
  yang menimpa file lokal). Kalau perlu memeriksa perilaku remote, minta pengguna melakukannya.
- Jangan menaruh API key / ID spreadsheet tambahan di `Index.html`.
- Jangan mengubah logika validasi H+2 (`onEdit`) kecuali diminta; kolom targetnya B.
- Jangan menambah dependensi, build step, atau framework ke project ini.

## Verifikasi
Tidak ada linter/build di repo. Shell bash + `node` tersedia, jadi script inline di
`Index.html` bisa diekstrak (`awk` antara `<script>` dan `</script>`) lalu dicek dengan
`node --check`. Verifikasi yang bisa dilakukan:
1. Baca ulang file hasil edit dan cocokkan indeks kolom dengan `memory.md`.
2. Minta pengguna menjalankan `clasp push` + membuka URL deployment web app
   (Deploy → New deployment → Web app) dan melaporkan hasilnya.

## Saat mengubah skema sheet
Perbarui tiga tempat secara bersamaan: konstanta di `Kode.js`, tabel skema di `memory.md`,
dan `renderItem`/`isiRincian` + CSS di `Index.html` bila label baru perlu ditampilkan.
Sidebar rincian punya dua area: `areaInformasiDasar()` (A–J kecuali I, plus prioritas N)
dan `areaPelacakan()` (tabel Aktivitas/Keterangan/Waktu dari `daftarAktivitas()`).
`areaPelacakan()` juga memuat tombol **Catat komentar/revisi** (hanya bila status `Sudah`
dan `item.konten` ada) dan, setelah ada komentar, dua tab geser `.drawer-tabs`
(Pelacakan aktivitas / Komentar) dengan state `tabDrawerAktif` yang direset di
`bukaRincian()`. Modal `#overlayKomentar` dua tahap dengan flip seperti modal tambah. Tab Komentar
mengelompokkan komentar per konten (`kelompokKomentar()`) dengan titik tracker di kiri;
tiap komentar punya ikon pensil (`#overlayKomentarEdit` -> `ubahKomentar(baris, indeks, isi)`),
panah balas di tengah (`#overlayBalasKomentar` -> `balasKomentar(baris, indeks, isi)`),
dan tong sampah (`#overlayHapusKomentar` -> `hapusKomentar(baris, indeks)`) di kiri waktu.
Balasan tampil menjorok di bawah komentar induk memakai pohon `indukSahKomentar()` dan
tanda panah menurun berbelok ke kanan yang batang vertikalnya memanjang hampir menyentuh
komentar induk (`.komentar-panah::before`, dipotong `overflow: hidden` pada
`.komentar-balasan`; balasan seinduk saling bertumpukan). Tidak ada garis pemisah
antarkomentar (`border-top`/`border-bottom` bawaan `ul`/`li` direset di `.komentar-*`),
hanya border kartu `.komentar-grup` yang dipertahankan. Menghapus komentar ikut menghapus seluruh
balasannya (server menyesuaikan indeks `induk` entri lain). Indeks adalah urutan entri di
array kolom P; jangan menambah/menghapus lewat fungsi lain.

Halaman **Komentar** (`section#komentar`) dibuka lewat tombol ikon `#openKomentar` di
`.top-actions` (antara `#openSelesai` dan `#openPerforma`). Data dari
`getPermintaan("komentar")` (permintaan berkomentar + permintaan `Sudah` yang punya konten)
disimpan di `cacheDaftar.komentar`; `renderHalamanKomentar()` mengelompokkan per produk
(`.komentar-produk`) dan memakai ulang `buatDaftarKomentar(item)` untuk isi per konten.
Tombol kanan `#catatKomentarHalaman` ("Catat komentar/revisi", `.btn-outline` sama dengan
`+ Buat permintaan`) membuka `#overlayKomentar` dengan tahap tambahan
`#komentarTahapPermintaan` (pilih produk -> konten -> isi). Pilihan produk tahap awal
memakai dropdown kustom bergaya sama dengan form permintaan (`#komentarPilihProduk`,
tombol `#komentarPilihProdukBtn`, panel `#komentarPilihProdukPop` dengan pencarian
`#komentarCariProduk`, daftar `#komentarPilihProdukOpsi`, nilai di hidden input
`#komentarPilihPermintaan`), bukan `<select>` native, dan hanya memuat permintaan
berstatus `Sudah` yang kontennya ada di `dataKonten` (`bolehKomentar`). Jangan menduplikasi modal
edit/balas/hapus; semuanya memakai fungsi yang sama dengan sidebar.
Kolom N (`isUrgent`) cukup ditampilkan sebagai badge **Dahulukan**, bukan teks biasa.

Modal tambah permintaan punya dua tahap di dalam `#modalFlip` (`#stepPilih` dan `#form`);
perpindahannya lewat `tampilkanTahap(tahap, arah)` dengan animasi `balik-masuk`/
`balik-kembali` untuk isi form **dan** `kartu-masuk`/`kartu-kembali` pada `.modal`
(kartu modal ikut berputar; `perspective` ada di `.overlay`). Jangan menampilkan `#form`
langsung dari tombol **+ Buat permintaan**.

Pilihan produk lama memakai dropdown kustom (`#pilihProduk`), bukan `<select>` native:
tombol `#pilihProdukBtn`, panel `#pilihProdukPop` dengan pencarian `#cariProduk`, daftar
`#pilihProdukOpsi`, dan hidden input `#namaLama` sebagai nilai. Jangan mengembalikannya
menjadi `<select>`; jumlah produk bisa panjang sehingga butuh area pencarian.

Sebelum memanggil `tetapkanPetugas`, klien wajib memakai `mintaTetapkanPetugas()`:
bila `urgentBelumTerpilih()` menemukan item urgent lain tanpa petugas, tampilkan
`#overlayUrgent` (Lewati/Lihat). **Lewati** melanjutkan penugasan tertunda; **Lihat**
menggambar ulang daftar tanpa filter lalu menambahkan `is-kedip` pada `[data-baris]`
target (animasi 3 detik). Jangan memanggil `tetapkanPetugas` langsung dari `isiMenuAksi`.
