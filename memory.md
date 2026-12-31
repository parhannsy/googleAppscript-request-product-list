# Memori Proyek

## Apa ini
Google Apps Script (dikelola dengan `clasp`) yang terhubung ke satu Google Spreadsheet.
Fungsinya: menampilkan daftar permintaan produk dari sheet ke halaman web sederhana,
plus validasi deadline di sheet.

## Struktur file
- `Kode.js` â€” seluruh logika server (konfigurasi kolom, `doGet`, `getPermintaan`, `onEdit`, `aktifkanDatePicker`).
- `Index.html` â€” halaman web app (HTML + CSS + JS inline, tanpa dependensi eksternal).
- `appsscript.json` â€” manifest, timezone `Asia/Jakarta`, runtime V8.
- `.clasp.json` â€” `scriptId` project Apps Script, `rootDir` kosong.

## Skema sheet `dataMaster`
Data mulai baris 2. Baris 1 = judul kolom. 1 baris Aâ€“P = 1 data utuh.

| Kolom | Isi | Catatan |
|-------|-----|---------|
| A | Nama produk | Baris dengan A kosong tidak ditampilkan |
| B | Tanggal tenggat pengerjaan | Acuan sisa hari (`daysLeft`); divalidasi minimal H+2 |
| C | Tautan referensi produk & konten | Format array bertanda: `produk: [url],[url]; konten: [url]`; data lama berupa URL biasa dibaca sebagai referensi produk. Hanya `http/https` yang dijadikan tautan |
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
| P | Komentar/revisi pemohon | Array entri `[waktu | nama konten | isi]` dan opsional `| induk` untuk balasan, dipisah koma; waktu `dd/MM/yyyy HH:mm`; karakter `\`, `[`, `]`, `|`, baris baru di-escape. Dibaca/ditulis lewat `bacaKomentarSel()`/`formatKomentarSel()`; server mengirim `komentar` di item dengan field `induk` (indeks komentar yang dibalas, `""` bila bukan balasan) |

Sheet `dataKonten` menampung satu baris per konten: `content_id`, `request_id`, `nama_konten`,
`status`, `petugas`, `processing_at`, `success_at`, dan `lokasi` (8 kolom). Lead/paid/biaya
tidak lagi disimpan di sini. Performa harian ada di sheet `dataHarian`: satu baris = satu
konten pada satu tanggal, berisi `tanggal`, `content_id`, `request_id`, `lead`, `paid`,
`biaya`, dan `dicatat_at`. Angka pada baris harian adalah **tambahan hari itu**.
`catatHarianKonten(contentId, tanggal, lead, paid, biaya)` menambahkan angka ke baris
(`content_id`, `tanggal`) yang sudah ada, atau membuat baris baru bila tanggal itu belum
tercatat; riwayat harian tidak pernah ditimpa. CPA tidak disimpan; klien menghitung **CPA
lead** = `biaya / lead` dan CPA paid = `biaya / paid`. Lama catatan = tanggal catatan paling awal (`tayang`) sampai
paling akhir (`terakhir`), dihitung klien (`rentangCatatan`) dan tidak disimpan. Batasan: bilangan bulat â‰¥ 0, total paid kumulatif â‰¤
total lead, tanggal catatan â‰¥ `processing_at` konten dan â‰¤ hari ini.
Baris konten dibuat saat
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
  maksimal 4 karakter (`Farhan` â†’ `frhn`, `Arga` â†’ `arga`), nama produk, dan urutan `C1` sampai
  jumlah konten. Bila petugas belum ditetapkan, waktu Proses
  belum ada, atau jumlah tidak terbaca, modal menampilkan â€œBelum ada satupun konten direncanakan untuk dibuatâ€.
- `getPermintaan(mode)` mengembalikan `{ ok, items: [...], produk: [nama unik] }`.
  `mode` = `"aktif"` (default, status bukan `Sudah`), `"selesai"` (hanya `Sudah`), atau
  `"semua"` (seluruh status, khusus halaman performa). Penyaringan dilakukan setelah
  `berulang`/riwayat dihitung dari seluruh baris, jadi badge tidak berubah. `produk` =
  nama unik seluruh data untuk dropdown produk lama (tanpa data utuh).
  Item berisi `{ nama, tenggat, daysLeft, referensiProduk, referensiKonten, konsep, jumlah, status, lokasi, peminta, createdAt, handleBy, handledAt, processingAt, successAt, urgent, berulang, pernahDibuat, kembaliDiminta, baris }`.
  `referensiProduk` dan `referensiKonten` berupa array tautan hasil pemecahan kolom C.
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
  Angka jumlah diambil lewat `angkaDariTeks()` (mis. `3 video` â†’ 3, `1.000` â†’ 1000).
- `tenggat` diformat `dd/MM/yyyy` dari sisi server.
- `onEdit` menolak (menghapus + toast) tanggal tenggat sebelum H+2 pada kolom B mulai baris 2.
- `tambahPermintaan(data)` menulis 1 baris baru tepat di bawah data terakhir
  (`max(getLastRow()+1, BARIS_AWAL_DATA)`), mengisi Aâ€“H dari form, I = `new Date()`,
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
  `.modal.kartu-kembali`, `@keyframes kartu-balik-*`). Form punya tombol `â† Kembali` ke
  tahap pilihan.
  Urutan field: nama produk â†’ konsep khusus â†’ satu baris (tenggat + ceklis **Urgent** di
  tengah + kuantitas konten) â†’ URL referensi â†’ advertiser pemohon. Ceklis urgent berada
  di kolom tengah `.field-row-tiga` (`grid-template-columns: 1fr auto 1fr`, ditumpuk di
  layar â‰¤520px).
  Tenggat memakai date picker (`<input type="date">`, nilai ISO `yyyy-MM-dd` yang
  sudah dikenali `keTanggal`); kuantitas `<input type="number" min=1 max=6>` dan
  divalidasi juga di server. Status (F) dan lokasi (G) **tidak** ada di form karena
  diisi manual oleh pekerja lain â€” server menulis `Belum` dan sel G kosong.
  Advertiser pemohon berupa select `rendi/yanca/rama/ari/kiki` + opsi `Lainnyaâ€¦`
  yang memunculkan input teks bebas.
- Batas H+2 juga berlaku di form: saat modal dibuka, atribut `min` date picker diisi
  `tanggalMinimumLokal()` (hari ini + 2), dan `tambahPermintaan` menolak tenggat sebelum
  `tenggatMinimum()` (H+2 menurut zona waktu spreadsheet) â€” karena penulisan oleh script
  tidak memicu `onEdit`. Bila ceklis urgent dicentang, date picker dikosongkan +
  dinonaktifkan dan tenggat tidak diwajibkan (klien maupun server).
- Form **Produk baru** punya gerbang duplikat sebelum data dikirim. `cariPermintaanKembar()`
  mencari item lain di `semuaItem` yang nama produknya **mirip** (bukan harus identik) atau
  link referensinya sama (`kunciReferensi`: tanpa protokol/www, query/hash, garis miring
  akhir). Kemiripan nama dihitung `kemiripanNama()` (0..1) setelah `kunciNama()` menormalkan
  huruf kecil + tanda baca jadi spasi: skor 1 bila persis, 0,95 bila semua kata nama pendek
  ada di nama panjang, selain itu `diceBigram()`. Gerbang aktif bila skor â‰¥ `AMBANG_MIRIP`
  (0,66). Bila ada beberapa kandidat, skor tertinggi menang dan baris paling awal jadi
  penentu seri.
  Pemberitahuan `#overlayDuplikat` (`.duplikat-overlay`, `z-index: 80`, di atas form permintaan
  dan peringatan urgent) menampilkan kartu permintaan lama (`.dup-kartu`, gaya kartu grid tapi
  tidak bisa diklik, plus tautan referensi) dengan dua pilihan: **Batalkan permintaan** (form
  ikut ditutup, Escape juga) dan **Produk ini berbeda**. Pilihan kedua membuka tahap input link
  referensi (`#formDuplikat`) sambil kartu tetap terlihat; link wajib diawali `http(s)`.
  Bila link itu sama dengan link item lama, tahap hasil menampilkan â€œProduk terdeteksi sudah
  pernah diajukan oleh {pemohon} dengan nama produk {nama}â€ dan permintaan dibatalkan. Bila
  link berbeda, link itu ditulis ke form lalu `kirimPermintaan(data)` mengirim tanpa cek ulang.
  Mode **Produk yang sudah ada** sengaja tidak melewati gerbang ini karena memang untuk konten
  lanjutan. Pengecekan hanya di klien atas `dataDuplikat()` (= daftar yang termuat + arsip
  selesai bila sudah dimuat; daftar utama tidak memuat `Sudah`), tanpa perubahan di
  `Kode.js`.
