# Memori Proyek

## Apa ini
Google Apps Script (dikelola dengan `clasp`) yang terhubung ke satu Google Spreadsheet.
Fungsinya: menampilkan daftar permintaan produk dari sheet ke halaman web sederhana,
plus validasi deadline di sheet.

## Struktur file
- `Kode.js` — seluruh logika server (konfigurasi kolom, `doGet`, `getPermintaan`, `onEdit`, `aktifkanDatePicker`).
- `Index.html` — halaman web app (HTML + CSS + JS inline, tanpa dependensi eksternal).
- `appsscript.json` — manifest, timezone `Asia/Jakarta`, runtime V8.
- `.clasp.json` — `scriptId` project Apps Script, `rootDir` kosong.

## Skema sheet `dataMaster`
Data mulai baris 2. Baris 1 = judul kolom. 1 baris A–H = 1 data utuh.

| Kolom | Isi | Catatan |
|-------|-----|---------|
| A | Nama produk | Baris dengan A kosong tidak ditampilkan |
| B | Tanggal tenggat pengerjaan | Acuan sisa hari (`daysLeft`); divalidasi minimal H+2 |
| C | URL referensi produk | Hanya `http/https` yang dijadikan tautan |
| D | Permintaan konsep khusus | teks bebas |
| E | Jumlah konten yang diinginkan | teks/angka |
| F | Status ketersediaan konten | `Belum`, `Proses`, `Sudah` |
| G | Lokasi penyimpanan konten | teks bebas |
| H | Nama peminta (ads) | Ditampilkan sebagai badge di sebelah nama produk |
| I | `created_at` | Dikirim sebagai `createdAt`; diisi otomatis saat simpan dari form |
| J | `handle_by` | Petugas pengerjaan: hanya `Farhan` atau `Arga`. Wajib terisi sebelum status `Belum` boleh diubah |
| K | `handled_at` | Waktu petugas ditunjuk; diisi otomatis oleh `tetapkanPetugas` |
| L | `processing_at` | Waktu status berubah menjadi `Proses`; diisi otomatis oleh `ubahStatus` |
| M | `success_at` | Waktu status berubah menjadi `Sudah`; diisi otomatis oleh `ubahStatus` |
| N | `isUrgent` | Boolean; `TRUE` = urgent / dibutuhkan segera. Boleh tanpa tenggat dan selalu diurutkan paling atas |
| O | `request_id` | UUID tetap tiap permintaan; diindeks lewat `siapkanIndeksDanSheetKonten()` untuk data lama |

Sheet `dataKonten` menampung satu baris per konten: `content_id`, `request_id`, `nama_konten`,
`status`, `petugas`, `processing_at`, `success_at`, dan `lokasi`. Baris konten dibuat saat
permintaan masuk status **Proses**. Fungsi `siapkanIndeksDanSheetKonten()` mengisi ID pada
permintaan lama dan membuat data konten untuk permintaan lama berstatus Proses/Sudah yang
memiliki waktu `processing_at`. Dari modal daftar konten, petugas dapat mencatat progres
sebagian: konten terpilih ditandai Sudah, dengan lokasi HDD atau label `Sebagian rampung`.
Jika pilihan mencakup semua konten, konfirmasi penyelesaian meminta lokasi HDD dan mengubah
status master ke Sudah. Waktu rampung per konten tampil dalam pelacakan aktivitas.

Pemetaan kolom ada di konstanta `KOLOM` (1 = A) di `Kode.js`, bukan di HTML.
Nama sheet ada di konstanta `SHEET_PERMINTAAN` dan dipakai oleh `getPermintaan`,
`onEdit`, dan `aktifkanDatePicker`.

## Perilaku saat ini
- Pada sidebar rincian, chip **Jumlah** dapat diklik untuk membuka modal daftar nama konten.
  Nama dibentuk dari tanggal `processingAt` (kolom L) dalam format `ddMMyy`, singkatan petugas
  maksimal 4 karakter (`Farhan` → `frhn`, `Arga` → `arga`), nama produk, dan urutan `C1` sampai
  jumlah konten. Bila petugas belum ditetapkan, waktu Proses
  belum ada, atau jumlah tidak terbaca, modal menampilkan “Belum ada satupun konten direncanakan untuk dibuat”.
- `getPermintaan(mode)` mengembalikan `{ ok, items: [...], produk: [nama unik] }`.
  `mode` = `"aktif"` (default, status bukan `Sudah`), `"selesai"` (hanya `Sudah`), atau
  `"semua"` (seluruh status, khusus halaman performa). Penyaringan dilakukan setelah
  `berulang`/riwayat dihitung dari seluruh baris, jadi badge tidak berubah. `produk` =
  nama unik seluruh data untuk dropdown produk lama (tanpa data utuh).
  Item berisi `{ nama, tenggat, daysLeft, referensi, konsep, jumlah, status, lokasi, peminta, createdAt, handleBy, handledAt, processingAt, successAt, urgent, berulang, pernahDibuat, kembaliDiminta, baris }`.
  `berulang` = `true` bila ada baris lain dengan nama produk sama (tanpa beda besar/kecil
  huruf) yang `created_at`-nya lebih awal; dipakai untuk badge **R** (lihat di bawah).
  `baris` = nomor baris asli di sheet, praktis untuk mencocokkan item dengan baris spreadsheet.
  `handledAt`/`processingAt`/`successAt` berasal dari K/L/M dan dibaca `keWaktu()`:
  nilainya `null` bila sel kosong, atau `{ teks: "dd/MM/yyyy HH:mm", ms: <epoch> }`
  (`ms` bisa `null` bila sel berisi teks yang tak terbaca sebagai tanggal).
