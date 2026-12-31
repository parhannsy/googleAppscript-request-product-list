# Skill / Resep Praktis

Kumpulan langkah untuk tugas yang sering muncul di project ini.

## 1. Menjalankan / menguji halaman
1. **Pengguna** yang menjalankan `clasp push` / Deploy (jangan dilakukan agen).
   **Penting untuk pengguna:** `clasp push` hanya memperbarui kode proyek (HEAD), bukan
   deployment. Deployment web app memakai snapshot versi, jadi setelah push perlu versi baru:
   `clasp deploy -i <deploymentId> -d "<deskripsi>"` (atau di editor: Deploy â†’
   Manage deployments â†’ Edit â†’ Version: New version). Tanpa ini, halaman baru bisa memanggil
   fungsi server yang belum ada di snapshot sehingga muncul
   `fungsi skrip tidak ditemukan : <namaFungsi>`.
2. Di Apps Script: **Deploy â†’ New deployment â†’ Web app**, Execute as *Me*,
   Who has access sesuai kebutuhan.
3. Buka URL deployment. Jika daftar kosong, cek `SHEET_PERMINTAAN` di `Kode.js`
   dan pastikan kolom A sheet terisi mulai baris 2.

Debug cepat dari editor: pilih fungsi `getPermintaan` â†’ Run â†’ lihat Execution log.
Log akan memuat error bila sheet tidak ditemukan atau header salah.

## 2. Menambah / menggeser kolom
1. Ubah konstanta `KOLOM` dan `KOLOM_AKHIR` di `Kode.js` (1 = A).
2. Tambahkan field di objek `items.push({...})` pada `getPermintaan` (contoh terbaru:
   `urgent` dari kolom N lewat `bacaBoolean`).
3. Tampilkan di `Index.html` lewat `renderItem` (pakai `fieldSpan(label, value)` untuk teks,
   dan pola `item.status` untuk bentuk khusus).
4. Perbarui tabel skema di `memory.md`.

## 3. Mengubah nama sheet
Ubah satu tempat: `SHEET_PERMINTAAN`. `getPermintaan`, `onEdit`, dan `aktifkanDatePicker`
otomatis mengikuti.

## 4. Mengubah aturan minimal deadline
Aturan H+2 ada di **tiga** tempat dan harus diubah bersamaan:
1. `onEdit` (validasi edit manual kolom B): `minDate.setUTCDate(minDate.getUTCDate() + 2)`.
2. `tenggatMinimum()` di `Kode.js` (validasi server untuk form).
3. `tanggalMinimumLokal()` di `Index.html` (atribut `min` date picker).
Jangan hanya mengandalkan atribut HTML: browser bisa dilewati, jadi server tetap memeriksa.
Aktifkan date picker sekali dari menu: jalankan `aktifkanDatePicker` (mengisi format dan validasi B2:B).

## 11. Menambah / mengubah petugas pengerjaan
- Pilihan ada di `PETUGAS_TETAP` (`Kode.js`) **dan** array `PETUGAS` (`Index.html`).
- Nilai disimpan apa adanya (`Farhan`/`Arga`) di kolom J; `tetapkanPetugas` mencocokkan
  tanpa peduli kapitalisasi lalu menulis bentuk bakunya.
- Aturan â€œharus ada petugas sebelum status berubahâ€ ada di dua tempat: menu bersama
  `isiMenuAksi` (dipakai dropdown panah di daftar **dan** chip status di sidebar) dan
  `ubahStatus` (penjaga server). Ubah keduanya bila aturannya bergeser.
- Menu aksi dibuat sekali di `isiMenuAksi`; jangan menulis ulang daftar pilihan di
  tempat lain, supaya daftar dan sidebar tidak pernah berbeda aturan.

## 12. Menambah status baru (mis. "Batal")
1. Tambah ke `STATUS_KONTEN` di `Kode.js` **dan** ke array `STATUS` di `Index.html`.
   Urutan array = urutan wajib; `ubahStatus` menolak perubahan yang melompati satu langkah.
2. Di `Index.html`, `statusValue()` mengembalikan `belum`/`proses`/`sudah` untuk pewarnaan;
   tambahkan kelas CSS `.status.<status>` (chip: warna teks + border + background) dan
   `.dot.<status>` (isi titik) untuk status baru.