- Permintaan berulang: `getPermintaan()` mengelompokkan item per nama produk
  (`nama.toLowerCase()`) dan membandingkan `created_at` (kolom I). Item dengan
  `created_at` paling awal = permintaan pertama; item yang lebih baru diberi
  `berulang = true` dan badge kecil **R** di pojok area datanya â€” baris daftar
  (`.badge.ulang` sesudah badge Dahulukan), kartu grid (`.card-ulang` di pojok kanan
  atas, kartu dapat kelas `is-ulang`), dan sidebar (`#drawerUlang` di samping judul).
  Bila `created_at` tidak terbaca sebagai tanggal, item dianggap bukan berulang; bila
  dua item punya waktu yang sama persis, keduanya bukan berulang (tidak ada yang lebih baru).
- Riwayat produk bernama sama ikut dikirim untuk pelacakan aktivitas:
  `pernahDibuat` = `created_at` permintaan paling awal (diisi pada item berulang) dan
  `kembaliDiminta` = `created_at` permintaan berikutnya yang lebih baru (diisi pada item
  yang lebih lama). Bentuknya sama dengan waktu Kâ€“M: `{ teks, ms }` atau `null`.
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
  `kedip-kartu`, 5 Ã— 0,6 s = Â±3 detik, lalu kelas dilepas). Escape = Lewati.
- Daftar utama hanya memuat permintaan aktif: `load()` memanggil `getPermintaan(modeDaftar)`
  dengan mode `aktif` (Belum/Proses); hasil per mode disimpan di `cacheDaftar`.
  Tombol ikon checklist `#openSelesai` (di sebelah tombol Performa) memuat mode `selesai`
  (hanya `Sudah`) dan menyala (`.is-aktif`); klik lagi kembali ke daftar aktif. Pilihan
  tampilan list/grid, pencarian, dan filter tetap berlaku di kedua daftar; `gantiView`
  hanya menggambar ulang dari `semuaItem` yang sedang dimuat.
- Daftar (aktif maupun selesai) diberi pagination: maksimal `perHalaman` (default 20)
  baris per halaman. Kontrol `.pager` (fungsi `buatPager()`) berisi info halaman, tombol
  â†/â†’, dan `select.pager-ukuran` dengan pilihan **20 / 50 / 100** per halaman di sebelah
  navigasi. Pemotongan dilakukan setelah `cocokFilter()` + `urutkanItem()`, jadi hasil
  filter/pencarian ikut berhalaman. `halamanAktif` direset ke 1 saat pencarian, filter,
  mode aktif/selesai, atau ukuran halaman berubah. Memilih ukuran lain memunculkan
  `window.confirm` â€œSemakin banyak data yang ditampilkan maka sistem berpotensi akan
  semakin lambat, apakah kamu yakin?â€; bila dibatalkan nilai select dikembalikan.
- Di bawah baris jumlah (`#count`) dan sebelum garis atas daftar ada toolbar `.tools`:
  input pencarian `#cari` (placeholder "Cari di semua dataâ€¦") + tombol `#tombolFilter`.
  Pencarian bebas mencocokkan semua teks satu baris (`teksCari(item)`): nama, konsep,
  referensi, jumlah, status, lokasi, pemohon, petugas, tenggat, dan teks waktu Kâ€“M.
  Tombol filter membuka popover `.filter-pop` berisi empat kelompok chip
  (`data-grup` + `data-nilai`): **Urutan waktu** (`Default` / `Terdekat (asc)` /
  `Terjauh (desc)`, berdasarkan `daysLeft`), **Ditangani oleh** (`Semua`/`Farhan`/`Arga`/
  `Belum ada` â€” nilai `none`, khusus baris yang kolom J-nya kosong), **Pemohon**
  (`Semua`/`Rendi`/`Yanca`/`Rama`/`Ari`/`Kiki`/`Lainnya` â€” `__lain__` = pemohon di luar
  `PEMOHON`/`PEMINTA_TETAP`, sedangkan pemohon kosong tidak termasuk), dan **Status**
  (`Semua`/`Belum`/`Proses`/`Sudah`). Chip status `Sudah` otomatis membuka daftar selesai;
  `Belum`/`Proses` kembali ke daftar aktif. Filter dijalankan di klien atas `semuaItem`
  lalu `gambarDaftar()` menggambar ulang tanpa request baru; jumlah tampil sebagai
  `x dari y permintaan` (`permintaan selesai` di daftar selesai). Tombol filter menghitung
  filter aktif (`Filter Â· n`, kelas `.is-aktif`). **Reset** mengosongkan pencarian + empat
  filter. Popover tertutup saat klik di luar `.filter-wrap`, Escape, atau klik tombol
  filter lagi.