- Hanya baris yang kolom A-nya terisi yang dikirim.
- `daysLeft` = selisih hari (zona waktu spreadsheet) menuju tenggat. Sel B dibaca lewat
  `keTanggal()`, jadi tanggal asli, teks `dd/MM/yyyy`, teks `yyyy-MM-dd`, maupun teks tanggal
  lain tetap menghasilkan angka sisa hari; `null` hanya bila benar-benar tidak terbaca sebagai tanggal.
- Urutan item: item urgent selalu di atas (termasuk yang tanpa tanggal); setelah itu
  yang punya tanggal di atas, `daysLeft` paling sedikit lebih dulu;
  jika sisa waktu sama (atau keduanya tanpa tanggal), `jumlah` terbanyak lebih dulu.
  Angka jumlah diambil lewat `angkaDariTeks()` (mis. `3 video` → 3, `1.000` → 1000).
- `tenggat` diformat `dd/MM/yyyy` dari sisi server.
- `onEdit` menolak (menghapus + toast) tanggal tenggat sebelum H+2 pada kolom B mulai baris 2.
- `tambahPermintaan(data)` menulis 1 baris baru tepat di bawah data terakhir
  (`max(getLastRow()+1, BARIS_AWAL_DATA)`), mengisi A–H dari form, I = `new Date()`,
  J (`handle_by`) dibiarkan kosong (diisi belakangan lewat aksi cepat), dan N = `isUrgent`.
  Tenggat dari form diterima sebagai teks `dd/mm/yy` atau `dd/mm/yyyy` (`keTanggal`),
  lalu ditulis sebagai tanggal asli dengan format `dd/MM/yyyy`. Bila `urgent` true,
  tenggat boleh kosong (sel B dibiarkan kosong); bila tidak urgent, tenggat wajib.
- Halaman punya tombol **+ Buat permintaan** di kanan judul yang membuka modal dua tahap.
  Tahap pertama memilih **Produk baru** (nama produk diketik) atau **Produk yang sudah
  ada** (pilihan produk memakai dropdown kustom `#pilihProduk`, bukan `<select>` native:
  tombol `#pilihProdukBtn` + panel `#pilihProdukPop` berisi kotak pencarian `#cariProduk`
  dan daftar `#pilihProdukOpsi` dari `daftarProduk()` = nama unik `semuaProduk`
  (kiriman server `produk` dari seluruh data, jadi produk yang sudah selesai tetap ada); nilai
  tersimpan di hidden input `#namaLama`. Tombol **Produk yang sudah ada** nonaktif bila
  belum ada produk tercatat). Perpindahan tahap memakai flip: isi form (`balik-masuk` /
  `balik-kembali`) **dan** kartu modalnya berputar (`.modal.kartu-masuk` /
  `.modal.kartu-kembali`, `@keyframes kartu-balik-*`). Form punya tombol `← Kembali` ke
  tahap pilihan.
  Urutan field: nama produk → konsep khusus → satu baris (tenggat + ceklis **Urgent** di
  tengah + kuantitas konten) → URL referensi → advertiser pemohon. Ceklis urgent berada
  di kolom tengah `.field-row-tiga` (`grid-template-columns: 1fr auto 1fr`, ditumpuk di
  layar ≤520px).
  Tenggat memakai date picker (`<input type="date">`, nilai ISO `yyyy-MM-dd` yang
  sudah dikenali `keTanggal`); kuantitas `<input type="number" min=1 max=6>` dan
  divalidasi juga di server. Status (F) dan lokasi (G) **tidak** ada di form karena
  diisi manual oleh pekerja lain — server menulis `Belum` dan sel G kosong.
  Advertiser pemohon berupa select `rendi/yanca/rama/ari/kiki` + opsi `Lainnya…`
  yang memunculkan input teks bebas.
- Batas H+2 juga berlaku di form: saat modal dibuka, atribut `min` date picker diisi
  `tanggalMinimumLokal()` (hari ini + 2), dan `tambahPermintaan` menolak tenggat sebelum
  `tenggatMinimum()` (H+2 menurut zona waktu spreadsheet) — karena penulisan oleh script
  tidak memicu `onEdit`. Bila ceklis urgent dicentang, date picker dikosongkan +
  dinonaktifkan dan tenggat tidak diwajibkan (klien maupun server).