3. Status `sudah` diperlakukan khusus: `render()` memindahkan barisnya ke area **Sudah**
   di bawah dan memberi kelas `is-done` (judul dicoret). Status baru yang juga dianggap
   selesai harus ditambahkan ke kondisi `statusValue(item.status) === 'sudah'`.

## 13. Sidebar rincian (tombol panah kanan)
- Setiap baris diakhiri tombol `.chev` (`â†’`) di dalam `.tail` (bersama tanggal + pill).
  Klik memanggil `bukaRincian(item)`.
- `isiRincian(item)` mengisi `#drawerTitle`, `#drawerStatus`, dan `#drawerBody`.
- Chip `#drawerStatus` (di dalam `#drawerStatusWrap`) adalah tombol: klik memanggil
  `isiMenuAksi(itemRincian, #drawerStatusMenu)`. Menu ditutup oleh klik di luar wrap,
  Escape, atau klik chip lagi. `render()` menyegarkan sidebar yang masih terbuka lewat
  `drawerBaris`, jadi jangan hapus blok penyegaran itu saat mengubah `render`.
  Body = `areaInformasiDasar(item)` + `areaPelacakan(item)`, masing-masing satu
  `section.detail-section` dengan judul `.detail-heading`. Menambah field baru = tambah
  satu baris/chip di `areaInformasiDasar`; kolom waktu baru = tambah entri di
  `daftarAktivitas` dan kolomnya di `KOLOM`/`getPermintaan`.
- Waktu pelacakan **hanya ditulis server**: `tetapkanPetugas` mengisi K (`handled_at`),
  `ubahStatus` â†’ `catatWaktu` mengisi L/M. Saat status mundur, `catatWaktu` menghapus
  waktu status yang ditinggalkan. Klien cuma membaca `handledAt`/`processingAt`/
  `successAt` (`null` atau `{ teks, ms }`) â€” jangan mengirim waktu dari browser.
- Animasi: `#drawerLayer` (fixed, `hidden` saat tertutup) diberi kelas `is-open`
  setelah `requestAnimationFrame`; CSS yang mengurus slide `.drawer` dan gelap + blur latar.
  Jangan hapus `requestAnimationFrame`, tanpa itu transisi tidak jalan.
- Penutup: klik area luar (`event.target === drawerLayer`), tombol `#closeDrawer`, Escape.
  Saat menutup, `is-open` dilepas lalu `hidden` dipasang setelah 260ms â€” Timer ini juga
  di-`clearTimeout` saat membuka lagi agar layer tidak mendadak hilang.
- Selama sidebar terbuka `body` memakai `overflow: hidden`; jangan lupa dikembalikan
  (`''`) di `tutupRincian`, kalau tidak halaman tidak bisa di-scroll.

## 6. Menyesuaikan tampilan
Semua warna/spasi lewat variabel CSS di `:root` pada `Index.html`. Jaga gaya minimalis:
satu warna aksen (hitam), garis pemisah tipis, tanpa shadow/kartu, lebar maksimal 640px.
Pengecualian warna: chip status dan badge petugas (lihat bagian 10).

## 7. Kalau data tidak muncul atau tampak tidak sinkron
Urutan pemeriksaan:
1. Pesan error di halaman (dari `{ ok: false }`) â†’ nama sheet salah.
2. `count` menampilkan "Belum ada permintaan" â†’ kolom A kosong mulai baris 2,
   atau `BARIS_AWAL_DATA` tidak sesuai.
3. Tanggal tenggat tampil tetapi tanpa pill sisa hari â†’ sel B tidak terbaca sebagai tanggal.
   `keTanggal()` sudah menerima Date, `dd/MM/yy`, `dd/MM/yyyy`, `yyyy-MM-dd`, dan teks tanggal lain;
   kalau tetap kosong, sel B benar-benar bukan tanggal (mis. `-`).
4. Tautan referensi hilang â†’ tidak ada isi `[...]` di kolom C atau tautan tidak diawali `http://` / `https://`; data lama berupa URL biasa tetap dibaca sebagai referensi produk.
5. Isi baris tampak tidak cocok dengan sheet â†’ halaman memang **mengurutkan ulang**
   (sisa waktu lalu jumlah), jadi urutan tidak sama dengan sheet. Cek kecocokan lewat
   field `baris` (nomor baris asli) pada objek item. Jika semua isi bergeser satu baris,
   pastikan `BARIS_AWAL_DATA` benar dan data sheet mulai baris 2.