- Di `.top-actions`, di kiri `.view-switch`, ada tombol ikon **Performa** (`#openPerforma`,
  ikon bar chart). Klik memanggil `bukaPerforma()`: `header#headerDaftar` dan `#app`
  disembunyikan, `section#performa` ditampilkan (judul **Performa** + tombol `â† Kembali`
  `#tutupPerforma`); Escape juga kembali ke daftar. Bila cache `getPermintaan("semua")`
  belum ada, `bukaPerforma()` memuatnya dulu (count "Memuat dataâ€¦"). Halaman ini dihitung
  di klien dari `dataPerforma()` (= cache `semua`), tanpa fungsi server baru:
  `ringkasanPerforma()` hanya memakai item berstatus
  `Sudah` yang kolom J-nya terisi, menjumlahkan qty (`angkaKonten`, aturannya sama dengan
  `angkaDariTeks` di server) per petugas, urut total terbesar; dipakai untuk panel Petugas.
  Grafik di `#performaIsi` mengikuti tab aktif: pie chart `.perf-pie` (conic-gradient dari
  `warnaPetugas()`; Farhan `#8a4b2f`, Arga `#2f6b66`, lainnya abu `#7a7a7a`) berisi jumlah
  baris konten berstatus Sudah per petugas, lubang tengah menampilkan total, legenda
  `.perf-pie-legenda` berisi jumlah + porsi. Lalu `hr.perf-divider` dan
  rincian `.perf-row` per petugas: kepala (nama Â· total konten Â· jumlah permintaan Â· porsi %),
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
- Tepat di bawah `hr.perf-divider` ada tab `#tabPetugas` dan `#tabKonten` (`.perf-tabs`,
  `role="tablist"`, `aria-selected`) di dalam `#performaTabArea`. `.perf-panels` berisi
  `#panelPetugas` (`#performaDetail`, diisi `renderPerforma()`) dan `#panelKonten`; tab Konten
  & klasifikasi menampilkan dua bagian berurutan: rincian konten (`#performaKonten`, diisi
  `renderKontenPerforma()`) lalu klasifikasi produk (`#performaKlasifikasi`, diisi
  `renderKlasifikasiPerforma()`). Divider, tab, panel, dan judul bagian ada di markup statis.
  `renderPerforma()` memperbarui chart (`#performaIsi`) dan isi kedua panel, tanpa mengubah
  tab terpilih. `#performaTabArea` disembunyikan saat data kosong atau gagal dimuat.
- Perpindahan tab lewat `pindahTabPerforma(tab)`: Petugas â†’ Konten & klasifikasi panel baru
  masuk dari kanan (`.masuk-kanan`) sambil panel lama bergeser keluar ke kiri (`.keluar-kiri`),
  mundur sebaliknya. Selama 280ms `.perf-panels.is-geser` memberi `overflow: hidden` dan
  panel keluar diposisikan absolut (`.keluar-*`), lalu semua kelas dilepas â€” `overflow`
  permanen akan memotong popup `.perf-tip` milik tracker. Fungsi ini juga memanggil
  `renderGrafikPerforma(semuaKonten())` agar grafik di atas tab ikut berganti. Header bagian,
  grup produk, dan baris konten/klasifikasi masuk bertahap; grup konten memakai
  `tutupBeranimasi()`/`bukaSegera()` saat dibuka dan ditutup.
- Panel **Konten** menarik seluruh baris `dataKonten` yang ikut terkirim bersama permintaannya
  (`semuaKonten()` meratakan `item.konten`, termasuk status Belum/Proses/Sudah).
  `kelompokKonten()` mengelompokkan per nama produk (huruf kecil); permintaan tanpa
  `berulang` jadi data utama, permintaan berulang masuk area `.konten-ulang` bertanda
  â€œPermintaan berulangâ€ beserta tanggal tiap permintaan. Tiap grup berupa tombol
  `.konten-kepala` (caret, `aria-expanded`) yang membuka `.konten-isi`; status buka disimpan
  di `grupKontenBuka` (kunci nama produk) agar tidak tertutup saat render ulang. Baris konten
  menampilkan nama, petugas, durasi Prosesâ†’Selesai (`durasiKonten`), lead, dan badge status
  `.konten-badge`.
- Saat tab **Konten & klasifikasi** aktif, grafik berubah menjadi top 5 (`renderGrafikKonten()`): konten
  Sudah dengan `lead` (kolom I `dataKonten`) > 0, urut lead terbanyak lalu durasi tercepat;
  batang horizontal `.perf-top-bar` dengan label lead dan meta produk/petugas/durasi. Bila
  belum ada lead terisi, tampil `.perf-kosong` yang meminta kolom I diisi.
- Di tiap baris konten ada tombol **Catat** (`.konten-catat`) yang membuka
  `#overlayPerformaKonten`: tanggal catatan (default hari ini, min = `processing_at` konten),
  lalu nilai lead/paid/biaya **tambahan hari itu** (field selalu mulai dari 0); bila tanggal
  itu sudah tercatat, `#harianInfo` menampilkan nilai tersimpan dan angka baru akan
  dijumlahkan ke baris tersebut. Submit memanggil
  `catatHarianKonten(contentId, tanggal, lead, paid, biaya)`. Sukses menutup modal dan
  `muat('semua')`. Baris konten menampilkan `x lead Â· y paid Â· catatan n hari` di
  `.konten-baris-performa`, dengan total dan rentang hari dihitung dari `dataHarian`.
- Tombol **Catat performa** di header membuka pilihan mode: **Catat performa** (satu
  konten, memakai pemilih konten yang dapat dicari dan dikelompokkan per produk) atau
  **Catat masal**. Mode masal menerima file `.xlsx` atau `.csv` ekspor Meta Ads. Parser
  membaca kolom A (tanggal laporan), C (nama iklan), F (lead), dan M (pengeluaran); paid
  untuk unggahan masal dikirim sebagai 0. Pencocokan memakai kode tanggal `ddMMyy` di awal
  nama iklan untuk menyaring kandidat, lalu memilih nama paling mirip. Pasangan yang seri,
  tidak cukup mirip, atau tanggal/angka yang tidak valid harus diperiksa di pratinjau sebelum
  simpan. `catatHarianKontenMasal` memvalidasi seluruh batch di bawah `LockService`, lalu
  menjumlahkan baris dengan pasangan konten-tanggal yang sama. Berkas dibatasi 10 MB.
- Bagian **Klasifikasi** dalam tab gabungan menilai per **produk**, bukan per baris konten: lead, paid, dan
  biaya dijumlahkan dari seluruh konten produk itu, acuan klasifikasi = CPA lead (total biaya /
  total lead), dan lama
  catatan dihitung dari tanggal catatan paling awal sampai paling akhir. Aturannya ketat: **Winning banget** =
  CPA <50rb + leads >400 + >1 bulan; **Agak winning** = CPA 50-55rb + leads 200-400 +
  1 bulan; **Under winning** = CPA 55-59rb + leads 150-200 + 2 minggu. Bila 2 dari 3 acuan
  sebuah tingkat terpenuhi dan yang gagal CPA/leads, produk dicek **sekali** ke tingkat di
  bawahnya; cocok di situ masuk tingkat itu, gagal = **Anggeran** (tidak mengecek dua tingkat
  di bawah). Bila yang gagal hanya rentang catatan: lebih cepat dari batas tingkat itu naik
  satu tingkat (maks Winning banget), lebih lambat = **Anggeran**. Produk tanpa biaya/paid
  atau tanggal catatan masuk grup **Belum dinilai**
  beserta alasannya.
  Grafik tab ini = sebaran jumlah produk per kategori (`.perf-top`).