- Form **Produk baru** punya gerbang duplikat sebelum data dikirim. `cariPermintaanKembar()`
  mencari item lain di `semuaItem` yang nama produknya **mirip** (bukan harus identik) atau
  link referensinya sama (`kunciReferensi`: tanpa protokol/www, query/hash, garis miring
  akhir). Kemiripan nama dihitung `kemiripanNama()` (0..1) setelah `kunciNama()` menormalkan
  huruf kecil + tanda baca jadi spasi: skor 1 bila persis, 0,95 bila semua kata nama pendek
  ada di nama panjang, selain itu `diceBigram()`. Gerbang aktif bila skor ≥ `AMBANG_MIRIP`
  (0,66). Bila ada beberapa kandidat, skor tertinggi menang dan baris paling awal jadi
  penentu seri.
  Pemberitahuan `#overlayDuplikat` (`.duplikat-overlay`, `z-index: 80`, di atas form permintaan
  dan peringatan urgent) menampilkan kartu permintaan lama (`.dup-kartu`, gaya kartu grid tapi
  tidak bisa diklik, plus tautan referensi) dengan dua pilihan: **Batalkan permintaan** (form
  ikut ditutup, Escape juga) dan **Produk ini berbeda**. Pilihan kedua membuka tahap input link
  referensi (`#formDuplikat`) sambil kartu tetap terlihat; link wajib diawali `http(s)`.
  Bila link itu sama dengan link item lama, tahap hasil menampilkan “Produk terdeteksi sudah
  pernah diajukan oleh {pemohon} dengan nama produk {nama}” dan permintaan dibatalkan. Bila
  link berbeda, link itu ditulis ke form lalu `kirimPermintaan(data)` mengirim tanpa cek ulang.
  Mode **Produk yang sudah ada** sengaja tidak melewati gerbang ini karena memang untuk konten
  lanjutan. Pengecekan hanya di klien atas `dataDuplikat()` (= daftar yang termuat + arsip
  selesai bila sudah dimuat; daftar utama tidak memuat `Sudah`), tanpa perubahan di
  `Kode.js`.
- Permintaan berulang: `getPermintaan()` mengelompokkan item per nama produk
  (`nama.toLowerCase()`) dan membandingkan `created_at` (kolom I). Item dengan
  `created_at` paling awal = permintaan pertama; item yang lebih baru diberi
  `berulang = true` dan badge kecil **R** di pojok area datanya — baris daftar
  (`.badge.ulang` sesudah badge Dahulukan), kartu grid (`.card-ulang` di pojok kanan
  atas, kartu dapat kelas `is-ulang`), dan sidebar (`#drawerUlang` di samping judul).
  Bila `created_at` tidak terbaca sebagai tanggal, item dianggap bukan berulang; bila
  dua item punya waktu yang sama persis, keduanya bukan berulang (tidak ada yang lebih baru).
- Riwayat produk bernama sama ikut dikirim untuk pelacakan aktivitas:
  `pernahDibuat` = `created_at` permintaan paling awal (diisi pada item berulang) dan
  `kembaliDiminta` = `created_at` permintaan berikutnya yang lebih baru (diisi pada item
  yang lebih lama). Bentuknya sama dengan waktu K–M: `{ teks, ms }` atau `null`.
  Keduanya dihitung di server dari nilai asli kolom I (`keWaktuDariMs`).
- Badge **Dahulukan** (hitam penuh) tampil untuk item urgent di semua mode: baris daftar
  (`.badge.urgent` di samping nama), kartu grid (`.pill.urgent` menggantikan pill tenggat),
  dan sidebar rincian (`Prioritas` di area Informasi dasar). Teks `dahulukan urgent` ikut
  masuk `teksCari` agar bisa ditemukan lewat pencarian.
- Border pembeda jenis permintaan: biasa = garis abu bawaan (`--line`), berulang = aksen
  kuning `#d9a530` (`li.is-ulang`, `.card.is-ulang`), urgent = aksen merah `#b00020`
  (`li.is-urgent`, `.card.is-urgent`). Bila keduanya berlaku, urgent menang (`.card.is-urgent`
  ditulis setelah `.card.is-ulang`; `li.is-ulang:not(.is-urgent)`). Saat hover kartu,
  border tetap berubah hitam seperti sebelumnya.
- Sebelum petugas ditetapkan (`tetapkanPetugas`), klien memeriksa `urgentBelumTerpilih(item)`:
  bila ada item urgent lain (`urgent`, kolom J kosong, status bukan `Sudah`), penugasan
  ditahan (`tugasTertunda`) dan muncul `#overlayUrgent` (`.urgent-overlay`, `z-index: 70`)
  berisi pesan **"Eits, tampaknya ada permintaan konten dengan tenggat urgent belum
  terpilih. lihat produk tersebut?"** dengan tombol **Lewati** dan **Lihat**.
  **Lewati** menutup peringatan lalu melanjutkan penugasan produk yang tadi dipilih;
  **Lihat** mengosongkan pencarian + filter, menggambar ulang daftar, menggulir ke produk
  urgent (`[data-baris]`) dan memberinya kelas `is-kedip` (animasi `kedip-baris` /
  `kedip-kartu`, 5 × 0,6 s = ±3 detik, lalu kelas dilepas). Escape = Lewati.
- Daftar utama hanya memuat permintaan aktif: `load()` memanggil `getPermintaan(modeDaftar)`
  dengan mode `aktif` (Belum/Proses); hasil per mode disimpan di `cacheDaftar`.
  Tombol ikon checklist `#openSelesai` (di sebelah tombol Performa) memuat mode `selesai`
  (hanya `Sudah`) dan menyala (`.is-aktif`); klik lagi kembali ke daftar aktif. Pilihan
  tampilan list/grid, pencarian, dan filter tetap berlaku di kedua daftar; `gantiView`
  hanya menggambar ulang dari `semuaItem` yang sedang dimuat.
- Daftar (aktif maupun selesai) diberi pagination: maksimal `perHalaman` (default 20)
  baris per halaman. Kontrol `.pager` (fungsi `buatPager()`) berisi info halaman, tombol
  ←/→, dan `select.pager-ukuran` dengan pilihan **20 / 50 / 100** per halaman di sebelah
  navigasi. Pemotongan dilakukan setelah `cocokFilter()` + `urutkanItem()`, jadi hasil
  filter/pencarian ikut berhalaman. `halamanAktif` direset ke 1 saat pencarian, filter,
  mode aktif/selesai, atau ukuran halaman berubah. Memilih ukuran lain memunculkan
  `window.confirm` “Semakin banyak data yang ditampilkan maka sistem berpotensi akan
  semakin lambat, apakah kamu yakin?”; bila dibatalkan nilai select dikembalikan.