6. Perubahan tidak terlihat di browser â†’ deployment web app masih versi lama;
   jalankan `clasp push` lalu Deploy â†’ Manage deployments â†’ edit â†’ New version.

## 8. Mengubah urutan daftar
Pengurutan ada di `items.sort(...)` dalam `getPermintaan`, sebelum `return`.
- Kunci pertama: `daysLeft` naik (paling mendesak di atas); item tanpa tanggal (`null`) selalu di bawah.
- Kunci kedua: `angkaDariTeks(b.jumlah) - angkaDariTeks(a.jumlah)` â†’ jumlah konten terbanyak dulu.
- Ingin prioritas lain? Ganti kunci kedua, atau tambahkan kunci ketiga sebelum `return`.

## 9. Menambah permintaan lewat form
Tombol **+ Buat permintaan** (`#openForm`) membuka `#overlay` di tahap pilihan
(`#stepPilih`): **Produk baru** (input nama teks) atau **Produk yang sudah ada**
(dropdown kustom `#pilihProduk` â€” tombol `#pilihProdukBtn` + panel `#pilihProdukPop`
berisi pencarian `#cariProduk` dan daftar `#pilihProdukOpsi` dari `isiPilihanProduk()`
/ `daftarProduk()` = nama unik `semuaItem`; nilai disimpan di hidden input `#namaLama`;
tombolnya nonaktif bila belum ada produk). Pencarian menyaring daftar lewat
`saringPilihanProduk()`, Enter memilih hasil pertama, Escape menutup dropdown.
Perpindahan tahap lewat `tampilkanTahap(tahap, arah)` yang menambah kelas `balik-masuk`
(ke form) atau `balik-kembali` (ke pilihan) untuk isi form, **dan** `kartu-masuk` /
`kartu-kembali` pada `.modal` sehingga kartu modalnya ikut berputar (`@keyframes
balik-*` di `.modal-flip`, `@keyframes kartu-balik-*` pada `.modal`). Tombol `â† Kembali`
(`#kembaliPilih`) kembali ke tahap pilihan.
Submit memanggil `tambahPermintaan(data)` dan setelah sukses `load()` memuat ulang daftar.
- Lokasi penulisan: `Math.max(sheet.getLastRow() + 1, BARIS_AWAL_DATA)` â€” selalu menempel
di bawah baris terakhir agar tidak ada baris kosong di tengah.
- `created_at` (I) diisi `new Date()` di server, bukan dari form, lalu diformat
`dd/MM/yyyy HH:mm:ss`.
- Field form: nama produk, konsep, satu baris `.field-row-tiga` berisi tenggat
(`type="date"`) + ceklis **Urgent** (kolom tengah, `grid-template-columns: 1fr auto 1fr`)
+ kuantitas (`type="number"` 1â€“6), dua daftar tautan referensi (produk dan konten opsional;
masing-masing punya tombol `+ Tambah tautan referensi ...`), advertiser pemohon. Di layar â‰¤520px
ketiganya ditumpuk. Status dan lokasi sengaja tidak ada di form (diisi manual), jadi
server menulis status `Belum` dan lokasi kosong.
- Ceklis `#urgent` memanggil `setUrgent(nyala)`: date picker dikosongkan + dinonaktifkan,
`required` dilepas, dan nilai dikirim sebagai `urgent` (ditulis ke kolom N). Tanpa ceklis,
tenggat wajib dan tetap divalidasi H+2. Item urgent boleh tanpa tenggat dan selalu
diurutkan paling atas; badge `.badge.urgent` / `.pill.urgent` berbunyi **Dahulukan**
(daftar, kartu grid, dan `Prioritas` di sidebar).
- Permintaan berulang: nama produk sama (abaikan besar/kecil huruf) â†’ bandingkan
`created_at` (I). Yang paling awal permintaan pertama, sisanya `berulang = true` dan
mendapat badge **R** (`.badge.ulang` di daftar, `.card-ulang` di pojok kartu grid,
`#drawerUlang` di sidebar). Perhitungan hanya di `getPermintaan`; klien hanya merender.
Server juga mengirim `pernahDibuat` / `kembaliDiminta` (`{ teks, ms }`) yang tampil di
pelacakan aktivitas sidebar sebagai **Sudah pernah dibuat** (keterangan
`Permintaan pertama`) dan **Kembali diminta untuk dibuat** (keterangan
`Permintaan berikutnya`). Tambahkan entri itu di `daftarAktivitas`, jangan mem-parse
`createdAt` di klien.
- Border pembeda jenis permintaan: biasa = `--line`, berulang `#d9a530` (`.is-ulang`),
urgent `#b00020` (`.is-urgent`); urgent menimpa berulang. Kelas ditambahkan lewat
`classList.add` di `renderItem`/`buatGrid` (jangan `className =`).
- Kuantitas divalidasi di klien (`min`/`max`) **dan** di server (`parseInt` 1â€“6),
  karena atribut HTML bisa dilewati.