- Di kanan `.top` ada `.top-actions`: switch ikon `.view-switch` (dua tombol `#viewList`,
  `#viewGrid` dengan `aria-pressed`) di kiri tombol **+ Buat permintaan**. Default
  `view = 'list'`. Mode list memakai `<ul>` + `renderItem`; mode grid memakai
  `buatGrid(items)` yang menghasilkan `.grid` berisi kartu `<button class="card">` â€”
  **seluruh kartu** membuka sidebar rincian (bukan hanya satu ikon). Kartu terdiri dari
  **tiga baris tanpa divider**: (1) nama utuh satu baris â€” CSS `white-space: nowrap` +
  `overflow: hidden` + `text-overflow: ellipsis`, nama lengkap di `title`; (2) pill sisa
  tenggat (`pillLabel`, gaya `.pill soon/.late`, atau "Tanpa tenggat") di kiri dan
  `jumlah konten` di kanan; (3) `.card-people` dengan `justify-content: space-between` â€”
  pemohon (ikon orang) di kiri, petugas yang menangani (ikon centang) di kanan, masing-
  masing `title="Pemohon: â€¦"`/`title="Petugas: â€¦"` dan nama dipotong elipsis bila sempit.
  Ikon dibuat inline via `ikonKecil(pathData)` (SVG `createElementNS`), bukan library.
- **Pengelompokan status** berlaku untuk mode list maupun grid: area berjudul **Proses**,
  lalu **Belum**, lalu **Sudah**, sesuai urutan itu. Area yang tidak berisi item tidak
  dirender. Bila hanya ada item `Sudah`, tetap muncul pesan â€œTidak ada permintaan aktif
  saat ini.â€ sebelum area Sudah. `#app > section:first-child .section-title` dibuat tanpa
  margin atas agar area pertama tidak terlalu jauh dari header.
  `gantiView` menggambar ulang dari `semuaItem` tanpa request baru, jadi pencarian/filter
  tetap aktif.
- Nama petugas (J) tampil sebagai badge tepat di sebelah badge pemohon (H), dipisah ikon
  tautan (`ðŸ”—`, `.tie`) sebagai penanda keterikatan; badge petugas memakai bingkai lebih tegas
  (`.badge.petugas`). Setiap petugas punya warna sendiri lewat `petugasKelas()` di klien:
  `Farhan` â†’ `.badge.petugas.farhan` (cokelat hangat), `Arga` â†’ `.badge.petugas.arga` (teal).
  Nama di luar `PETUGAS` tetap tampil tanpa kelas warna. `.head` `flex-wrap: nowrap`,
  `.title` `overflow: hidden` + `text-overflow: ellipsis` + `white-space: nowrap`,
  badge `flex-shrink: 0`. Nama utuh tetap disimpan di atribut `title` (tooltip).
- Di kiri nama produk ada tombol panah (`â–¾`, `.quick-btn`) berisi aksi cepat.
  Bila kolom J (`handle_by`) masih kosong, dropdown menampilkan label **Ditangani oleh :**
  dan dua pilihan `Farhan`/`Arga`; klik memanggil `tetapkanPetugas(baris, nama)` lalu
  `load()`. Setelah J terisi, dropdown kembali menampilkan `Belum`/`Proses`/`Sudah`:
  status saat ini nonaktif dan pilihan yang melompati urutan (mis. `Sudah` saat status `Belum`)
  `disabled`. Aturan urutan ditegakkan server di `ubahStatus(baris, statusBaru)`
  (`Math.abs(selisih) > 1` ditolak); baris tanpa status dianggap `Belum`.
  `ubahStatus` juga menolak perubahan status bila status masih `Belum` dan kolom J kosong.
  Sukses â†’ `load()` memuat ulang daftar.
  Tombol panah punya bingkai abu (`1px solid var(--faint)`) dan berubah jadi hitam penuh
  saat hover/terbuka agar mudah terlihat.
- Setiap baris punya tombol panah kanan (`.chev`, glyph `â†’`) di ujung kanan baris,
  setelah tanggal/pill. Klik memanggil `bukaRincian(item)` yang mengisi `#drawerTitle`,
  `#drawerStatus`, dan `#drawerBody` lalu menampilkan sidebar `#drawerLayer`.
- Sidebar rincian: panel kanan selebar 380px (`.drawer`) yang meluncur masuk dengan
  `transform: translateX(100%)` â†’ `0` saat layer mendapat kelas `is-open` (260ms).
  Latar `#drawerLayer` (fixed inset 0) menjadi gelap + blur (`rgba(17,17,17,.38)` +
  `backdrop-filter: blur(3px)`). Klik pada area luar panel (`event.target === drawerLayer`)
  menutup sidebar, begitu juga tombol `Ã—` dan Escape. `body` diberi `overflow: hidden`
  selama terbuka. Setelah transisi, layer diberi `hidden` lagi (260ms timer).
- Isi sidebar dibagi per area (`section.detail-section` dengan judul `.detail-heading`):
  1. **Informasi dasar** â€” judul = nama produk (kolom A) dengan chip status (F) berwarna
     di sebelahnya (`.drawer-status` + `.status.<key>` + titik `.dot`, sama seperti daftar
     utama; label `Belum` bila F kosong). Chip itu **bisa diketuk** untuk mengubah status:
     menu yang muncul sama dengan dropdown panah (`isiMenuAksi`) â€” bila J kosong hanya
     pilihan `Farhan`/`Arga`, setelah J terisi pilihan status satu langkah (status saat ini
     dan lompatan urutan `disabled`). Setelah sukses `load()` menyegarkan sidebar yang
     terbuka; pesan gagal tampil di bawah judul sidebar (`#drawerAlert`).
     Bila status `Sudah`, teks biasa durasi pengerjaan menyusul di samping chip
     (`#drawerDurasi`, `.drawer-durasi`), dihitung
     `durasiPengerjaan(item)` dari selisih `processingAt.ms` (L) ke `successAt.ms` (M)
     â€” kosong bila salah satu waktu tidak terbaca. Baris berikutnya: `Pemohon`
     (H) dan `Ditangani oleh` (J, badge berwarna; "Belum ditetapkan" bila kosong). Baris
     berikutnya memakai grid 2 kolom selebar isinya (`repeat(2, auto)`): chip `Tenggat`
     (+ sisa hari) dan chip `Jumlah` (E); tombol **Buka referensi** (C) `grid-column: 1 / -1`
     sehingga lebarnya = gabungan kedua chip, berbentuk kotak membulat hitam penuh
     (beda dari chip) dengan panah `â†—` di kanan, membuka tab baru
     (`target="_blank" rel="noopener"`), hanya bila C berisi URL http/https. Lalu blok
     `Konsep yang diminta` (D, `white-space: pre-wrap`) dan `Lokasi penyimpanan` (G).
     Kolom I (`createdAt`) sengaja tidak ditampilkan.
  2. **Pelacakan aktivitas** â€” tabel `.track` 3 kolom (Aktivitas | Keterangan | Waktu)
     dari `daftarAktivitas(item)`: `Petugas ditunjuk` (K, keterangan = nama petugas),
     `Status diperbarui` (L, keterangan `Proses`), `Status diperbarui` (M, keterangan
     `Sudah`), ditambah riwayat produk bernama sama: `Sudah pernah dibuat` (keterangan
     `Permintaan pertama`, waktu `pernahDibuat`) dan `Kembali diminta untuk dibuat`
     (keterangan `Permintaan berikutnya`, waktu `kembaliDiminta`). Urut waktu paling awal;
     hanya entri yang punya waktu yang tampil.
     Bila K, L, dan M kosong semua: "Ups, tampaknya permintaan ini belum disentuh samasekali".
  Field kosong lain tidak dirender; `Pemohon` juga disembunyikan bila H kosong.