- Di bawah baris jumlah (`#count`) dan sebelum garis atas daftar ada toolbar `.tools`:
  input pencarian `#cari` (placeholder "Cari di semua data…") + tombol `#tombolFilter`.
  Pencarian bebas mencocokkan semua teks satu baris (`teksCari(item)`): nama, konsep,
  referensi, jumlah, status, lokasi, pemohon, petugas, tenggat, dan teks waktu K–M.
  Tombol filter membuka popover `.filter-pop` berisi empat kelompok chip
  (`data-grup` + `data-nilai`): **Urutan waktu** (`Default` / `Terdekat (asc)` /
  `Terjauh (desc)`, berdasarkan `daysLeft`), **Ditangani oleh** (`Semua`/`Farhan`/`Arga`/
  `Belum ada` — nilai `none`, khusus baris yang kolom J-nya kosong), **Pemohon**
  (`Semua`/`Rendi`/`Yanca`/`Rama`/`Ari`/`Kiki`/`Lainnya` — `__lain__` = pemohon di luar
  `PEMOHON`/`PEMINTA_TETAP`, sedangkan pemohon kosong tidak termasuk), dan **Status**
  (`Semua`/`Belum`/`Proses`/`Sudah`). Chip status `Sudah` otomatis membuka daftar selesai;
  `Belum`/`Proses` kembali ke daftar aktif. Filter dijalankan di klien atas `semuaItem`
  lalu `gambarDaftar()` menggambar ulang tanpa request baru; jumlah tampil sebagai
  `x dari y permintaan` (`permintaan selesai` di daftar selesai). Tombol filter menghitung
  filter aktif (`Filter · n`, kelas `.is-aktif`). **Reset** mengosongkan pencarian + empat
  filter. Popover tertutup saat klik di luar `.filter-wrap`, Escape, atau klik tombol
  filter lagi.
- Di `.top-actions`, di kiri `.view-switch`, ada tombol ikon **Performa** (`#openPerforma`,
  ikon bar chart). Klik memanggil `bukaPerforma()`: `header#headerDaftar` dan `#app`
  disembunyikan, `section#performa` ditampilkan (judul **Performa** + tombol `← Kembali`
  `#tutupPerforma`); Escape juga kembali ke daftar. Bila cache `getPermintaan("semua")`
  belum ada, `bukaPerforma()` memuatnya dulu (count "Memuat data…"). Halaman ini dihitung
  di klien dari `dataPerforma()` (= cache `semua`), tanpa fungsi server baru:
  `ringkasanPerforma()` hanya memakai item berstatus
  `Sudah` yang kolom J-nya terisi, menjumlahkan qty (`angkaKonten`, aturannya sama dengan
  `angkaDariTeks` di server) per petugas, urut total terbesar. Isi: bar chart `.perf-chart`
  (batang vertikal 150px, warna mengikuti badge petugas, tinggi relatif terhadap petugas
  terbesar, nilai total di atas), keterangan porsi total konten, lalu `hr.perf-divider` dan
  rincian `.perf-row` per petugas: kepala (nama · total konten · jumlah permintaan · porsi %),
  baris `Rata - rata waktu pengerjaan :` (rata-rata durasi `processingAt.ms` L ke
  `successAt.ms` M atas item Sudah petugas itu, diformat `durasiTeks()`), lalu line tracker
  `.perf-line` (isi = qty Sudah, lintasan = qty seluruh status item ber-J petugas itu).
  Daftar produk tidak lagi ditampilkan gamblang: hover/fokus tracker memunculkan popup
  `.perf-tip` dua kolom, **Sudah** dan **Belum selesai** (status Belum/Proses), masing-masing
  nama + qty. Popup diukur saat hover/fokus (`tampilkanTip`): bila tidak muat di bawah,
  kelas `.is-atas` memindahkannya ke atas tracker. Baris rincian yang popup-nya terbuka
  diberi `.is-tip` (`position: relative; z-index: 3`), dan animasi masuk baris memakai
  fill-mode `backwards` agar tidak menyisakan stacking context yang mengurung popup.
  `render()` menyegarkan halaman ini selama terbuka.
- Di kanan `.top` ada `.top-actions`: switch ikon `.view-switch` (dua tombol `#viewList`,
  `#viewGrid` dengan `aria-pressed`) di kiri tombol **+ Buat permintaan**. Default
  `view = 'list'`. Mode list memakai `<ul>` + `renderItem`; mode grid memakai
  `buatGrid(items)` yang menghasilkan `.grid` berisi kartu `<button class="card">` —
  **seluruh kartu** membuka sidebar rincian (bukan hanya satu ikon). Kartu terdiri dari
  **tiga baris tanpa divider**: (1) nama utuh satu baris — CSS `white-space: nowrap` +
  `overflow: hidden` + `text-overflow: ellipsis`, nama lengkap di `title`; (2) pill sisa
  tenggat (`pillLabel`, gaya `.pill soon/.late`, atau "Tanpa tenggat") di kiri dan
  `jumlah konten` di kanan; (3) `.card-people` dengan `justify-content: space-between` —
  pemohon (ikon orang) di kiri, petugas yang menangani (ikon centang) di kanan, masing-
  masing `title="Pemohon: …"`/`title="Petugas: …"` dan nama dipotong elipsis bila sempit.
  Ikon dibuat inline via `ikonKecil(pathData)` (SVG `createElementNS`), bukan library.