- Tambah pilihan advertiser: ubah array `PEMINTA_TETAP` di `Kode.js` **dan** daftar
`<option>` di `#peminta` pada `Index.html` (nilai disimpan huruf kecil).
- Kolom baru di form: tambahkan input di `<form id="form">`, sertakan di objek `data`
pada handler submit, lalu baca di `tambahPermintaan` sesuai konstanta `KOLOM`.

## 14. Halaman performa, daftar selesai & filter
- Data daftar dari `getPermintaan(mode)`: `"aktif"` (default, Belum/Proses),
  `"selesai"` (hanya Sudah), `"semua"` (performa). `load()` memuat `modeDaftar`
  dan menyimpan hasil per mode di `cacheDaftar`; `#openSelesai` memindahkan
  aktif <-> selesai. Jangan menghapus penyaringan status di server.
- Filter **Pemohon**: lima nama tetap (`PEMOHON`, sama dengan `PEMINTA_TETAP`) + `__lain__`
  = pemohon di luar daftar. Pemohon kosong tidak termasuk `Lainnya`.
- Pagination: `perHalaman` (20/50/100) + `halamanAktif` dirender `gambarDaftar()` /
  `buatPager()`; potong setelah filter+urutan dan reset halaman saat filter/pencarian/mode
  berganti. Ganti ukuran halaman memakai `window.confirm` peringatan performa.
- Chip filter petugas `data-nilai="none"` (**Belum ada**) ditangani `cocokFilter`: nilai
  `none` berarti `handleBy` kosong, nilai lain dicocokkan huruf kecil. `Semua` tetap `""`.
- `#openPerforma` â†’ `bukaPerforma()` (sembunyikan `#headerDaftar` + `#app`, tampilkan
  `#performa`), ditutup `#tutupPerforma` atau Escape â†’ `tutupPerforma()`.
- `#openKomentar` (di antara `#openSelesai` dan `#openPerforma`) -> `bukaHalamanKomentar()`
  membuka `section#komentar`; ditutup `#tutupHalamanKomentar` atau Escape. Data dari
  `getPermintaan("komentar")` di `cacheDaftar.komentar`; `renderHalamanKomentar()`
  mengelompokkan per produk dan memakai ulang `buatDaftarKomentar(item)` untuk per konten.
  Tombol kanan `#catatKomentarHalaman` ("Catat komentar/revisi") membuka `#overlayKomentar`
  dengan tahap tambahan `#komentarTahapPermintaan` (pilih produk dulu lewat dropdown
  kustom `#komentarPilihProduk` dengan pencarian `#komentarCariProduk`, hanya permintaan
  `Sudah` yang punya konten). `getPermintaan(mode)`
  kini juga menerima `"komentar"`: item yang punya komentar + item `Sudah` yang punya konten.
- Angka `ringkasanPerforma()` atas `dataPerforma()` (cache `semua`; dimuat
  `bukaPerforma()` bila belum ada): hanya item `Sudah` yang J-nya terisi; qty
  dijumlahkan `angkaKonten()` (samakan dengan `angkaDariTeks` di `Kode.js` bila aturan
  angka berubah). Dipakai untuk panel Petugas; pie memakai baris konten.