- Perpindahan status **Proses â†’ Sudah** tidak langsung disimpan: `ubahStatus` di klien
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
  bukan membuka Explorer â€” lihat catatan batasan di bawah.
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
  `â€” Belum ada â€”` + `Lainnyaâ€¦`). Nilai diisi dari item (`tanggalIsoDariTeks` mengubah
  `dd/MM/yyyy` ke `yyyy-MM-dd`; `angkaKonten` mengambil angka dari teks jumlah). Tenggat
  minimum memakai `tanggalMinimumLokal()`, **kecuali** tanggal item lebih awal â€” tenggat
  lama tetap boleh disimpan. Simpan memanggil `ubahPermintaan(data)` dengan `data.baris`.
  **Hapus** membuka `#overlayHapus` (konfirmasi, Batal/Hapus permintaan); sukses â†’
  `tutupHapusModal()`, `tutupRincian()`, lalu `load()`.
  Server: `ubahPermintaan` hanya menulis Aâ€“E, H, N; `hapusPermintaan` memakai
  `sheet.deleteRow`. Keduanya menolak baris di luar `BARIS_AWAL_DATA..getLastRow()` dan
  baris yang kolom A-nya kosong. Status/lokasi/petugas/waktu tidak bisa diubah lewat edit.

## Riwayat keputusan
1. Versi awal memakai header baris 3, data mulai baris 4, deadline kolom C, nama di kolom A,
   dan deteksi kolom berdasarkan teks header.
2. Lalu ada filter: sembunyikan baris berstatus ketersediaan `false` serta baris tanpa nama produk.
3. Sekarang: skema kolom final Aâ€“G mulai baris 2, filter status-false dihapus, status menjadi
   tiga nilai (`Belum`/`Proses`/`Sudah`) dan ditampilkan sebagai titik + label.
4. Kolom H ditambahkan untuk nama peminta (ads), ditampilkan sebagai `Permintaan : [nama]`.
   Pengurutan diubah menjadi sisa waktu paling sedikit, lalu jumlah konten terbanyak.
5. Tanggal di sheet ditulis `dd/mm/yy` (mis. `23/11/26`) sehingga `keTanggal` harus
   menerima tahun 2 digit. Ditambahkan form tambah permintaan di halaman.
6. Form direvisi: status & lokasi dihapus (diisi manual), tenggat jadi date picker
   minimal H+2, kuantitas angka 1â€“6. Daftar direvisi: nama+badge satu baris dengan
   ellipsis, dan aksi cepat ubah status berurutan lewat tombol panah.
7. Kolom J `handle_by` ditambahkan: petugas `Farhan`/`Arga`. Selama J kosong, dropdown panah
   hanya menampilkan pilihan petugas berlabel **Ditangani oleh :**; status `Belum` tidak bisa
   dipindah sebelum J terisi (dijaga di klien dan server). Petugas tampil di sebelah pemohon.
8. Badge petugas dibedakan warna (Farhan cokelat, Arga teal) supaya sekali lihat kelihatan
   siapa yang menangani. Ditambahkan tombol panah kanan per baris yang membuka sidebar
   rincian dari kanan (`.drawer`), dengan latar gelap + blur di luar panel; klik area luar,
   tombol Ã—, atau Escape menutup sidebar.
9. Pelacakan waktu ditambahkan lewat kolom Kâ€“M (`handled_at`, `processing_at`, `success_at`),
   diisi server saat petugas ditunjuk dan saat status berubah. Sidebar rincian disusun ulang
   menjadi area **Informasi dasar** (Aâ€“J kecuali I) dan **Pelacakan aktivitas**
   (tabel Aktivitas/Keterangan/Waktu). `createdAt` (I) tidak lagi ditampilkan; referensi
   menjadi tombol ke tab baru.
10. Status di sidebar diubah jadi chip berwarna (dulu teks kecil), ditambah durasi
   pengerjaan Prosesâ†’Sudah untuk status `Sudah`, dan tombol referensi dibuat selebar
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
18. Alur Proses â†’ Sudah diberi modal lokasi: kolom G wajib diisi dan harus berada di HDD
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
   ceklis urgent diletakkan di tengah baris tenggatâ€“kuantitas, dan border daftar/kartu
   dibedakan untuk permintaan biasa/berulang/urgent. Pelacakan aktivitas menampilkan
   riwayat produk bernama sama (`Sudah pernah dibuat`, `Kembali diminta untuk dibuat`).
   Ditambahkan peringatan `#overlayUrgent` (Lewati/Lihat) sebelum menugaskan petugas bila
   masih ada permintaan urgent tanpa petugas; pilihan Lihat mengedipkan baris/kartu target
   Â±3 detik.
23. Sidebar rincian diberi dua ikon aksi: edit dan hapus. Edit memakai modal form terpisah
   (`#overlayEdit`) yang hanya menulis kolom isian (Aâ€“E, H, N) lewat `ubahPermintaan`,
   sedangkan hapus memakai konfirmasi (`#overlayHapus`) lalu `hapusPermintaan`
   (`deleteRow`). Status, lokasi, petugas, dan waktu pelacakan sengaja tetap hanya bisa
   diubah lewat alur yang sudah ada.
24. Form produk baru diberi gerbang duplikat: nama produk yang **mirip** dengan yang sudah
   pernah diminta (skor kemiripan â‰¥ 0,66, bukan hanya identik) atau link referensi yang sama
   memunculkan modal berisi kartu permintaan lama, dengan pilihan batalkan atau â€œproduk ini
   berbedaâ€. Pilihan berbeda wajib mengisi link referensi; link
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
27. Halaman performa diberi tab **Petugas** / **Konten** tepat di bawah divider chart, dengan
   gaya header tab browser (tab aktif menyambung ke panel). Panel Petugas tetap memuat
   rincian per petugas (judul `Rincian` dihapus karena sudah diwakili label tab); panel
   Konten awalnya masih placeholder (diisi pada keputusan 28). Perpindahan tab memakai
   animasi geser berarah: ke Konten masuk dari kanan, kembali ke Petugas masuk dari kiri.
28. Panel tab **Konten** diisi dari sheet `dataKonten`: konten dikelompokkan per produk dalam
   daftar expandable (`.konten-grup`), dan konten dari permintaan berulang dipisah ke area
   bertanda â€œPermintaan berulangâ€ di bawah data utama. Server kini mengirim `petugas`,
   `mulai`, `selesai`, `lead`, `paid`, dan `tayang` per baris konten. Grafik di atas tab ikut
   berganti: tab Petugas = pie konten selesai per petugas, tab Konten = top 5 konten dengan
   lead terbanyak lalu waktu pengerjaan tercepat.
29. Performa iklan konten dicatat kumulatif per baris `dataKonten`: modal **Catat** dari panel
   Konten meminta tanggal mulai tayang + tambahan lead/paid (ditambahkan ke nilai tersimpan,
   bukan menimpa). Kolom baru: J `paid`, K `tayang_at`. Batasan di klien dan server: tidak ada
   angka < 0, total paid tidak boleh melebihi total lead, tanggal tayang minimal hari konten
   dibuat (`processing_at`). Durasi â€œtayang sampai sekarangâ€ dihitung saat render.