- **Pengelompokan status** berlaku untuk mode list maupun grid: area berjudul **Proses**,
  lalu **Belum**, lalu **Sudah**, sesuai urutan itu. Area yang tidak berisi item tidak
  dirender. Bila hanya ada item `Sudah`, tetap muncul pesan “Tidak ada permintaan aktif
  saat ini.” sebelum area Sudah. `#app > section:first-child .section-title` dibuat tanpa
  margin atas agar area pertama tidak terlalu jauh dari header.
  `gantiView` menggambar ulang dari `semuaItem` tanpa request baru, jadi pencarian/filter
  tetap aktif.
- Nama petugas (J) tampil sebagai badge tepat di sebelah badge pemohon (H), dipisah ikon
  tautan (`🔗`, `.tie`) sebagai penanda keterikatan; badge petugas memakai bingkai lebih tegas
  (`.badge.petugas`). Setiap petugas punya warna sendiri lewat `petugasKelas()` di klien:
  `Farhan` → `.badge.petugas.farhan` (cokelat hangat), `Arga` → `.badge.petugas.arga` (teal).
  Nama di luar `PETUGAS` tetap tampil tanpa kelas warna. `.head` `flex-wrap: nowrap`,
  `.title` `overflow: hidden` + `text-overflow: ellipsis` + `white-space: nowrap`,
  badge `flex-shrink: 0`. Nama utuh tetap disimpan di atribut `title` (tooltip).
- Di kiri nama produk ada tombol panah (`▾`, `.quick-btn`) berisi aksi cepat.
  Bila kolom J (`handle_by`) masih kosong, dropdown menampilkan label **Ditangani oleh :**
  dan dua pilihan `Farhan`/`Arga`; klik memanggil `tetapkanPetugas(baris, nama)` lalu
  `load()`. Setelah J terisi, dropdown kembali menampilkan `Belum`/`Proses`/`Sudah`:
  status saat ini nonaktif dan pilihan yang melompati urutan (mis. `Sudah` saat status `Belum`)
  `disabled`. Aturan urutan ditegakkan server di `ubahStatus(baris, statusBaru)`
  (`Math.abs(selisih) > 1` ditolak); baris tanpa status dianggap `Belum`.
  `ubahStatus` juga menolak perubahan status bila status masih `Belum` dan kolom J kosong.
  Sukses → `load()` memuat ulang daftar.
  Tombol panah punya bingkai abu (`1px solid var(--faint)`) dan berubah jadi hitam penuh
  saat hover/terbuka agar mudah terlihat.
- Setiap baris punya tombol panah kanan (`.chev`, glyph `→`) di ujung kanan baris,
  setelah tanggal/pill. Klik memanggil `bukaRincian(item)` yang mengisi `#drawerTitle`,
  `#drawerStatus`, dan `#drawerBody` lalu menampilkan sidebar `#drawerLayer`.
- Sidebar rincian: panel kanan selebar 380px (`.drawer`) yang meluncur masuk dengan
  `transform: translateX(100%)` → `0` saat layer mendapat kelas `is-open` (260ms).
  Latar `#drawerLayer` (fixed inset 0) menjadi gelap + blur (`rgba(17,17,17,.38)` +
  `backdrop-filter: blur(3px)`). Klik pada area luar panel (`event.target === drawerLayer`)
  menutup sidebar, begitu juga tombol `×` dan Escape. `body` diberi `overflow: hidden`
  selama terbuka. Setelah transisi, layer diberi `hidden` lagi (260ms timer).
- Isi sidebar dibagi per area (`section.detail-section` dengan judul `.detail-heading`):
  1. **Informasi dasar** — judul = nama produk (kolom A) dengan chip status (F) berwarna
     di sebelahnya (`.drawer-status` + `.status.<key>` + titik `.dot`, sama seperti daftar
     utama; label `Belum` bila F kosong). Chip itu **bisa diketuk** untuk mengubah status:
     menu yang muncul sama dengan dropdown panah (`isiMenuAksi`) — bila J kosong hanya
     pilihan `Farhan`/`Arga`, setelah J terisi pilihan status satu langkah (status saat ini
     dan lompatan urutan `disabled`). Setelah sukses `load()` menyegarkan sidebar yang
     terbuka; pesan gagal tampil di bawah judul sidebar (`#drawerAlert`).
     Bila status `Sudah`, teks biasa durasi pengerjaan menyusul di samping chip
     (`#drawerDurasi`, `.drawer-durasi`), dihitung
     `durasiPengerjaan(item)` dari selisih `processingAt.ms` (L) ke `successAt.ms` (M)
     — kosong bila salah satu waktu tidak terbaca. Baris berikutnya: `Pemohon`
     (H) dan `Ditangani oleh` (J, badge berwarna; "Belum ditetapkan" bila kosong). Baris
     berikutnya memakai grid 2 kolom selebar isinya (`repeat(2, auto)`): chip `Tenggat`
     (+ sisa hari) dan chip `Jumlah` (E); tombol **Buka referensi** (C) `grid-column: 1 / -1`
     sehingga lebarnya = gabungan kedua chip, berbentuk kotak membulat hitam penuh
     (beda dari chip) dengan panah `↗` di kanan, membuka tab baru
     (`target="_blank" rel="noopener"`), hanya bila C berisi URL http/https. Lalu blok
     `Konsep yang diminta` (D, `white-space: pre-wrap`) dan `Lokasi penyimpanan` (G).
     Kolom I (`createdAt`) sengaja tidak ditampilkan.
  2. **Pelacakan aktivitas** — tabel `.track` 3 kolom (Aktivitas | Keterangan | Waktu)
     dari `daftarAktivitas(item)`: `Petugas ditunjuk` (K, keterangan = nama petugas),
     `Status diperbarui` (L, keterangan `Proses`), `Status diperbarui` (M, keterangan
     `Sudah`), ditambah riwayat produk bernama sama: `Sudah pernah dibuat` (keterangan
     `Permintaan pertama`, waktu `pernahDibuat`) dan `Kembali diminta untuk dibuat`
     (keterangan `Permintaan berikutnya`, waktu `kembaliDiminta`). Urut waktu paling awal;
     hanya entri yang punya waktu yang tampil.
     Bila K, L, dan M kosong semua: "Ups, tampaknya permintaan ini belum disentuh samasekali".
  Field kosong lain tidak dirender; `Pemohon` juga disembunyikan bila H kosong.