- Pie `.perf-pie` memakai `conic-gradient` dengan `warnaPetugas()` (Farhan `#8a4b2f`,
  Arga `#2f6b66`, lainnya `#7a7a7a`) dan menghitung baris konten Sudah per
  `konten.petugas` (fallback `item.handleBy`). Jangan memakai `.perf-bar`/`.perf-chart`
  (sudah dihapus).
- Rincian petugas tidak memuat daftar produk. Tiap `.perf-row` berisi rata-rata waktu
  pengerjaan (`durasiTeks()` atas rata-rata `durasi` = selisih L->M item Sudah) dan
  `.perf-line` (lebar isi = `total` / `semua`; `semua` = qty seluruh status item ber-J
  petugas itu). Popup `.perf-tip` muncul saat hover/fokus tracker dan memisahkan daftar
  **Sudah** dan **Belum selesai** (Belum/Proses).
- Tab performa: `#tabPetugas` dan `#tabKonten` berada di bawah `hr.perf-divider`.
  `#tabKonten` menyatukan daftar expandable `renderKontenPerforma()` (`#performaKonten`)
  dan klasifikasi produk `renderKlasifikasiPerforma()` (`#performaKlasifikasi`) sebagai dua
  bagian vertikal di `#panelKonten`. Grafik berganti antara pie `.perf-pie` untuk Petugas
  dan top 5 `.perf-top` untuk Konten & klasifikasi. `renderPerforma()` mengisi rincian petugas,
  konten, dan klasifikasi setiap kali data segar. Pindah tab memakai `pindahTabPerforma()`
  (kelas `masuk-*`/`keluar-*`, `.perf-panels.is-geser` 280ms, arah dari `TAB_PERFORMA`) dan
  memanggil `renderGrafikPerforma(semuaKonten())`. Grup dan baris tampil bertahap; tutup/buka
  grup konten memakai `tutupBeranimasi()`/`bukaSegera()`.- Panel Konten: `semuaKonten()` meratakan `item.konten` (semua status), `kelompokKonten()`
  mengelompokkan per nama produk dan memisahkan permintaan berulang (`item.berulang`) ke
  `.konten-ulang`. Status buka grup disimpan di `grupKontenBuka` (kunci nama produk), jadi
  jangan mengganti kunci antar render. Top 5 memakai `lead` (kolom I `dataKonten`) lalu
  `durasiKonten()` (selisih `mulai`â†’`selesai` per baris konten).
- Tombol **Catat** di tiap baris konten membuka `#overlayPerformaKonten` (`.performa-overlay`).
  Form memilih **tanggal catatan** (default hari ini, min `processing_at`) lalu mengisi
  lead/paid/biaya **tambahan hari itu** (field selalu mulai dari 0); tanggal yang sudah ada
  ditampilkan di `#harianInfo` dari `konten.harian`, dan angka baru ditambahkan ke baris itu.
  `catatHarianKonten(contentId, tanggal, lead, paid, biaya)` menjumlahkan ke baris sheet
  `dataHarian` (`content_id`, `tanggal`) atau membuat baris baru â€” tidak pernah menimpa.
  Batasan wajib di klien dan
  server: bilangan bulat â‰¥ 0, total paid kumulatif â‰¤ total lead, tanggal â‰¥ `processing_at`
  dan â‰¤ hari ini. Setelah simpan: `tutupPerformaKontenModal()` lalu `muat('semua')`; lama
  catatan dihitung `rentangCatatan(tayang, terakhir)` â€” tanggal catatan paling awal sampai
  paling akhir, bukan sampai hari ini.
- Klasifikasi dihitung di klien per **produk** (`produkKlasifikasi`), bukan kolom sheet:
  lead/paid/biaya dijumlahkan dari seluruh baris konten produk itu, CPA = CPA lead = total
  biaya / total lead (CPA paid hanya info), lama catatan dari tanggal catatan paling awal sampai paling akhir. Aturan per
  tingkat: Winning banget =
  CPA <50rb + leads >400 + >1 bulan; Agak winning = CPA 50-55rb + leads 200-400 + 1 bulan;
  Under winning = CPA 55-59rb + leads 150-200 + 2 minggu. Bila 2 dari 3 acuan terpenuhi dan
  yang gagal CPA/leads, cek **sekali** ke tingkat di bawahnya; gagal = **Anggeran** (tidak
  turun dua tingkat). Bila yang gagal hanya rentang catatan: lebih cepat dari batas tingkat
  itu naik satu tingkat (maks Winning banget), lebih lambat = **Anggeran**. Data kurang
  (biaya/paid/tanggal catatan kosong) = grup **Belum dinilai**. Batas hanya diubah di
  `kelasCpaKonten`/`kelasLeadsKonten`/`kelasSustainableKonten`/`BATAS_WAKTU_TINGKAT`.