30. Klasifikasi konten ditambahkan sebagai tab ketiga halaman performa dan dihitung otomatis
   di klien. `dataKonten` bertambah kolom L `biaya` (kumulatif, diisi modal **Catat** bersama
   lead/paid); CPA = total `biaya` / total `lead` (CPA lead, acuan klasifikasi; CPA paid
   hanya info). Penilaian dilakukan per **produk**
   (`produkKlasifikasi`): seluruh baris konten produk yang sama (maksimal 6) diakumulasikan,
   umur tayang memakai `tayang_at` paling awal. Aturannya ketat dan harus cocok persis:
   **Winning banget** = CPA <50rb + leads >400 + >1 bulan; **Agak winning** = CPA 50-55rb +
   leads 200-400 + 1 bulan; **Under winning** = CPA 55-59rb + leads 150-200 + 2 minggu.
   Bila 2 dari 3 acuan terpenuhi dan yang gagal CPA/leads, produk dicek sekali ke tingkat di
   bawahnya; gagal = **Anggeran**. Bila yang gagal hanya waktu: lebih cepat dari batas
   tingkat itu naik satu tingkat (maks Winning banget), lebih lambat = **Anggeran**. Data
   belum lengkap = **Belum dinilai**. Batas tiap dimensi ada di satu
   tempat di klien (`kelasCpaKonten`, `kelasLeadsKonten`, `kelasSustainableKonten`).