- Perpindahan status **Proses → Sudah** tidak langsung disimpan: `ubahStatus` di klien
  mencegat lalu membuka modal `#overlayLokasi` ("Paste kan lokasi penyimpanan konten")
  berisi satu input teks, diprefill dari kolom G bila sudah ada. Isian wajib diawali
  drive HDD `E:\` / `E:/`; bila bukan, muncul `alert` "ups, tampaknya lokasi tujuan
  bukanlah folder di HDD, pastikan file sudah berada di HDD ya!" dan status tidak berubah.
  Setelah lolos, `ubahStatus(baris, "Sudah", lokasi)` menulis lokasi ke kolom G lebih dulu,
  baru mengubah F dan mengisi M lewat `catatWaktu`. Server memeriksa ulang aturan yang sama
  (`AWALAN_LOKASI`), jadi permintaan tanpa lokasi E: tetap ditolak walau klien dilewati.
  Modal ini dipakai baik dari dropdown panah di daftar maupun chip status di sidebar.
- Bila kolom G terisi, sidebar menampilkan tombol **Buka lokasi konten** di bawah blok
  lokasi. Klik menyalin path ke clipboard (label berubah "Lokasi disalin" 1,8 detik),
  bukan membuka Explorer — lihat catatan batasan di bawah.
- Di daftar utama, `Konsep` (D) hanya ditampilkan maksimal 5 karakter pertama +
  `...`, dan nama produk (A) maksimal 20 karakter + `..` (`ringkasTeks(teks, maks,
  akhiran)` di `Index.html`) agar baris tidak melebar; teks utuh ada di sidebar
  rincian dan juga dipasang sebagai `title` (tooltip) pada nama produk.
- Status punya warna berbeda dalam bentuk chip (`.status.belum` kuning tua, `.status.proses`
  biru, `.status.sudah` hijau) dengan dot senada. Chip hanya dirender bila kolom F terisi.
- Item berstatus `Sudah` dipisah dari daftar aktif: `render()` membagi item menjadi `aktif`
  dan `selesai`; baris selesai diberi kelas `is-done` (judul dicoret, badge/tanggal/field
  diredupkan) dan dimasukkan ke `<section>` dengan judul **Sudah** di paling bawah.
  Bila semua item sudah selesai, daftar aktif menampilkan "Tidak ada permintaan aktif
  saat ini." lalu area Sudah. Mengembalikan status ke `Proses` lewat panah akan
  memindahkan baris kembali ke daftar aktif setelah reload.

- Kepala sidebar rincian punya dua ikon aksi di samping tombol tutup: **edit**
  (`#editDrawer`, pensil) dan **hapus** (`#hapusDrawer`, tempat sampah, hover merah
  `#b00020`). Keduanya bekerja pada `itemRincian`.
  **Edit** membuka `#overlayEdit` (`.edit-overlay`, `z-index: 60`) berisi form yang sama
  dengan form tambah: nama, konsep, satu baris `.field-row-tiga` (tenggat + ceklis
  Urgent + kuantitas), URL referensi, dan advertiser pemohon (select dengan opsi kosong
  `— Belum ada —` + `Lainnya…`). Nilai diisi dari item (`tanggalIsoDariTeks` mengubah
  `dd/MM/yyyy` ke `yyyy-MM-dd`; `angkaKonten` mengambil angka dari teks jumlah). Tenggat
  minimum memakai `tanggalMinimumLokal()`, **kecuali** tanggal item lebih awal — tenggat
  lama tetap boleh disimpan. Simpan memanggil `ubahPermintaan(data)` dengan `data.baris`.
  **Hapus** membuka `#overlayHapus` (konfirmasi, Batal/Hapus permintaan); sukses →
  `tutupHapusModal()`, `tutupRincian()`, lalu `load()`.
  Server: `ubahPermintaan` hanya menulis A–E, H, N; `hapusPermintaan` memakai
  `sheet.deleteRow`. Keduanya menolak baris di luar `BARIS_AWAL_DATA..getLastRow()` dan
  baris yang kolom A-nya kosong. Status/lokasi/petugas/waktu tidak bisa diubah lewat edit.