- `render()` memanggil `renderPerforma()` selama `halaman === 'performa'`; jangan hapus
  blok itu agar chart ikut segar setelah status diubah dari daftar/sidebar.
- Popup tracker diukur saat hover/fokus: bila `getBoundingClientRect().bottom` melewati
  `window.innerHeight`, `tampilkanTip()` menambah `.is-atas` supaya popup muncul di atas.
- Animasi: `naik-muncul` untuk elemen daftar/performa, `pop-muncul` untuk popover/menu,
  `modal-muncul` untuk form. Tutup elemen ber-`hidden` lewat `tutupBeranimasi(node,
  'is-tutup', ms)` dan buka lewat `bukaSegera(node)` â€” jangan set `hidden` langsung.
  `gambarDaftar(false)` dipakai saat mengetik pencarian agar daftar tidak berkedip.
## 16. Peringatan produk urgent sebelum menugaskan petugas
- Jangan memanggil `tetapkanPetugas()` langsung dari menu. Pakai
  `mintaTetapkanPetugas(item, petugas, pilihan)`.
- `urgentBelumTerpilih(item)` = item lain yang `urgent`, kolom J kosong, dan statusnya
  bukan `Sudah`. Bila ada, penugasan disimpan di `tugasTertunda` dan `#overlayUrgent`
  (`.urgent-overlay`, `z-index: 70`) dibuka dengan pesan:
  **â€œEits, tampaknya ada permintaan konten dengan tenggat urgent belum terpilih. lihat
  produk tersebut?â€** + tombol **Lewati** / **Lihat**.
- **Lewati** (`lewatiPeringatanUrgent`) menutup peringatan lalu menjalankan penugasan
  tertunda. Escape dan klik latar juga dianggap Lewati.
- **Lihat** (`lihatProdukUrgent`) mengosongkan pencarian + filter, menutup drawer/menu,
  menggambar ulang daftar, menggulir ke `[data-baris="<baris>"]`, lalu menambahkan
  `is-kedip` (5 Ã— 0,6 detik = Â±3 detik) dan melepasnya lewat `setTimeout` 3200 ms.
  Bila elemen tidak ditemukan, sidebar rincian item itu yang dibuka.
- Animasi kedip: `@keyframes kedip-baris` (latar + inset shadow) dan `kedip-kartu`
  (border + latar + shadow). Keduanya butuh `gambarDaftar(false)` agar tidak tertimpa
  animasi masuk `#app.animasi`.

## 15. Alur Proses â†’ Sudah (lokasi HDD)
- `ubahStatus` di klien mencegat status `Sudah` saat status sekarang `Proses`, menutup
  menu, lalu membuka `#overlayLokasi` lewat `bukaLokasiModal()`. Jangan memanggil
  `google.script.run.ubahStatus(...)` untuk Prosesâ†’Sudah tanpa parameter lokasi.
- Aturan "harus `E:\`" ada di **dua** tempat: `lokasiHddValid()` (`Index.html`) dan
  `AWALAN_LOKASI` (`Kode.js`). Ubah keduanya bersamaan bila aturan drive berubah.
- Server menulis kolom G lebih dulu, baru F + M (`catatWaktu`), dalam satu panggilan
  `ubahStatus(baris, "Sudah", lokasi)`; tanpa lokasi valid server menolak.
- Modal memakai kelas `.lokasi-overlay` (`z-index: 60`) supaya tetap di atas sidebar
  rincian (`z-index: 40`) saat dibuka dari chip status.