31. Pencatatan performa dipindah dari kolom kumulatif di `dataKonten` ke sheet `dataHarian`
   (keputusan #30 digantikan pada bagian penyimpanan performa). `dataKonten` kini 8 kolom
   (identitas/status saja); kolom Iâ€“L lama dihapus oleh `ambilAtauBuatSheetKonten()`.
   `dataHarian` menyimpan satu baris per konten per tanggal dengan tambahan hari itu, dan
   `catatHarianKonten` menambahkan ke baris tanggal yang sama (tidak menimpa) memakai
   `LockService`, sehingga total konten adalah akumulasi. Lama konten dihitung dari tanggal
   catatan paling awal sampai paling akhir, bukan dari satu kolom `tayang_at` yang dulu bisa
   tertimpa. Tidak ada migrasi data lama: data performa lama sengaja dikosongkan agar aturan
   klasifikasi bisa diuji ulang dari nol.
32. Orientasi lama catatan diubah: bukan lagi "tanggal catatan pertama sampai hari ini",
   melainkan "tanggal catatan pertama sampai tanggal catatan terakhir". `bacaHarianKonten()`
   mengirim `tayang` (paling awal) dan `terakhir` (paling akhir); klien memakai
   `rentangCatatan(tayang, terakhir)` untuk umur konten maupun produk, dan label UI menjadi
   `catatan n hari`. Ambang 2/3/14/30 hari tidak berubah.
33. Aturan klasifikasi untuk kegagalan dimensi waktu diperhalus dan jalur cepat â‰¤2 hari
   (`tingkatCepat`) dihapus. Bila 2 dari 3 acuan sebuah tingkat terpenuhi dan yang gagal
   hanya rentang catatan, arah selisihnya menentukan: lebih cepat dari batas tingkat itu
   naik satu tingkat (maks Winning banget), lebih lambat = Anggeran. Batas band ada di
   `BATAS_WAKTU_TINGKAT` (4-14, 15-30, >30 hari) dan hanya berlaku untuk dimensi waktu.

34. Tab **Konten** dan **Klasifikasi** digabung menjadi satu tab **Konten & klasifikasi**.
   Isinya satu halaman vertikal: rincian konten lebih dulu, lalu klasifikasi produk, dipisah
   hierarki judul dan garis halus. Grafik tab gabungan menampilkan top 5 konten. Kedua bagian
   dan barisnya memakai animasi masuk bertahap; buka/tutup grup konten memakai animasi keluar/masuk.
35. Pada bagian klasifikasi, area kategori ditampilkan berurutan: **Winning banget**, **Agak
   winning**, **Winning**, **Under perfome**, lalu **Anggeran**. **Belum dinilai** ditampilkan
   terpisah dengan pembatas visual. Pemetaan aturan lama saat ini menaruh kategori `under`
   pada **Under perfome**; aturan klasifikasi belum menghasilkan kategori **Winning**, sehingga
   area itu tetap kosong sampai ambangnya ditentukan.
36. Tampilan data tab **Konten & klasifikasi** dirapikan: baris konten memakai dua lapis
   (`.konten-baris-atas`: nama + badge status + tombol Catat; `.konten-baris-bawah`:
   petugas/durasi + statistik `.konten-stat` untuk Lead, Paid, Catatan); kepala grup punya
   subjudul `.konten-kepala-utama` dan bar progres `.konten-progres`. Baris klasifikasi
   menampilkan tiga sel metrik `.klas-metrik-item` (CPA lead, Leads, Catatan) berisi nilai
   dan label kelasnya, plus baris info paid/biaya/CPA paid; produk "Belum dinilai" memakai
   `.klas-alasan`. Aturan penilaian dilipat dalam `<details class="klas-aturan">`.
39. Kartu sebaran klasifikasi diberi warna per level lewat kelas `.perf-kartu.is-<kunci>`
   (`--warna` di border atas dan label): hijau tua (banget), hijau zaitun (agak), kuning tua
   (winning), oranye (under), merah (anggeran). Di halaman Performa, tombol **Kembali** pindah
   ke kiri judul (`.top-judul`) dan tombol **Catat performa** (`#catatPerforma`) mengisi
   posisi kanan `.top`; tombol ini membuka modal Catat performa dengan pilihan konten
   (`#pilihKontenPerforma`, diisi `isiPilihanKontenPerforma()` dari `semuaKonten()`), lalu
   `isiFormPerformaKonten()` memperbarui total, batas tanggal, dan nilai harian saat konten
   diganti. Tombol dinonaktifkan saat data belum ada/gagal dimuat.
41. Tab Petugas / Klasifikasi dipindah tepat di bawah judul halaman dan teks jumlah konten:
   `#performaTabArea` (baris tab) berada sebelum `#performaIsi`; panel tab ada di
   `#performaPanels` sesudah `#performaIsi`. `hr.perf-divider` dihapus. Keduanya
   ditampilkan/disembunyikan bersama lewat `aturTabPerforma()`. Kartu klasifikasi
   diperbesar (min-height 132px, padding 16px, nilai 30px, label 11px, satuan 11px,
   gap 10px) agar mengisi tab Klasifikasi; ukuran mobile mengecil di `max-width: 520px`.
40. Kartu klasifikasi diseragamkan: label `.perf-kartu-label` memakai `min-height: 2.6em`
   agar nilai tiap kartu sejajar, dan `.perf-kartu-grid` diberi `margin-top: 18px` sebagai
   jarak dari teks jumlah konten. Semua daftar kelompok klasifikasi di panel tab Klasifikasi
   dihapus (`buatGrupKlasifikasi`, `buatBarisKlasifikasi`, `metrikKlasifikasi`,
   `aturGulirKlasifikasi` beserta CSS `.klas-grup`/`.klas-daftar`/`.klas-metrik` dkk.).
   Gantinya tiap kartu bisa di-hover/difokus (`tabIndex = 0`) dan menampilkan popup
   `.perf-tip.klas-tip` berisi rincian produk kategori itu (pola `tampilkanTip`/
   `sembunyikanTip`; wadah `.perf-kartu-grid` ikut diberi `.is-tip`). Panel tab Klasifikasi
   kini hanya memuat ringkasan jumlah produk dan aturan penilaian.
42. Area panel tab Klasifikasi diubah judulnya menjadi **Detail klasifikasi** dan memuat
   6 tab (`.klas-tab`): **Belum dinilai** (paling awal, default `klasifikasiAktif = 'belum'`,
   direset di `bukaPerforma()`) lalu 5 kategori `KATEGORI_WINNING`. Tiap tab menampilkan
   tabel `.klas-tabel` dari `buatTabelKlasifikasi()`: untuk Belum dinilai kolom Produk,
   Konten, Alasan; untuk kategori dinilai kolom Produk, Konten, CPA lead, Leads, Catatan,
   Paid, Biaya, CPA paid (nilai + label kelas lewat `selKlasifikasi()`). Pemilihan tab
   memanggil `pindahKlasifikasi()` yang merender ulang lewat `renderKlasifikasiPerforma()`.
43. Tabel di Detail klasifikasi dibatasi 10 baris: `.klas-tabel-wrap.is-gulir` (bila
   baris > 10) mendapat `overflow-y: auto`, kepala tabel sticky, dan tinggi maksimum
   diukur `aturGulirTabelKlasifikasi()` dari baris ke-10 (dipanggil saat render, saat tab
   Klasifikasi dibuka, dan saat resize). Kemampuan hover kartu klasifikasi dihapus:
   `buatTipKlasifikasi()`, CSS `.klas-tip*`, `.perf-kartu:hover/:focus`, dan `.is-tip`
   pada `.perf-kartu-grid` dibuang; popup `.perf-tip` kembali hanya untuk tracker petugas.
38. Sebaran klasifikasi di atas tab diganti menjadi 5 kartu informasi sejajar
   (`.perf-kartu-grid` + `.perf-kartu`: nama kategori, jumlah produk, persen). Daftar
   **Belum dinilai** dibatasi 10 baris; bila lebih, `ul.klas-daftar.is-gulir` bisa digulir
   dan tinggi maksimumnya diukur `aturGulirKlasifikasi()` (dipanggil saat render, saat tab
   Klasifikasi dibuka, dan saat resize) plus catatan `.klas-gulir-info`.
44. Kolom P (`dataMaster`) ditambahkan untuk komentar/revisi pemohon dengan format array
    `[waktu | nama konten | isi]` seperti pola referensi di kolom C. Tombol **Catat
    komentar/revisi** hanya aktif di sidebar untuk permintaan `Sudah` yang kontennya sudah
    terdaftar di `dataKonten`; modal dua tahap (pilih konten lalu textarea) memakai flip;
    setelah ada komentar, area pelacakan berubah menjadi dua tab geser (Pelacakan aktivitas
    dan Komentar). Komentar dikelompokkan per konten dengan penanda titik tracker, plus
    ikon pensil (edit) dan tong sampah (hapus) di kiri waktu tiap komentar.
46. Halaman khusus **Komentar** (`section#komentar`) ditambahkan, dibuka lewat tombol ikon
    percakapan `#openKomentar` di `.top-actions` (di antara `#openSelesai` dan
    `#openPerforma`). Server mengirim mode `getPermintaan("komentar")`: permintaan yang punya
    komentar + permintaan `Sudah` yang punya konten (data konten dikirim tanpa data harian).
    Halaman dikelompokkan per produk (`.komentar-produk`), di dalamnya per permintaan (label
    hanya bila produk punya >1 permintaan berkomentar) lalu per konten memakai
    `buatDaftarKomentar()` yang sama dengan sidebar; urut berdasarkan komentar terbaru.
    Tombol kanan halaman ini **Catat komentar/revisi** (`#catatKomentarHalaman`, gaya
    `.btn-outline` sama dengan `+ Buat permintaan`) membuka `#overlayKomentar` dengan tahap
    tambahan `#komentarTahapPermintaan` (pilih produk dulu, lalu konten, lalu isi).
    Pilih produk tahap awal memakai dropdown kustom seperti form permintaan (tombol
    `#komentarPilihProdukBtn` + panel `#komentarPilihProdukPop` dengan pencarian
    `#komentarCariProduk` dan daftar `#komentarPilihProdukOpsi`; nilai di hidden input
    `#komentarPilihPermintaan`). Pilihan hanya permintaan berstatus `Sudah` yang punya
    konten di `dataKonten` (`bolehKomentar`).
    Edit/balas/hapus memakai modal dan fungsi yang sama dengan sidebar.
45. Komentar bisa dibalas lewat ikon panah balas di antara pensil dan tong sampah.
    Balasan ditulis server lewat `balasKomentar(baris, indeks, isi)` sebagai entri
    `[waktu | konten | isi | induk]` (induk = indeks komentar yang dibalas) dan memakai
    nama konten komentar induk. Di klien balasan ditampilkan menjorok di bawah komentar
    induk dan diberi tanda panah menurun berbelok ke kanan; balasan bisa dibalas lagi
    (menjorok lebih dalam). Batang menurun panah balasan memanjang ke atas sampai hampir
    menyentuh komentar induk (dipotong `overflow: hidden` pada `.komentar-balasan`);
    beberapa balasan untuk induk yang sama berbagi jalur batang yang bertumpukan.
    Garis pemisah antarkomentar dari `li`/`ul` bawaan direset (`border-bottom/top: 0`),
    hanya border kartu `.komentar-grup` per konten yang dipertahankan.
    Menghapus komentar ikut menghapus seluruh balasannya, dan indeks induk entri lain
    disesuaikan setelah penghapusan.
37. Tab kedua di area Performa kini hanya menampilkan **klasifikasi**: label tab menjadi
   **Klasifikasi**, bagian "Rincian konten" (`#performaKonten`, `renderKontenPerforma()`,
   `buatGrupKonten()`, `daftarKonten()`, `statKonten()`, `grupKontenBuka`) dihapus dari
   markup dan script. Grafik di atas tab untuk tab ini memakai `renderGrafikKlasifikasi()`
   (sebaran produk per kategori); `renderGrafikKonten()` dihapus. Aturan klasifikasi tidak
   berubah; status centang/catat konten tetap lewat modal Catat yang dibuka dari halaman lain.## Konvensi desain halaman
Minimalis monokrom: latar putih, teks `#111`, abu `#8a8a8a`/`#b3b3b3`, garis pemisah `#ececec`.
Lebar konten maksimal 640px, aksen hitam untuk pill mendesak dan tombol utama.
Warna di luar monokrom: chip status (kuning tua `Belum`, biru `Proses`, hijau `Sudah`) dan
badge petugas (`Farhan` cokelat `#8a4b2f`, `Arga` teal `#2f6b66`). Tanpa kartu/ikon/shadow
berlebihan, tanpa font eksternal. Bayangan besar hanya pada panel sidebar rincian dan
popover filter.

## Hal yang perlu dikonfirmasi / diketahui
- Sheet target sudah final: `SHEET_PERMINTAAN = "dataMaster"` (sebelumnya sempat memakai
  nama lama `listPermintaan`/`listPermintaanYanca`). Jangan tertukar dengan `yanca` pada
  `PEMINTA_TETAP` â€” itu nama advertiser pemohon, bukan nama sheet.
- Belum ada build/linter. Shell bash + `node` ternyata tersedia, jadi script inline `Index.html`
  bisa diekstrak lalu dicek dengan `node --check`; pengujian perilaku tetap lewat `clasp push`
  lalu membuka URL web app.
- Browser tidak bisa menjalankan File Explorer atau memeriksa apakah drive `E:` terpasang.
  Keputusan: tombol "Buka lokasi konten" **menyalin path** ke clipboard (label berubah
  "Lokasi disalin" 1,8 detik) untuk ditempel di address bar Explorer; tanpa install helper.
  Karena drive tidak bisa dideteksi, alert "ups, tampaknya kamu belum memasukan HDD ke
  perangkatmu" hanya muncul bila path tersimpan bukan `E:\` (data lama), bukan saat HDD
  benar-benar dicabut.

## Perubahan terbaru: unggah masal Meta Ads
Mode **Catat masal** pada halaman Performa menerima `.xlsx` atau `.csv`. Server membaca
kolom A (tanggal laporan), C (nama iklan), F (lead), dan M (jumlah dibelanjakan). Kode tanggal
`ddMMyy` di awal nama iklan dipakai untuk menyaring konten sumber terlebih dahulu; nama sisanya
dicocokkan dengan kemiripan nama. Pratinjau meminta pengguna memilih bila kandidat seri atau
kecocokannya lemah. Paid tambahan dikirim sebagai 0. Semua baris disimpan lewat
`catatHarianKontenMasal`, jadi catatan pada tanggal dan konten yang sama dijumlahkan dan validasi
tanggal tetap berlaku. Batas file 10 MB; parser XLSX memakai `Utilities.unzip`/`XmlService`,
parser CSV memakai UTF-8.

## Perubahan terbaru: referensi multi-tautan
Satu permintaan kini dapat menyimpan banyak tautan referensi produk dan tautan referensi konten
tanpa menambah kolom. Semua tautan ditulis di kolom C (referensi) dalam satu sel dengan penanda
kelompok: `produk: [tautan1],[tautan2]; konten: [tautan1]`. Bila salah satu kelompok kosong
ditulis `[]`; bila keduanya kosong sel dibiarkan kosong. Data lama berupa satu URL biasa tetap
dibaca sebagai referensi produk (`bacaReferensiSel` di server). Form tambah dan edit punya dua
daftar input (`#daftarReferensiProduk`, `#daftarReferensiKonten`; versi edit berawalan `edit`)
dengan tombol tambah masing-masing; referensi konten opsional (boleh kosong). Server mengirim
`referensiProduk` dan `referensiKonten` berupa array di item `getPermintaan`, form mengirim
`referensiProduk`/`referensiKonten` ke `tambahPermintaan`/`ubahPermintaan`, dan semua tautan
ditampilkan terpisah di sidebar, daftar, serta kartu gerbang duplikat (hanya tautan `http/https`
yang dirender sebagai link). Gerbang duplikat membandingkan seluruh tautan produk
(`adaTautanSama`).

## Perubahan terbaru: komentar/revisi (kolom P)
Kolom P `dataMaster` menampung komentar pemohon untuk konten yang sudah diproduksi.
Format satu sel: array `[waktu | nama konten | isi]` dipisah koma, waktu `dd/MM/yyyy HH:mm`
(zona waktu spreadsheet). Isi di-escape agar `[`, `]`, `|`, `\`, dan baris baru tidak memecah
data. Server: `bacaKomentarSel()`, `formatKomentarSel()`, `catatKomentar(baris, contentId, isi)`
(memakai `LockService`; menolak bila status bukan `Sudah`, konten tidak terdaftar di
`dataKonten`, atau konten bukan milik `request_id` baris itu; isi wajib, maks 2000 karakter).
`getPermintaan` mengirim `komentar` (array `{ waktu, konten, isi }`) di setiap item;
`tambahPermintaan` menulis sel P kosong; `ubahPermintaan` tidak menyentuh P.
Klien: di sidebar rincian, tepat di atas tabel pelacakan aktivitas ada tombol
**Catat komentar/revisi** yang hanya tampil bila `bolehKomentar(item)` (status `Sudah` dan
`item.konten` tidak kosong). Tombol membuka `#overlayKomentar` dua tahap dengan flip
(`tampilkanTahapKomentar()`): tahap pertama select konten wajib pilih, tahap kedua textarea
isi komentar. Setelah ada komentar, area pelacakan berubah menjadi dua tab `.drawer-tabs`
(**Pelacakan aktivitas** dan **Komentar**) yang bergeser memakai animasi `masuk-*`/`keluar-*`
saat diganti. Tab Komentar menampilkan komentar dikelompokkan per konten (satu kartu
`.komentar-grup` per nama konten, `kelompokKomentar()`), tiap komentar ditandai titik
di kiri tanpa garis penghubung; teks komentar di kiri (membungkus ke baris baru bila
panjang) dan di ujung kanan sebaris ada ikon lalu keterangan waktu. Ikon berurutan: pensil
(`#overlayKomentarEdit`, `ubahKomentar(baris, indeks, isi)`), panah balas
(`#overlayBalasKomentar`, `balasKomentar(baris, indeks, isi)`), dan tong sampah
(`#overlayHapusKomentar`, `hapusKomentar(baris, indeks)`). Balasan tampil menjorok di bawah
komentar induknya dengan tanda panah menurun berbelok ke kanan yang batang vertikalnya
memanjang hampir menyentuh komentar induk (`.komentar-panah::before`, 3000px, dipotong
`overflow: hidden` pada `.komentar-balasan`; balasan seinduk saling bertumpukan); struktur
pohon dibangun `indukSahKomentar()` dari field `induk`. Tanpa garis pemisah antarkomentar
(`border-bottom`/`border-top` bawaan `li`/`ul` direset); border kartu `.komentar-grup` tetap.
Indeks = urutan entri di array kolom P; ketiga
fungsi server memakai `LockService` dan tidak mengubah waktu/konten saat edit; hapus
komentar ikut menghapus balasannya.

## Perubahan terbaru: halaman komentar
Tombol ikon percakapan `#openKomentar` di header daftar membuka `section#komentar`
(`bukaHalamanKomentar()` / `tutupHalamanKomentar()`, Escape juga menutup). Data diambil dari
`getPermintaan("komentar")` dan disimpan di `cacheDaftar.komentar`; `load()` mengosongkan
cache itu dan memuat ulang bila halaman komentar sedang terbuka. `renderHalamanKomentar()`
menampilkan kartu produk (`.komentar-produk`, judul + jumlah komentar), lalu daftar
komentar per konten hasil `buatDaftarKomentar(item)` dengan aksi edit/balas/hapus yang sama.
Tombol `#catatKomentarHalaman` ("Catat komentar/revisi", `.btn-outline`) membuka modal
komentar dengan tahap pertama memilih produk/permintaan (`#komentarTahapPermintaan`,
`isiPilihanPermintaanKomentar()`, `lanjutKomentarPermintaan()`). Pilihan produk di tahap
itu memakai dropdown kustom `#komentarPilihProduk` (pencarian `#komentarCariProduk`) dan
hanya memuat permintaan `Sudah` yang punya konten (`bolehKomentar`).