## Riwayat keputusan
1. Versi awal memakai header baris 3, data mulai baris 4, deadline kolom C, nama di kolom A,
   dan deteksi kolom berdasarkan teks header.
2. Lalu ada filter: sembunyikan baris berstatus ketersediaan `false` serta baris tanpa nama produk.
3. Sekarang: skema kolom final A–G mulai baris 2, filter status-false dihapus, status menjadi
   tiga nilai (`Belum`/`Proses`/`Sudah`) dan ditampilkan sebagai titik + label.
4. Kolom H ditambahkan untuk nama peminta (ads), ditampilkan sebagai `Permintaan : [nama]`.
   Pengurutan diubah menjadi sisa waktu paling sedikit, lalu jumlah konten terbanyak.
5. Tanggal di sheet ditulis `dd/mm/yy` (mis. `23/11/26`) sehingga `keTanggal` harus
   menerima tahun 2 digit. Ditambahkan form tambah permintaan di halaman.
6. Form direvisi: status & lokasi dihapus (diisi manual), tenggat jadi date picker
   minimal H+2, kuantitas angka 1–6. Daftar direvisi: nama+badge satu baris dengan
   ellipsis, dan aksi cepat ubah status berurutan lewat tombol panah.
7. Kolom J `handle_by` ditambahkan: petugas `Farhan`/`Arga`. Selama J kosong, dropdown panah
   hanya menampilkan pilihan petugas berlabel **Ditangani oleh :**; status `Belum` tidak bisa
   dipindah sebelum J terisi (dijaga di klien dan server). Petugas tampil di sebelah pemohon.
8. Badge petugas dibedakan warna (Farhan cokelat, Arga teal) supaya sekali lihat kelihatan
   siapa yang menangani. Ditambahkan tombol panah kanan per baris yang membuka sidebar
   rincian dari kanan (`.drawer`), dengan latar gelap + blur di luar panel; klik area luar,
   tombol ×, atau Escape menutup sidebar.
9. Pelacakan waktu ditambahkan lewat kolom K–M (`handled_at`, `processing_at`, `success_at`),
   diisi server saat petugas ditunjuk dan saat status berubah. Sidebar rincian disusun ulang
   menjadi area **Informasi dasar** (A–J kecuali I) dan **Pelacakan aktivitas**
   (tabel Aktivitas/Keterangan/Waktu). `createdAt` (I) tidak lagi ditampilkan; referensi
   menjadi tombol ke tab baru.
10. Status di sidebar diubah jadi chip berwarna (dulu teks kecil), ditambah durasi
   pengerjaan Proses→Sudah untuk status `Sudah`, dan tombol referensi dibuat selebar
   gabungan chip tenggat+jumlah dengan gaya tombol kotak hitam.
11. Daftar diberi pencarian bebas dan filter (urutan tenggat asc/desc, petugas,
   status) di klien; keduanya bekerja di atas data yang sudah dimuat, tanpa request ulang.
12. Ditambahkan switch ikon tampilan list/grid (default list). Grid hanya menampilkan
   nama, sisa tenggat, dan jumlah; seluruh area kartu adalah tombol pembuka sidebar.
13. Kartu grid dipecah menjadi 3 baris (nama / tenggat+jumlah / pemohon+petugas dengan
   ikon peran), dan daftar dikelompokkan per status dengan urutan Proses, Belum, Sudah;
   area kosong disembunyikan.
14. Chip status di sidebar rincian dibuat bisa diketuk untuk mengubah status. Menu dan
   aturannya dipakai bersama dengan dropdown panah di daftar lewat `isiMenuAksi`; sidebar
   yang terbuka disegarkan oleh `render()` berdasarkan `drawerBaris`.
15. Filter **Ditangani oleh** mendapat opsi `Belum ada` (nilai `none`) untuk permintaan
   tanpa petugas, dan ditambahkan halaman **Performa** lewat tombol ikon di header: bar
   chart porsi konten selesai per petugas + rincian di bawah divider, seluruhnya dihitung
   klien dari `semuaItem`.
16. Rincian performa diganti: daftar produk dihapus, ditambah rata-rata waktu pengerjaan
   (L -> M item Sudah) dan line tracker porsi konten selesai (isi = qty Sudah, lintasan =
   qty semua status). Rincian produk pindah ke popup hover tracker yang memisahkan Sudah
   dan Belum/Proses.
17. Animasi masuk/keluar memakai keyframes `naik-muncul`, `pop-muncul`, `modal-muncul`, dan
   `halaman-muncul`. Penutupan lewat `tutupBeranimasi()` (kelas `is-tutup` + timeout) agar
   elemen tetap terlihat selama animasi keluar, dan `bukaSegera()` membersihkan timer/kelas
   itu saat dibuka lagi. `gambarDaftar(animasi)` mematikan animasi saat mengetik pencarian.