- Tombol "Buka lokasi konten" (`bukaFolder`) hanya **menyalin** path kolom G lewat
  `salinTeks()` (`navigator.clipboard` + cadangan `execCommand('copy')`), lalu label
  berubah "Lokasi disalin" 1,8 detik. Jangan menggantinya dengan
  `window.open('file:///...')`: browser memblokir navigasi ke file lokal dari halaman web,
  dan drive E: tidak bisa diperiksa dari JavaScript.

- Animasi masuk pada elemen yang memuat popup (`.perf-row`, `li` daftar) memakai
  `animation-fill-mode: backwards`, bukan `both`: `both` menyisakan stacking context
  sehingga `z-index` popup terkurung dan tertimpa baris berikutnya. Baris yang popup-nya
  terbuka diberi `.is-tip` (`position: relative; z-index: 3`) sampai fade-out selesai.

## 17. Edit & hapus permintaan (ikon di sidebar rincian)
- Dua ikon ada di `.drawer-head` dalam `.drawer-aksi`: `#editDrawer` (pensil) dan
  `#hapusDrawer` (tempat sampah, `.icon-btn.bahaya` berubah merah saat hover). Keduanya memakai
  `itemRincian`, jadi jangan hapus penugasan variabel itu di `isiRincian`.
- **Edit** (`bukaEditModal(item)`) mengisi `#formEdit` dari item lalu membuka
  `#overlayEdit` (`.edit-overlay`, `z-index: 60`, di atas drawer 40). Field: nama, konsep,
  tenggat + ceklis urgent + kuantitas (`.field-row-tiga`), referensi, peminta. Tenggat
  diprefill lewat `tanggalIsoDariTeks()` dan `min` memakai tanggal item bila lebih awal
  dari `tanggalMinimumLokal()` â€” jangan paksa H+2 untuk tanggal lama yang tinggal sehari.
  Submit = `ubahPermintaan({ baris, nama, tenggat, referensiProduk, referensiKonten, konsep,
  jumlah, peminta, urgent })`.
- **Hapus** (`bukaHapusModal(item)`) hanya konfirmasi; `#submitHapus` memanggil
  `hapusPermintaan(item.baris)` lalu `tutupHapusModal()`, `tutupRincian()`, `load()`.
  Setelah `deleteRow`, nomor baris item lain bergeser â€” jangan menyimpan `baris` lama:
  selalu ambil ulang dari hasil `getPermintaan`.
- Server `ubahPermintaan` menulis **hanya** Aâ€“E, H, N dan `hapusPermintaan` memakai
  `sheet.deleteRow`. Jangan menambahkan penulisan F/G/Iâ€“M di sana; status, lokasi,
  petugas, dan waktu punya alur sendiri (`ubahStatus`, `tetapkanPetugas`, `catatWaktu`).
  Keduanya menolak baris yang kolom A-nya kosong (bukan data permintaan).
- Escape menutup `#overlayHapus` lalu `#overlayEdit` sebelum drawer; handler Escape ada di
  daftar `keydown` yang sama, jadi tambahkan pengecekan baru di urutan yang sama.

## 10. Aksi cepat status & nama satu baris
- Setiap item punya tombol `â–¾` (`.quick-btn`) sebelum nama produk.
- Bila kolom J (`handle_by`) kosong, menu hanya berisi label **Ditangani oleh :** +
  pilihan `Farhan`/`Arga` â†’ memanggil `tetapkanPetugas(baris, nama)`. Server menolak
  nama selain `PETUGAS_TETAP`. Setelah tersimpan, `load()` merender ulang dan menu
  berikutnya berisi status.
- Bila J sudah terisi, menu menampilkan `Belum`/`Proses`/`Sudah` (`.quick-menu`).
  Pilihan yang melompati urutan di-`disabled`.
- Aksi memanggil `ubahStatus(baris, statusBaru)` di `Kode.js`, yang membaca status sekarang
  dari kolom F **dan** petugas dari kolom J: status `Belum` dengan J kosong ditolak,
  selisih lebih dari satu langkah juga ditolak. Setelah sukses halaman memanggil `load()`;
  tidak ada update DOM manual.
- Baris dengan kolom F kosong dianggap `Belum`, jadi aksi cepat tetap bisa dipakai setelah
  petugas diisi.
- Badge petugas tampil setelah badge pemohon dengan `.tie` (`ðŸ”—`) di antaranya;
  kelasnya `.badge.petugas` + kelas warna per nama dari `petugasKelas()`
  (`.farhan`, `.arga`). Petugas baru di `PETUGAS` otomatis tanpa warna â€”
  tambahkan `.badge.petugas.<nama>` di CSS bila perlu warna sendiri.
- Nama produk dipotong dengan CSS, bukan JavaScript: `.title` `nowrap` + `overflow: hidden`
  + `text-overflow: ellipsis`, `.head` `flex-wrap: nowrap`, badge `flex-shrink: 0`.
  Nama penuh ada di `judul.title`, jadi jangan hapus baris itu saat mengubah `renderItem`.
  Kalau nama dan badge masih turun baris, periksa `.head` yang kembali `flex-wrap: wrap`.
- Menu ditutup oleh klik di luar (`.quick`) dan tombol Escape lewat `closeMenus()`.
- Chip status berwarna: `.status.belum` (kuning tua), `.status.proses` (biru),
  `.status.sudah` (hijau); dot memakai `currentColor` + `background` senada.
- Baris `Sudah` dicoret lewat `.is-done .title { text-decoration: line-through }` dan
  dimasukkan ke `<section>` berjudul **Sudah** pada `render()`, bukan lewat pengurutan server.
  Karena itu status kembali ke `Proses` akan memindahkan baris ke daftar aktif saat reload.

## 18. Catatan performa harian (`dataHarian`)
- `dataKonten` hanya berisi 8 kolom identitas/status. Jangan menambahkan lead/paid/biaya kembali
  ke sana; metrik disimpan di sheet `dataHarian` (`HEADER_HARIAN`): `tanggal`, `content_id`,
  `request_id`, `lead`, `paid`, `biaya`, `dicatat_at`.
- Satu baris = satu konten pada satu tanggal, dan angkanya adalah **tambahan hari itu**.
  `catatHarianKonten()` mencari baris dengan `content_id` + tanggal yang sama lalu
  **menjumlahkan** angka baru ke baris itu (bukan menimpanya); tanggal baru membuat baris
  baru. Riwayat harian tidak boleh dihapus karena total konten adalah akumulasi perjalanan.
  Gunakan `LockService` seperti di fungsi itu; jangan melakukan read-modify-write tanpa lock.
- Agregasi dibaca `bacaHarianKonten()`: total per `content_id`, tanggal paling awal sebagai
  `tayang`, dan daftar `harian` untuk prefill modal. Kontrak ke klien tetap membawa `lead`,
  `paid`, `biaya`, `tayang`, dan `harian` per baris konten. `bacaKontenPerPermintaan` hanya
  membaca `dataHarian` untuk mode `semua`; jangan memaksanya membaca di daftar aktif/selesai.
- Saat `siapkanIndeksDanSheetKonten()` dijalankan, `ambilAtauBuatSheetKonten()` menulis header
  8 kolom lalu menghapus kolom setelah H (Iâ€“L lama), dan `ambilAtauBuatSheetHarian()` membuat
  sheet harian. Tidak ada migrasi total lama; data performa lama memang dikosongkan.
- Validasi server: tanggal tidak boleh sebelum `processing_at` konten atau melewati hari ini,
  angka bilangan bulat â‰¥ 0, dan total paid kumulatif tidak boleh melebihi total lead.


## 19. Unggah masal performa Meta Ads
- Mode **Catat masal** menerima `.xlsx` atau `.csv` (maksimal 10 MB), bukan lagi input baris manual. Kolom A = tanggal laporan, C = nama iklan/konten, F = lead, M = pengeluaran.
- Nama di kolom C diawali kode tanggal `ddMMyy` seperti `021226`; kode ini menyaring kandidat di `dataKonten` sebelum kemiripan nama dipakai. Pasangan ambigu atau skor rendah perlu dipilih pengguna di pratinjau.
- `paid` tambahan selalu dikirim sebagai 0. Pencatatan memakai `catatHarianKontenMasal` agar pasangan content/tanggal yang sama dijumlahkan. Aturan tanggal minimum konten tetap berlaku.
- Parser CSV/XLSX berada di `bacaFileMetaAds()`/helper pada `Kode.js`. Jangan menjalankan `clasp push` atau deploy; pengguna yang melakukannya.