18. Alur Proses → Sudah diberi modal lokasi: kolom G wajib diisi dan harus berada di HDD
   (`E:\`), dicek di klien (`lokasiHddValid`) dan server (`AWALAN_LOKASI`), sebelum status
   benar-benar berubah menjadi Sudah.
19. Tombol "Buka lokasi konten" di sidebar menyalin path kolom G ke clipboard dengan label
   sementara "Lokasi disalin"; dipilih karena browser tidak bisa menjalankan Explorer.
20. Modal tambah permintaan dibagi dua tahap (pilih **Produk baru** / **Produk yang sudah
   ada**) dengan transisi flip; pada mode produk lama input nama menjadi `<select>` dari
   data tercatat. Ditambahkan ceklis **Urgent / dibutuhkan segera** (kolom N) yang membuat
   tenggat opsional, plus badge **Dahulukan** di daftar, grid, dan sidebar.
21. Badge **R** (permintaan berulang) dihitung di server: nama produk sama (abaikan
   besar/kecil huruf), `created_at` (I) paling awal = permintaan pertama, item yang
   lebih baru ditandai `berulang` dan diberi badge R di pojok data (daftar, grid,
   sidebar). Dipilih di server karena tanggal asli kolom I hanya tersedia di sana;
   klien tidak mem-parse teks `createdAt`.
22. Modal form: flip sekarang ikut memutar kartu modalnya (bukan hanya isi form), pilihan
   produk lama diganti dropdown kustom berisi kotak pencarian (bukan `<select>` native),
   ceklis urgent diletakkan di tengah baris tenggat–kuantitas, dan border daftar/kartu
   dibedakan untuk permintaan biasa/berulang/urgent. Pelacakan aktivitas menampilkan
   riwayat produk bernama sama (`Sudah pernah dibuat`, `Kembali diminta untuk dibuat`).
   Ditambahkan peringatan `#overlayUrgent` (Lewati/Lihat) sebelum menugaskan petugas bila
   masih ada permintaan urgent tanpa petugas; pilihan Lihat mengedipkan baris/kartu target
   ±3 detik.
23. Sidebar rincian diberi dua ikon aksi: edit dan hapus. Edit memakai modal form terpisah
   (`#overlayEdit`) yang hanya menulis kolom isian (A–E, H, N) lewat `ubahPermintaan`,
   sedangkan hapus memakai konfirmasi (`#overlayHapus`) lalu `hapusPermintaan`
   (`deleteRow`). Status, lokasi, petugas, dan waktu pelacakan sengaja tetap hanya bisa
   diubah lewat alur yang sudah ada.
24. Form produk baru diberi gerbang duplikat: nama produk yang **mirip** dengan yang sudah
   pernah diminta (skor kemiripan ≥ 0,66, bukan hanya identik) atau link referensi yang sama
   memunculkan modal berisi kartu permintaan lama, dengan pilihan batalkan atau “produk ini
   berbeda”. Pilihan berbeda wajib mengisi link referensi; link
   yang sama dengan data lama = produk sama (permintaan dibatalkan dengan pesan pemohon &
   nama produk lama), link berbeda = permintaan dikirim memakai link baru itu. Ditaruh di
   klien karena `semuaItem` sudah memuat seluruh data dan mode produk lama harus tetap bisa
   mengulang produk yang sama.
25. Daftar utama tidak lagi memuat seluruh spreadsheet: `getPermintaan(mode)` menyaring di
   server (`aktif` = Belum/Proses, `selesai` = Sudah, `semua` = untuk performa) supaya data
   ribuan yang selesai tidak terkirim ke klien. Nama produk seluruh data tetap dikirim
   sebagai `produk` agar dropdown produk lama utuh. Daftar selesai dibuka lewat tombol ikon
   checklist di samping Performa dan mengikuti view yang sedang aktif. Filter baru
   **Pemohon** memakai lima nama tetap + `Lainnya` untuk pemohon di luar daftar.
26. Daftar diberi pagination maksimal 20 baris per halaman, dengan opsi 20/50/100 di
   sebelah navigasi halaman dan konfirmasi peringatan performa setiap kali ukuran diubah.
   Pemotongan di klien setelah filter/urutan, jadi daftar utama maupun hasil filter sama-sama
   berhalaman tanpa request baru.

## Konvensi desain halaman
Minimalis monokrom: latar putih, teks `#111`, abu `#8a8a8a`/`#b3b3b3`, garis pemisah `#ececec`.
Lebar konten maksimal 640px, aksen hitam untuk pill mendesak dan tombol utama.
Warna di luar monokrom: chip status (kuning tua `Belum`, biru `Proses`, hijau `Sudah`) dan
badge petugas (`Farhan` cokelat `#8a4b2f`, `Arga` teal `#2f6b66`). Tanpa kartu/ikon/shadow
berlebihan, tanpa font eksternal. Bayangan besar hanya pada panel sidebar rincian dan
popover filter.

## Hal yang perlu dikonfirmasi / diketahui
- Sheet target sudah final: `SHEET_PERMINTAAN = "dataMaster"` (sebelumnya sempat memakai
  nama lama `listPermintaan`/`listPermintaanYanca`). Jangan tertukar dengan `yanca` pada
  `PEMINTA_TETAP` — itu nama advertiser pemohon, bukan nama sheet.
- Belum ada build/linter. Shell bash + `node` ternyata tersedia, jadi script inline `Index.html`
  bisa diekstrak lalu dicek dengan `node --check`; pengujian perilaku tetap lewat `clasp push`
  lalu membuka URL web app.
- Browser tidak bisa menjalankan File Explorer atau memeriksa apakah drive `E:` terpasang.
  Keputusan: tombol "Buka lokasi konten" **menyalin path** ke clipboard (label berubah
  "Lokasi disalin" 1,8 detik) untuk ditempel di address bar Explorer; tanpa install helper.
  Karena drive tidak bisa dideteksi, alert "ups, tampaknya kamu belum memasukan HDD ke
  perangkatmu" hanya muncul bila path tersimpan bukan `E:\` (data lama), bukan saat HDD
  benar-benar dicabut.
