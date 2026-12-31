// ===== KONFIGURASI =====

const SHEET_PERMINTAAN = "dataMaster";
const BARIS_AWAL_DATA = 2; // data mulai baris 2 (baris 1 = judul kolom)
const KOLOM_AKHIR = 16; // kolom A..P (O = request_id, P = komentar)
const SHEET_KONTEN = "dataKonten";
const SHEET_HARIAN = "dataHarian";

// Pemetaan kolom. 1 baris (A sampai H) = 1 data utuh.
const KOLOM = {
  nama: 1, // A - nama produk
  tenggat: 2, // B - tanggal tenggat pengerjaan
  referensi: 3, // C - URL referensi produk
  konsep: 4, // D - permintaan konsep khusus
  jumlah: 5, // E - jumlah konten yang diinginkan
  status: 6, // F - status ketersediaan konten
  lokasi: 7, // G - lokasi penyimpanan konten
  peminta: 8, // H - nama peminta (ads)
  createdAt: 9, // I - created_at
  handleBy: 10, // J - petugas yang menangani (Farhan / Arga)
  handledAt: 11, // K - waktu petugas ditunjuk
  processingAt: 12, // L - waktu status berubah menjadi Proses
  successAt: 13, // M - waktu status berubah menjadi Sudah
  urgent: 14, // N - isUrgent (true = urgent / harus didahulukan)
  requestId: 15, // O - ID tetap permintaan
  komentar: 16, // P - array komentar/revisi pemohon
};

// dataKonten hanya menyimpan identitas dan status konten. Performa harian
// (lead, paid, biaya) ada di sheet dataHarian, satu baris per konten per tanggal.
const HEADER_KONTEN = ["content_id", "request_id", "nama_konten", "status", "petugas", "processing_at", "success_at", "lokasi"];
const HEADER_HARIAN = ["tanggal", "content_id", "request_id", "lead", "paid", "biaya", "dicatat_at"];

// Format tampilan kolom waktu pelacakan (K..M)
const FORMAT_WAKTU = "dd/MM/yyyy HH:mm";
const FORMAT_TANGGAL = "dd/MM/yyyy";

const STATUS_KONTEN = ["Belum", "Proses", "Sudah"];

// Lokasi penyimpanan konten harus di HDD (drive E:), mis. E:\Konten\Video
const AWALAN_LOKASI = /^e:[\\/]/i;

// Pilihan petugas pengerjaan (kolom J).
const PETUGAS_TETAP = ["Farhan", "Arga"];


// ===== WEB APP =====

function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Daftar Permintaan Produk")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// `mode` menentukan kumpulan data yang dikirim ke klien:
// - "aktif" (default): status bukan Sudah (Belum + Proses) untuk daftar utama
// - "selesai": hanya status Sudah (tombol daftar selesai)
// - "semua": seluruh status (khusus halaman performa)
// - "komentar": permintaan yang punya komentar + permintaan Sudah yang punya
//   konten (khusus halaman komentar)
function getPermintaan(mode) {
  const hanya = mode === "selesai" || mode === "semua" || mode === "komentar" ? mode : "aktif";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < BARIS_AWAL_DATA) {
    return { ok: true, items: [], produk: [] };
  }

  const timezone = ss.getSpreadsheetTimeZone();
  const jumlahBaris = lastRow - BARIS_AWAL_DATA + 1;

  const lebarKolom = Math.min(KOLOM_AKHIR, sheet.getMaxColumns());
  const values = sheet.getRange(BARIS_AWAL_DATA, 1, jumlahBaris, lebarKolom).getValues();
  const displays = sheet.getRange(BARIS_AWAL_DATA, 1, jumlahBaris, lebarKolom).getDisplayValues();

  const tanggalHariIni = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const todayMs = Date.parse(tanggalHariIni + "T00:00:00Z");

  const items = [];
  const waktuCreate = []; // created_at (epoch) tiap item, sejajar dengan `items`
  const kontenPerPermintaan = bacaKontenPerPermintaan(ss, timezone, hanya === "semua");

  for (let r = 0; r < displays.length; r++) {
    // Hanya baris yang kolom A-nya terisi yang ditampilkan
    const nama = String(displays[r][KOLOM.nama - 1]).trim();
    if (nama === "") continue;

    // Sel tenggat bisa berupa tanggal asli atau teks; keduanya tetap dihitung sisa harinya.
    let tenggat = String(displays[r][KOLOM.tenggat - 1]).trim();
    let daysLeft = null;

    const tenggatCell =
      keTanggal(values[r][KOLOM.tenggat - 1]) ||
      keTanggal(displays[r][KOLOM.tenggat - 1]);

    if (tenggatCell) {
      const iso = Utilities.formatDate(tenggatCell, timezone, "yyyy-MM-dd");
      tenggat = Utilities.formatDate(tenggatCell, timezone, "dd/MM/yyyy");
      daysLeft = Math.round((Date.parse(iso + "T00:00:00Z") - todayMs) / 86400000);
    }

    // Kolom C berisi array tautan bertanda: produk: [..],[..]; konten: [..]
    const referensi = bacaReferensiSel(displays[r][KOLOM.referensi - 1]);

    items.push({
      nama: nama,
      tenggat: tenggat,
      daysLeft: daysLeft,
      referensiProduk: referensi.produk,
      referensiKonten: referensi.konten,
      konsep: String(displays[r][KOLOM.konsep - 1]).trim(),
      jumlah: String(displays[r][KOLOM.jumlah - 1]).trim(),
      status: rapikanStatus(displays[r][KOLOM.status - 1]),
      lokasi: String(displays[r][KOLOM.lokasi - 1]).trim(),
      peminta: String(displays[r][KOLOM.peminta - 1]).trim(),
      createdAt: String(displays[r][KOLOM.createdAt - 1]).trim(),
      handleBy: String(displays[r][KOLOM.handleBy - 1]).trim(),
      // Waktu pelacakan: null bila sel kosong / belum pernah terjadi
      handledAt: keWaktu(values[r][KOLOM.handledAt - 1], displays[r][KOLOM.handledAt - 1], timezone),
      processingAt: keWaktu(values[r][KOLOM.processingAt - 1], displays[r][KOLOM.processingAt - 1], timezone),
      successAt: keWaktu(values[r][KOLOM.successAt - 1], displays[r][KOLOM.successAt - 1], timezone),
      urgent: bacaBoolean(values[r][KOLOM.urgent - 1], displays[r][KOLOM.urgent - 1]),
      requestId: String(displays[r][KOLOM.requestId - 1] || "").trim(),
      komentar: bacaKomentarSel(displays[r][KOLOM.komentar - 1]),
      konten: [],
      // Riwayat produk bernama sama; diisi di bawah dari created_at
      pernahDibuat: null, // created_at permintaan paling awal (untuk item berulang)
      kembaliDiminta: null, // created_at permintaan berikutnya (untuk item yang lebih lama)
      baris: BARIS_AWAL_DATA + r, // nomor baris asli di sheet (untuk cek sinkronisasi)
    });

    // Jam pada teks tampilan dibuang agar "dd/MM/yyyy HH:mm:ss" tetap terbaca
    const createdCell =
      keTanggal(values[r][KOLOM.createdAt - 1]) ||
      keTanggal(String(displays[r][KOLOM.createdAt - 1]).replace(/\s+\d{1,2}[:.]\d{2}.*$/, ""));
    waktuCreate.push(createdCell ? createdCell.getTime() : null);
  }

  items.forEach(function (item) {
    item.konten = kontenPerPermintaan[item.requestId] || [];
  });

  // Tandai permintaan berulang: bila ada nama produk yang sama (tanpa beda besar/kecil
  // huruf), created_at paling awal dianggap permintaan pertama; item dengan created_at
  // lebih baru mendapat `berulang = true` dan badge "R" di klien.
  const createdPertama = {};
  items.forEach(function (item, i) {
    const ms = waktuCreate[i];
    if (typeof ms !== "number") return;
    const kunci = item.nama.toLowerCase();
    if (!(kunci in createdPertama) || ms < createdPertama[kunci]) createdPertama[kunci] = ms;
  });

  items.forEach(function (item, i) {
    const ms = waktuCreate[i];
    const kunci = item.nama.toLowerCase();
    item.berulang = typeof ms === "number" && kunci in createdPertama && ms > createdPertama[kunci];
  });

  // Riwayat produk bernama sama untuk pelacakan aktivitas:
  // - item berulang mendapat `pernahDibuat` = created_at permintaan paling awal
  // - item yang lebih lama mendapat `kembaliDiminta` = created_at permintaan
  //   berikutnya yang lebih baru ("Kembali diminta untuk dibuat").
  const kelompokCreated = {};
  items.forEach(function (item, i) {
    const ms = waktuCreate[i];
    if (typeof ms !== "number") return;
    const kunci = item.nama.toLowerCase();
    if (!kelompokCreated[kunci]) kelompokCreated[kunci] = [];
    kelompokCreated[kunci].push({ item: item, ms: ms });
  });

  Object.keys(kelompokCreated).forEach(function (kunci) {
    const daftar = kelompokCreated[kunci].sort(function (a, b) {
      return a.ms - b.ms;
    });

    daftar.forEach(function (baris, i) {
      if (i > 0) baris.item.pernahDibuat = keWaktuDariMs(daftar[0].ms, timezone);
      if (i < daftar.length - 1) baris.item.kembaliDiminta = keWaktuDariMs(daftar[i + 1].ms, timezone);
    });
  });

  // Urutkan: sisa waktu paling sedikit di atas (yang tanpa tanggal di bawah),
  // lalu jumlah konten terbanyak lebih dulu.
  items.sort(function (a, b) {
    // Permintaan urgent selalu di atas, termasuk yang tanpa tenggat
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;

    const aAdaTenggat = a.daysLeft !== null;
    const bAdaTenggat = b.daysLeft !== null;

    if (aAdaTenggat !== bAdaTenggat) return aAdaTenggat ? -1 : 1;
    if (aAdaTenggat && a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;

    return angkaDariTeks(b.jumlah) - angkaDariTeks(a.jumlah);
  });

  // Hanya kumpulan data yang diminta yang dikirim ke klien. Perhitungan
  // `berulang` dan riwayat produk di atas tetap memakai seluruh baris, jadi
  // badge tidak berubah karena penyaringan ini.
  const daftar = hanya === "semua" ? items : items.filter(function (item) {
    if (hanya === "komentar") {
      return item.komentar.length > 0 || (item.status === "Sudah" && item.konten.length > 0);
    }
    return hanya === "selesai" ? item.status === "Sudah" : item.status !== "Sudah";
  });

  // Nama produk unik dari SELURUH data, untuk pilihan "Produk yang sudah ada".
  // Hanya teks nama (bukan data utuh), jadi muatannya kecil.
  const produk = [];
  const terlihatProduk = {};
  items.forEach(function (item) {
    const kunci = item.nama.toLowerCase();
    if (terlihatProduk[kunci]) return;
    terlihatProduk[kunci] = true;
    produk.push(item.nama);
  });

  return {
    ok: true,
    items: daftar,
    produk: produk.sort(function (a, b) { return a.localeCompare(b); }),
  };
}

function bacaKontenPerPermintaan(ss, timezone, denganPerforma) {
  const sheet = ss.getSheetByName(SHEET_KONTEN);
  const hasil = {};
  if (!sheet || sheet.getLastRow() < 2) return hasil;

  // Riwayat harian hanya dibutuhkan halaman performa; daftar aktif/selesai
  // tidak perlu membaca seluruh sheet dataHarian.
  const harian = denganPerforma === false ? {} : bacaHarianKonten(ss);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADER_KONTEN.length).getValues();
  rows.forEach(function (row) {
    const requestId = String(row[1] || "").trim();
    const id = String(row[0] || "").trim();
    if (!requestId) return;
    if (!hasil[requestId]) hasil[requestId] = [];
    const performa = harian[id] || { lead: 0, paid: 0, biaya: 0, tayang: "", terakhir: "", harian: [] };
    hasil[requestId].push({
      id: id,
      nama: String(row[2] || ""),
      status: String(row[3] || "Proses"),
      petugas: String(row[4] || "").trim(),
      mulai: waktuKonten(row[5], timezone),
      selesai: waktuKonten(row[6], timezone),
      lead: performa.lead,
      paid: performa.paid,
      biaya: performa.biaya,
      tayang: performa.tayang,
      terakhir: performa.terakhir,
      harian: performa.harian,
      lokasi: String(row[7] || "")
    });
  });
  return hasil;
}

// Baca sheet dataHarian dan jumlahkan per content_id. `tayang` = tanggal
// catatan paling awal, `terakhir` = tanggal catatan paling akhir; rentang
// keduanya = lama konten dicatat (perjalanan, bukan sejak hari ini).
// `harian` = rincian per tanggal untuk rujukan modal Catat.
function bacaHarianKonten(ss) {
  const sheet = ss.getSheetByName(SHEET_HARIAN);
  const hasil = {};
  if (!sheet || sheet.getLastRow() < 2) return hasil;

  const timezone = ss.getSpreadsheetTimeZone();
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADER_HARIAN.length).getValues();

  rows.forEach(function (row) {
    const id = String(row[1] || "").trim();
    const tanggal = keTanggal(row[0]);
    if (!id || !tanggal) return;

    const iso = Utilities.formatDate(tanggal, timezone, "yyyy-MM-dd");
    if (!hasil[id]) {
      hasil[id] = { lead: 0, paid: 0, biaya: 0, tayangIso: "", akhirIso: "", harian: [] };
    }

    const lead = angkaDariTeks(row[3]);
    const paid = angkaDariTeks(row[4]);
    const biaya = angkaDariTeks(row[5]);
    const isi = hasil[id];
    isi.lead += lead;
    isi.paid += paid;
    isi.biaya += biaya;
    isi.harian.push({
      tanggal: Utilities.formatDate(tanggal, timezone, FORMAT_TANGGAL),
      lead: lead,
      paid: paid,
      biaya: biaya
    });
    if (!isi.tayangIso || iso < isi.tayangIso) isi.tayangIso = iso;
    if (!isi.akhirIso || iso > isi.akhirIso) isi.akhirIso = iso;
  });

  const keTeksTanggal = function (iso) {
    return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "";
  };

  Object.keys(hasil).forEach(function (id) {
    const isi = hasil[id];
    isi.harian.sort(function (a, b) {
      return tanggalIso(a.tanggal).localeCompare(tanggalIso(b.tanggal));
    });
    isi.tayang = keTeksTanggal(isi.tayangIso);
    isi.terakhir = keTeksTanggal(isi.akhirIso);
    delete isi.tayangIso;
    delete isi.akhirIso;
  });

  return hasil;
}

// dd/MM/yyyy -> yyyy-MM-dd (untuk mengurutkan rincian harian)
function tanggalIso(teks) {
  const bagian = String(teks || "").split("/");
  return bagian.length === 3 ? bagian[2] + "-" + bagian[1] + "-" + bagian[0] : "";
}

// Sel waktu di sheet dataKonten bisa berupa Date atau teks.
function waktuKonten(nilai, timezone) {
  if (nilai instanceof Date && !isNaN(nilai.getTime())) return keWaktu(nilai, "", timezone);
  if (typeof nilai === "string" && nilai.trim()) return keWaktu(null, nilai, timezone);
  return null;
}

// Menyeragamkan status menjadi Belum / Proses / Sudah
function rapikanStatus(nilai) {
  const teks = String(nilai || "").trim();
  if (teks === "") return "";

  const cocok = STATUS_KONTEN.filter(function (status) {
    return status.toLowerCase() === teks.toLowerCase();
  })[0];

  return cocok || teks;
}

// Baca sel boolean (N isUrgent). Nilai sel bisa true asli atau teks TRUE/ya/1/v.
function bacaBoolean(nilai, teksTampil) {
  if (nilai === true) return true;

  const teks = String(teksTampil == null ? nilai || "" : teksTampil).trim().toLowerCase();
  return ["true", "ya", "yes", "1", "v", "\u2713"].indexOf(teks) !== -1;
}

// Baca sel waktu pelacakan (K/L/M): Date asli atau teks. Hasil { teks, ms } atau null bila kosong.
function keWaktu(nilai, teksTampil, timezone) {
  if (nilai instanceof Date && !isNaN(nilai.getTime())) {
    return {
      teks: Utilities.formatDate(nilai, timezone, FORMAT_WAKTU),
      ms: nilai.getTime(),
    };
  }

  const teks = String(teksTampil || "").trim();
  if (teks === "") return null;

  const cadangan = keTanggal(teks);
  return { teks: teks, ms: cadangan ? cadangan.getTime() : null };
}

// Ubah epoch milidetik menjadi bentuk waktu pelacakan { teks, ms }
function keWaktuDariMs(ms, timezone) {
  if (typeof ms !== "number") return null;

  return {
    teks: Utilities.formatDate(new Date(ms), timezone, FORMAT_WAKTU),
    ms: ms,
  };
}

// Ambil angka pertama pada teks jumlah, mis. "3 video" -> 3, "1.000" -> 1000
function angkaDariTeks(nilai) {
  const teks = String(nilai || "").replace(/\./g, "");
  const cocok = teks.match(/\d+/);
  return cocok ? parseInt(cocok[0], 10) : 0;
}

// Baca nilai sel sebagai tanggal: Date, dd/MM/yyyy, yyyy-MM-dd, atau teks tanggal lain.
function keTanggal(nilai) {
  if (nilai instanceof Date && !isNaN(nilai.getTime())) return nilai;
  if (typeof nilai !== "string") return null;

  const teks = nilai.trim();
  if (teks === "") return null;

  // dd/MM/yyyy atau dd/MM/yy (mis. 23/11/26)
  let cocok = teks.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/);
  if (cocok) {
    const hari = +cocok[1];
    const bulan = +cocok[2];
    let tahun = +cocok[3];

    if (cocok[3].length === 2) tahun += tahun < 70 ? 2000 : 1900;
    if (hari < 1 || hari > 31 || bulan < 1 || bulan > 12) return null;

    return new Date(Date.UTC(tahun, bulan - 1, hari));
  }

  cocok = teks.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (cocok) {
    return new Date(Date.UTC(+cocok[1], +cocok[2] - 1, +cocok[3]));
  }

  const cadangan = new Date(teks);
  return isNaN(cadangan.getTime()) ? null : cadangan;
}


// ===== REFERENSI (TAUTAN) =====
// Kolom C menyimpan dua kelompok tautan dalam satu sel:
//   produk: [https://a],[https://b]; konten: [https://c]
// Data lama berupa URL biasa dibaca sebagai referensi produk.
function pecahArrayTautan(teks) {
  const mentah = String(teks || "").trim();
  if (mentah === "") return [];

  const hasil = [];
  const pola = /\[([^\]]*)\]/g;
  let cocok;
  while ((cocok = pola.exec(mentah)) !== null) {
    const isi = String(cocok[1] || "").trim();
    if (isi !== "") hasil.push(isi);
  }
  if (hasil.length) return hasil;
  if (/\[[^\]]*\]/.test(mentah)) return [];

  // Tanpa tanda kurung: data lama, pisahkan per koma/baris
  return mentah
    .split(/[\r\n,]+/)
    .map(function (bagian) { return bagian.trim(); })
    .filter(function (bagian) { return bagian !== ""; });
}

function bacaReferensiSel(teks) {
  const mentah = String(teks || "").trim();
  const hasil = { produk: [], konten: [] };
  if (mentah === "") return hasil;

  const cocok = mentah.match(/^\s*produk\s*:\s*([\s\S]*?)(?:;\s*konten\s*:\s*([\s\S]*))?$/i);
  if (cocok) {
    hasil.produk = pecahArrayTautan(cocok[1]);
    hasil.konten = pecahArrayTautan(cocok[2] || "");
    return hasil;
  }

  hasil.produk = pecahArrayTautan(mentah);
  return hasil;
}

function daftarTautanUnik(nilai) {
  const sumber = Array.isArray(nilai) ? nilai : (nilai == null ? [] : [nilai]);
  const hasil = [];
  const dilihat = {};
  sumber.forEach(function (satu) {
    const isi = String(satu == null ? "" : satu).trim();
    if (isi === "") return;
    const kunci = isi.toLowerCase();
    if (dilihat[kunci]) return;
    dilihat[kunci] = true;
    hasil.push(isi);
  });
  return hasil;
}

function formatReferensiSel(produk, konten) {
  const p = daftarTautanUnik(produk);
  const k = daftarTautanUnik(konten);
  if (!p.length && !k.length) return "";

  const keArray = function (daftar) {
    return daftar.map(function (tautan) { return "[" + tautan + "]"; }).join(",");
  };

  return "produk: " + (p.length ? keArray(p) : "[]") + "; konten: " + (k.length ? keArray(k) : "[]");
}


// ===== KOMENTAR / REVISI (KOLOM P) =====
// Kolom P menyimpan array komentar pemohon dalam satu sel:
//   [waktu | nama konten | isi],[waktu | nama konten | isi]
// Karakter khusus di dalam isi di-escape agar tanda kurung dan pemisah tidak
// memecah data: \\ -> \\\\, ] -> \\], | -> \\|, baris baru -> \\n.
function escapeKomentarSel(teks) {
  return String(teks == null ? "" : teks)
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\|/g, "\\|")
    .replace(/\r\n|\r|\n/g, "\\n");
}

function unescapeKomentarSel(teks) {
  const sumber = String(teks || "");
  let hasil = "";
  for (let i = 0; i < sumber.length; i++) {
    if (sumber.charAt(i) === "\\" && i + 1 < sumber.length) {
      const lanjut = sumber.charAt(i + 1);
      hasil += lanjut === "n" ? "\n" : lanjut;
      i++;
    } else {
      hasil += sumber.charAt(i);
    }
  }
  return hasil;
}

// Pecah isi satu entri menjadi maksimal 4 bagian: waktu | konten | isi | induk
function pecahEntriKomentar(isi) {
  const bagian = [];
  let sekarang = "";
  for (let i = 0; i < isi.length; i++) {
    const karakter = isi.charAt(i);
    if (karakter === "\\") {
      sekarang += karakter + (isi.charAt(i + 1) || "");
      i++;
      continue;
    }
    if (karakter === "|" && bagian.length < 3) {
      bagian.push(sekarang);
      sekarang = "";
      continue;
    }
    sekarang += karakter;
  }
  bagian.push(sekarang);
  return bagian;
}

function bacaKomentarSel(teks) {
  const mentah = String(teks || "").trim();
  const hasil = [];
  if (mentah === "") return hasil;

  let i = 0;
  while (i < mentah.length) {
    const karakter = mentah.charAt(i);
    if (karakter === "\\") {
      i += 2;
      continue;
    }
    if (karakter !== "[") {
      i++;
      continue;
    }

    i++;
    let isi = "";
    while (i < mentah.length) {
      const isiKarakter = mentah.charAt(i);
      if (isiKarakter === "\\") {
        isi += isiKarakter + mentah.charAt(i + 1);
        i += 2;
        continue;
      }
      if (isiKarakter === "]") {
        i++;
        break;
      }
      isi += isiKarakter;
      i++;
    }

    let bagian = pecahEntriKomentar(isi);
    let induk = "";
    if (bagian.length === 4) {
      const calon = unescapeKomentarSel(bagian[3]).trim();
      if (calon === "" || /^\d+$/.test(calon)) {
        induk = calon;
      } else {
        // Data lama dengan karakter "|" mentah di dalam isi.
        bagian = [bagian[0], bagian[1], bagian[2] + "|" + bagian[3]];
      }
    }
    if (bagian.length === 3 || bagian.length === 4) {
      hasil.push({
        waktu: unescapeKomentarSel(bagian[0]).trim(),
        konten: unescapeKomentarSel(bagian[1]).trim(),
        isi: unescapeKomentarSel(bagian[2]).trim(),
        induk: induk,
      });
    }
  }

  return hasil;
}

function formatKomentarSel(daftar) {
  const sumber = Array.isArray(daftar) ? daftar : [];
  const entri = [];
  sumber.forEach(function (komentar) {
    if (!komentar) return;
    const waktu = String(komentar.waktu || "").trim();
    const konten = String(komentar.konten || "").trim();
    const isi = String(komentar.isi || "");
    const induk = String(komentar.induk == null ? "" : komentar.induk).trim();
    if (!waktu && !konten && !isi) return;
    entri.push(
      "[" +
      escapeKomentarSel(waktu) + " | " +
      escapeKomentarSel(konten) + " | " +
      escapeKomentarSel(isi) +
      (induk ? " | " + escapeKomentarSel(induk) : "") +
      "]"
    );
  });
  return entri.join(",");
}

// Pastikan sheet dataMaster punya kolom sampai P sebelum kolom komentar ditulis
// Indeks komentar induk dari field induk ("" atau angka). -1 bila tidak ada.
function indeksIndukKomentar(entri) {
  const mentah = entri && entri.induk != null ? String(entri.induk).trim() : "";
  if (!/^\d+$/.test(mentah)) return -1;
  return parseInt(mentah, 10);
}

function pastikanKolomMaster(sheet) {
  const lebih = KOLOM_AKHIR - sheet.getMaxColumns();
  if (lebih > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), lebih);
}

// Mencatat komentar/revisi pemohon untuk satu konten. Hanya boleh untuk
// permintaan berstatus Sudah dan konten yang terdaftar di dataKonten milik
// permintaan tersebut. Entri baru ditambahkan ke array di kolom P.
function catatKomentar(baris, contentId, isiKomentar) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PERMINTAAN);
    if (!sheet) {
      return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
    }

    const nomor = parseInt(baris, 10);
    if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
      return { ok: false, message: "Baris permintaan tidak valid." };
    }
    if (String(sheet.getRange(nomor, KOLOM.nama).getDisplayValue()).trim() === "") {
      return { ok: false, message: "Baris tersebut bukan data permintaan." };
    }

    const status = rapikanStatus(sheet.getRange(nomor, KOLOM.status).getDisplayValue());
    if (status !== "Sudah") {
      return { ok: false, message: "Komentar hanya dapat dicatat untuk permintaan berstatus Sudah." };
    }

    const isi = String(isiKomentar || "").trim();
    if (!isi) {
      return { ok: false, message: "Isi komentar atau revisi wajib diisi." };
    }
    if (isi.length > 2000) {
      return { ok: false, message: "Isi komentar maksimal 2000 karakter." };
    }

    const id = String(contentId || "").trim();
    if (!id) {
      return { ok: false, message: "Pilih konten terlebih dahulu." };
    }

    const requestId = String(sheet.getRange(nomor, KOLOM.requestId).getDisplayValue() || "").trim();
    const detail = ss.getSheetByName(SHEET_KONTEN);
    if (!detail || detail.getLastRow() < 2) {
      return { ok: false, message: "Daftar konten belum tersedia." };
    }

    const rows = detail.getRange(2, 1, detail.getLastRow() - 1, HEADER_KONTEN.length).getValues();
    const konten = rows.filter(function (row) {
      return String(row[0] || "").trim() === id;
    })[0];
    if (!konten || !requestId || String(konten[1] || "").trim() !== requestId) {
      return { ok: false, message: "Konten tidak terdaftar pada permintaan ini." };
    }

    const timezone = ss.getSpreadsheetTimeZone();
    const waktu = Utilities.formatDate(new Date(), timezone, FORMAT_WAKTU);
    pastikanKolomMaster(sheet);
    const lama = bacaKomentarSel(sheet.getRange(nomor, KOLOM.komentar).getValue());
    lama.push({
      waktu: waktu,
      konten: String(konten[2] || "").trim(),
      isi: isi,
      induk: "",
    });
    sheet.getRange(nomor, KOLOM.komentar).setValue(formatKomentarSel(lama));

    return { ok: true, baris: nomor, komentar: lama };
  } finally {
    kunci.releaseLock();
  }
}

// Validasi baris komentar yang sudah ada (permintaan Sudah)
function siapkanBarisKomentar(sheet, baris) {
  const nomor = parseInt(baris, 10);
  if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
    return { error: "Baris permintaan tidak valid." };
  }
  if (String(sheet.getRange(nomor, KOLOM.nama).getDisplayValue()).trim() === "") {
    return { error: "Baris tersebut bukan data permintaan." };
  }
  const status = rapikanStatus(sheet.getRange(nomor, KOLOM.status).getDisplayValue());
  if (status !== "Sudah") {
    return { error: "Komentar hanya dapat diubah untuk permintaan berstatus Sudah." };
  }
  pastikanKolomMaster(sheet);
  const lama = bacaKomentarSel(sheet.getRange(nomor, KOLOM.komentar).getValue());
  return { nomor: nomor, lama: lama };
}

// Mengubah isi satu komentar/revisi (berdasarkan urutan indeks di kolom P).
// Waktu dan nama konten tidak ikut berubah.
function ubahKomentar(baris, indeks, isiBaru) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PERMINTAAN);
    if (!sheet) {
      return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
    }

    const cek = siapkanBarisKomentar(sheet, baris);
    if (cek.error) return { ok: false, message: cek.error };

    const pos = parseInt(indeks, 10);
    if (isNaN(pos) || pos < 0 || pos >= cek.lama.length) {
      return { ok: false, message: "Komentar tidak ditemukan." };
    }

    const isi = String(isiBaru || "").trim();
    if (!isi) {
      return { ok: false, message: "Isi komentar atau revisi wajib diisi." };
    }
    if (isi.length > 2000) {
      return { ok: false, message: "Isi komentar maksimal 2000 karakter." };
    }

    const lamaPos = cek.lama[pos];
    cek.lama[pos] = {
      waktu: lamaPos.waktu,
      konten: lamaPos.konten,
      isi: isi,
      induk: lamaPos.induk || "",
    };
    sheet.getRange(cek.nomor, KOLOM.komentar).setValue(formatKomentarSel(cek.lama));

    return { ok: true, baris: cek.nomor, komentar: cek.lama };
  } finally {
    kunci.releaseLock();
  }
}

// Menambahkan balasan untuk satu komentar (berdasarkan urutan indeks di kolom P).
// Nama konten dan waktu diisi server; induk = indeks komentar yang dibalas.
function balasKomentar(baris, indeks, isiBalasan) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PERMINTAAN);
    if (!sheet) {
      return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
    }

    const cek = siapkanBarisKomentar(sheet, baris);
    if (cek.error) return { ok: false, message: cek.error };

    const pos = parseInt(indeks, 10);
    if (isNaN(pos) || pos < 0 || pos >= cek.lama.length) {
      return { ok: false, message: "Komentar tidak ditemukan." };
    }

    const isi = String(isiBalasan || "").trim();
    if (!isi) {
      return { ok: false, message: "Isi balasan wajib diisi." };
    }
    if (isi.length > 2000) {
      return { ok: false, message: "Isi balasan maksimal 2000 karakter." };
    }

    const timezone = ss.getSpreadsheetTimeZone();
    const waktu = Utilities.formatDate(new Date(), timezone, FORMAT_WAKTU);
    const induk = cek.lama[pos];
    cek.lama.push({
      waktu: waktu,
      konten: String(induk.konten || "").trim(),
      isi: isi,
      induk: String(pos),
    });
    sheet.getRange(cek.nomor, KOLOM.komentar).setValue(formatKomentarSel(cek.lama));

    return { ok: true, baris: cek.nomor, komentar: cek.lama };
  } finally {
    kunci.releaseLock();
  }
}

// Menghapus satu komentar/revisi (berdasarkan urutan indeks di kolom P).
// Bila yang dihapus punya balasan, seluruh balasan turunannya ikut dihapus.
function hapusKomentar(baris, indeks) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_PERMINTAAN);
    if (!sheet) {
      return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
    }

    const cek = siapkanBarisKomentar(sheet, baris);
    if (cek.error) return { ok: false, message: cek.error };

    const pos = parseInt(indeks, 10);
    if (isNaN(pos) || pos < 0 || pos >= cek.lama.length) {
      return { ok: false, message: "Komentar tidak ditemukan." };
    }

    const hapus = {};
    hapus[pos] = true;
    let berubah = true;
    while (berubah) {
      berubah = false;
      cek.lama.forEach(function (entri, i) {
        if (hapus[i]) return;
        const induk = indeksIndukKomentar(entri);
        if (induk >= 0 && induk < cek.lama.length && hapus[induk]) {
          hapus[i] = true;
          berubah = true;
        }
      });
    }

    const peta = {};
    const sisa = [];
    cek.lama.forEach(function (entri, i) {
      if (hapus[i]) return;
      peta[i] = sisa.length;
      sisa.push(entri);
    });
    sisa.forEach(function (entri, i) {
      const induk = indeksIndukKomentar(entri);
      if (induk < 0 || peta[induk] === undefined || peta[induk] === i) {
        entri.induk = "";
      } else {
        entri.induk = String(peta[induk]);
      }
    });

    sheet.getRange(cek.nomor, KOLOM.komentar).setValue(formatKomentarSel(sisa));

    return { ok: true, baris: cek.nomor, komentar: sisa };
  } finally {
    kunci.releaseLock();
  }
}


// ===== TAMBAH PERMINTAAN DARI WEB APP =====

// Pilihan advertiser pemohon (kolom H). Selain ini lewat opsi "Lainnya".
const PEMINTA_TETAP = ["rendi", "yanca", "rama", "ari", "kiki"];

function tambahPermintaan(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const nama = String((data && data.nama) || "").trim();
  if (nama === "") {
    return { ok: false, message: "Nama produk wajib diisi." };
  }

  // Permintaan urgent (N) tidak wajib punya tenggat
  const urgent = bacaBoolean(data && data.urgent);

  const tenggatTeks = String((data && data.tenggat) || "").trim();
  let tenggat = null;

  if (tenggatTeks !== "") {
    tenggat = keTanggal(tenggatTeks);
    if (!tenggat) {
      return { ok: false, message: "Tanggal tenggat harus dalam format tanggal/bulan/tahun, mis. 23/11/26." };
    }

    // Tenggat paling cepat H+2 (sama dengan aturan di sheet)
    const minimum = tenggatMinimum();
    if (isoDariTanggal(tenggat) < minimum) {
      return {
        ok: false,
        message:
          "Tenggat paling cepat H+2, yaitu " +
          minimum.split("-").reverse().join("/") +
          ".",
      };
    }
  } else if (!urgent) {
    return {
      ok: false,
      message: "Tenggat wajib diisi, atau centang Urgent bila dibutuhkan segera.",
    };
  }

  // Baris baru tepat di bawah data terakhir agar baris tetap bersambung
  pastikanKolomMaster(sheet);
  const baris = Math.max(sheet.getLastRow() + 1, BARIS_AWAL_DATA);

  // Kuantitas hanya angka 1 sampai 6
  const kuantitas = parseInt(String((data && data.jumlah) || ""), 10);
  if (isNaN(kuantitas) || kuantitas < 1 || kuantitas > 6) {
    return { ok: false, message: "Kuantitas konten harus angka 1 sampai 6." };
  }

  const referensi = formatReferensiSel(
    data && data.referensiProduk,
    data && data.referensiKonten
  );

  // Peminta tetap disimpan huruf kecil sesuai daftar; selain itu disimpan apa adanya
  const pemintaInput = String((data && data.peminta) || "").trim();
  const pemintaTetap = PEMINTA_TETAP.filter(function (nama) {
    return nama === pemintaInput.toLowerCase();
  })[0];
  const peminta = pemintaTetap || pemintaInput || "-";

  const nilai = [
    nama,
    tenggat || "", // B kosong bila urgent tanpa tenggat
    referensi,
    String((data && data.konsep) || "").trim(),
    kuantitas,
    rapikanStatus((data && data.status) || "") || "Belum",
    String((data && data.lokasi) || "").trim(),
    peminta,
    new Date(), // created_at otomatis
    "", // handleBy (J) diisi lewat aksi cepat di halaman
    "", // handled_at (K) diisi otomatis saat petugas ditunjuk
    "", // processing_at (L) diisi otomatis saat status menjadi Proses
    "", // success_at (M) diisi otomatis saat status menjadi Sudah
    urgent, // isUrgent (N)
    Utilities.getUuid(), // request_id (O)
    "", // komentar/revisi (P) diisi lewat tombol Catat komentar/revisi
  ];

  const range = sheet.getRange(baris, 1, 1, KOLOM_AKHIR);
  range.setValues([nilai]);

  // Format tanggal agar tetap terbaca dd/MM/yyyy dan created_at dengan jam
  if (tenggat) sheet.getRange(baris, KOLOM.tenggat).setNumberFormat("dd/MM/yyyy");
  sheet.getRange(baris, KOLOM.createdAt).setNumberFormat("dd/MM/yyyy HH:mm:ss");

  return { ok: true, baris: baris };
}


// ===== UBAH / HAPUS PERMINTAAN DARI WEB APP =====

// Menyunting isian form (A..E, H, N) pada satu baris. Status (F), lokasi (G),
// created_at (I), handle_by (J), dan waktu pelacakan (K..M) tidak disentuh karena
// punya alur sendiri (aksi cepat status / tetapkan petugas).
function ubahPermintaan(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const nomor = parseInt(data && data.baris, 10);
  if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
    return { ok: false, message: "Baris permintaan tidak valid." };
  }

  // Hanya baris yang kolom A-nya terisi yang dianggap data permintaan
  if (String(sheet.getRange(nomor, KOLOM.nama).getDisplayValue()).trim() === "") {
    return { ok: false, message: "Baris tersebut bukan data permintaan." };
  }

  const nama = String((data && data.nama) || "").trim();
  if (nama === "") {
    return { ok: false, message: "Nama produk wajib diisi." };
  }

  // Permintaan urgent (N) tidak wajib punya tenggat
  const urgent = bacaBoolean(data && data.urgent);

  const tenggatTeks = String((data && data.tenggat) || "").trim();
  let tenggat = null;

  if (tenggatTeks !== "") {
    tenggat = keTanggal(tenggatTeks);
    if (!tenggat) {
      return { ok: false, message: "Tanggal tenggat harus dalam format tanggal/bulan/tahun, mis. 23/11/26." };
    }

    // Tenggat lama boleh dipertahankan walau sudah kurang dari H+2 (mis. item yang
    // tinggal sehari); tanggal yang benar-benar diubah tetap harus H+2.
    const timezone = ss.getSpreadsheetTimeZone();
    const isoBaru = Utilities.formatDate(tenggat, timezone, "yyyy-MM-dd");

    const selTenggat = sheet.getRange(nomor, KOLOM.tenggat);
    const nilaiLama = selTenggat.getValue();
    let isoLama = "";

    if (nilaiLama instanceof Date && !isNaN(nilaiLama.getTime())) {
      isoLama = Utilities.formatDate(nilaiLama, timezone, "yyyy-MM-dd");
    } else {
      const tenggatLama = keTanggal(selTenggat.getDisplayValue());
      if (tenggatLama) isoLama = isoDariTanggal(tenggatLama);
    }

    const minimum = tenggatMinimum();

    if (isoBaru !== isoLama && isoBaru < minimum) {
      return {
        ok: false,
        message:
          "Tenggat paling cepat H+2, yaitu " +
          minimum.split("-").reverse().join("/") +
          ".",
      };
    }
  } else if (!urgent) {
    return {
      ok: false,
      message: "Tenggat wajib diisi, atau centang Urgent bila dibutuhkan segera.",
    };
  }

  const kuantitas = parseInt(String((data && data.jumlah) || ""), 10);
  if (isNaN(kuantitas) || kuantitas < 1 || kuantitas > 6) {
    return { ok: false, message: "Kuantitas konten harus angka 1 sampai 6." };
  }

  const referensi = formatReferensiSel(
    data && data.referensiProduk,
    data && data.referensiKonten
  );

  // Peminta tetap disimpan huruf kecil sesuai daftar; selain itu disimpan apa adanya
  const pemintaInput = String((data && data.peminta) || "").trim();
  const pemintaTetap = PEMINTA_TETAP.filter(function (pilihan) {
    return pilihan === pemintaInput.toLowerCase();
  })[0];
  const peminta = pemintaTetap || pemintaInput;

  sheet.getRange(nomor, KOLOM.nama).setValue(nama);

  if (tenggat) {
    sheet.getRange(nomor, KOLOM.tenggat).setValue(tenggat).setNumberFormat("dd/MM/yyyy");
  } else {
    sheet.getRange(nomor, KOLOM.tenggat).clearContent();
  }

  sheet.getRange(nomor, KOLOM.referensi).setValue(referensi);
  sheet.getRange(nomor, KOLOM.konsep).setValue(String((data && data.konsep) || "").trim());
  sheet.getRange(nomor, KOLOM.jumlah).setValue(kuantitas);
  sheet.getRange(nomor, KOLOM.peminta).setValue(peminta);
  sheet.getRange(nomor, KOLOM.urgent).setValue(urgent);

  return { ok: true, baris: nomor };
}

// Menghapus satu baris permintaan dari sheet
function hapusPermintaan(baris) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const nomor = parseInt(baris, 10);
  if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
    return { ok: false, message: "Baris permintaan tidak valid." };
  }

  const nama = String(sheet.getRange(nomor, KOLOM.nama).getDisplayValue()).trim();
  if (nama === "") {
    return { ok: false, message: "Baris tersebut bukan data permintaan." };
  }

  const requestId = String(sheet.getRange(nomor, KOLOM.requestId).getDisplayValue() || "").trim();
  hapusKontenPermintaan(requestId);
  sheet.deleteRow(nomor);

  return { ok: true, baris: nomor, nama: nama };
}

function hapusKontenPermintaan(requestId) {
  if (!requestId) return;
  const detail = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_KONTEN);
  if (!detail || detail.getLastRow() < 2) return;
  const ids = detail.getRange(2, 2, detail.getLastRow() - 1, 1).getDisplayValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i][0] === requestId) detail.deleteRow(i + 2);
  }
}


// Tanggal minimum (H+2) menurut zona waktu spreadsheet, format yyyy-MM-dd
function tenggatMinimum() {
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const hariIni = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const batas = new Date(hariIni + "T00:00:00Z");
  batas.setUTCDate(batas.getUTCDate() + 2);
  return isoDariTanggal(batas);
}

// Format Date menjadi yyyy-MM-dd berdasarkan komponen UTC-nya
function isoDariTanggal(tanggal) {
  const bulan = String(tanggal.getUTCMonth() + 1).padStart(2, "0");
  const hari = String(tanggal.getUTCDate()).padStart(2, "0");
  return tanggal.getUTCFullYear() + "-" + bulan + "-" + hari;
}


// ===== UBAH STATUS DARI WEB APP =====

// Ubah status lewat aksi cepat di web app. Hanya boleh bergeser satu langkah
// supaya urutannya tetap Belum -> Proses -> Sudah (tidak boleh melompat).
function ubahStatus(baris, statusBaru, lokasi) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const nomor = parseInt(baris, 10);
  if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
    return { ok: false, message: "Baris permintaan tidak valid." };
  }

  const target = rapikanStatus(statusBaru);
  const indexTarget = STATUS_KONTEN.indexOf(target);
  if (indexTarget === -1) {
    return { ok: false, message: "Status harus Belum, Proses, atau Sudah." };
  }

  // Baris yang kolom statusnya masih kosong dianggap Belum
  const sekarang =
    rapikanStatus(sheet.getRange(nomor, KOLOM.status).getDisplayValue()) || "Belum";
  const indexSekarang = STATUS_KONTEN.indexOf(sekarang);

  // Permintaan yang belum ditangani siapa pun tidak boleh berpindah status
  const petugas = String(
    sheet.getRange(nomor, KOLOM.handleBy).getDisplayValue()
  ).trim();
  if (sekarang === "Belum" && petugas === "") {
    return {
      ok: false,
      message: "Tetapkan petugas (Ditangani oleh) terlebih dahulu sebelum mengubah status.",
    };
  }

  if (indexSekarang === -1) {
    return {
      ok: false,
      message: 'Status saat ini belum dikenali. Ubah manual di sheet menjadi Belum, Proses, atau Sudah.',
    };
  }

  if (Math.abs(indexTarget - indexSekarang) > 1) {
    return {
      ok: false,
      message: "Status hanya bisa diubah satu langkah: Belum → Proses → Sudah.",
    };
  }

  // Proses -> Sudah wajib menyertakan lokasi penyimpanan di HDD (drive E:)
  if (indexSekarang === 1 && indexTarget === 2) {
    const lokasiBaru = String(lokasi || "").trim();

    if (lokasiBaru === "") {
      return {
        ok: false,
        message: "Lokasi penyimpanan konten wajib diisi sebelum status menjadi Sudah.",
      };
    }

    if (!AWALAN_LOKASI.test(lokasiBaru)) {
      return {
        ok: false,
        message:
          "Ups, tampaknya lokasi tujuan bukanlah folder di HDD, pastikan file sudah berada di HDD ya!",
      };
    }

    sheet.getRange(nomor, KOLOM.lokasi).setValue(lokasiBaru);
  }

  if (indexTarget !== indexSekarang) {
    sheet.getRange(nomor, KOLOM.status).setValue(target);
    catatWaktu(sheet, nomor, indexTarget, indexSekarang);
    const requestId = pastikanRequestId(sheet, nomor);
    if (indexTarget === 1) {
      sinkronkanKontenPermintaan(sheet, nomor, requestId, target);
    } else if (indexTarget === 2) {
      perbaruiStatusKonten(requestId, target, lokasi || sheet.getRange(nomor, KOLOM.lokasi).getDisplayValue());
    }
  }

  return { ok: true, baris: nomor, status: target };
}

// Menyiapkan indeks ID untuk seluruh permintaan lama dan sheet detail konten.
// Jalankan sekali dari editor Apps Script setelah kode terbaru dipasang.
function siapkanIndeksDanSheetKonten() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const master = ss.getSheetByName(SHEET_PERMINTAAN);
  if (!master) throw new Error('Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.');

  pastikanKolomMaster(master);
  master.getRange(1, KOLOM.requestId).setValue("request_id");
  master.getRange(1, KOLOM.komentar).setValue("komentar");
  const lastRow = master.getLastRow();
  if (lastRow < BARIS_AWAL_DATA) {
    ambilAtauBuatSheetKonten(ss);
    ambilAtauBuatSheetHarian(ss);
    return { requestIds: 0, konten: 0 };
  }

  const n = lastRow - BARIS_AWAL_DATA + 1;
  const values = master.getRange(BARIS_AWAL_DATA, 1, n, Math.min(KOLOM_AKHIR, master.getMaxColumns())).getValues();
  let indexed = 0;
  values.forEach(function (row) {
    if (String(row[KOLOM.nama - 1] || "").trim() === "") return;
    if (!String(row[KOLOM.requestId - 1] || "").trim()) {
      row[KOLOM.requestId - 1] = Utilities.getUuid();
      indexed++;
    }
  });
  master.getRange(BARIS_AWAL_DATA, KOLOM.requestId, n, 1)
    .setValues(values.map(function (row) { return [row[KOLOM.requestId - 1] || ""]; }));

  const contentSheet = ambilAtauBuatSheetKonten(ss);
  ambilAtauBuatSheetHarian(ss);
  const existing = new Set();
  if (contentSheet.getLastRow() > 1) {
    contentSheet.getRange(2, 1, contentSheet.getLastRow() - 1, 1).getDisplayValues()
      .forEach(function (row) { existing.add(row[0]); });
  }
  const additions = [];
  values.forEach(function (row, i) {
    const nama = String(row[KOLOM.nama - 1] || "").trim();
    const status = rapikanStatus(row[KOLOM.status - 1]);
    const requestId = String(row[KOLOM.requestId - 1] || "").trim();
    const processingAt = row[KOLOM.processingAt - 1];
    if (!nama || !requestId || (status !== "Proses" && status !== "Sudah") || !(processingAt instanceof Date)) return;
    const qty = angkaDariTeks(row[KOLOM.jumlah - 1]);
    const petugas = String(row[KOLOM.handleBy - 1] || "").trim();
    const tanggal = Utilities.formatDate(processingAt, ss.getSpreadsheetTimeZone(), "ddMMyy");
    const kodePetugas = kodePetugasKonten(petugas);
    for (let urut = 1; urut <= qty; urut++) {
      const contentId = requestId + "-C" + urut;
      if (existing.has(contentId)) continue;
      additions.push([contentId, requestId, tanggal + " - " + kodePetugas + " - " + nama + " C" + urut,
        status, petugas, processingAt, row[KOLOM.successAt - 1] || "", row[KOLOM.lokasi - 1] || ""]);
      existing.add(contentId);
    }
  });
  if (additions.length) contentSheet.getRange(contentSheet.getLastRow() + 1, 1, additions.length, HEADER_KONTEN.length).setValues(additions);
  return { requestIds: indexed, konten: additions.length };
}

function ambilAtauBuatSheetKonten(ss) {
  let sheet = ss.getSheetByName(SHEET_KONTEN);
  if (!sheet) sheet = ss.insertSheet(SHEET_KONTEN);
  sheet.getRange(1, 1, 1, HEADER_KONTEN.length).setValues([HEADER_KONTEN]);
  // Kolom performa lama (I..L) dihapus; penggantinya sheet dataHarian.
  const lebih = sheet.getLastColumn() - HEADER_KONTEN.length;
  if (lebih > 0) sheet.deleteColumns(HEADER_KONTEN.length + 1, lebih);
  return sheet;
}

function ambilAtauBuatSheetHarian(ss) {
  let sheet = ss.getSheetByName(SHEET_HARIAN);
  if (!sheet) sheet = ss.insertSheet(SHEET_HARIAN);
  sheet.getRange(1, 1, 1, HEADER_HARIAN.length).setValues([HEADER_HARIAN]);
  return sheet;
}

function pastikanRequestId(master, nomor) {
  let id = String(master.getRange(nomor, KOLOM.requestId).getDisplayValue() || "").trim();
  if (!id) {
    id = Utilities.getUuid();
    master.getRange(nomor, KOLOM.requestId).setValue(id);
  }
  return id;
}

function kodePetugasKonten(nama) {
  const kunci = String(nama || "").trim().toLowerCase();
  if (kunci === "farhan") return "frhn";
  if (kunci === "arga") return "arga";
  return kunci.slice(0, 4);
}

function sinkronkanKontenPermintaan(master, nomor, requestId, status) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ambilAtauBuatSheetKonten(ss);
  const qty = angkaDariTeks(master.getRange(nomor, KOLOM.jumlah).getValue());
  const nama = String(master.getRange(nomor, KOLOM.nama).getDisplayValue() || "").trim();
  const petugas = String(master.getRange(nomor, KOLOM.handleBy).getDisplayValue() || "").trim();
  const waktu = master.getRange(nomor, KOLOM.processingAt).getValue();
  const tanggal = Utilities.formatDate(waktu, ss.getSpreadsheetTimeZone(), "ddMMyy");
  const existing = new Set();
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues().forEach(function (r) { existing.add(r[0]); });
  const rows = [];
  for (let i = 1; i <= qty; i++) {
    const id = requestId + "-C" + i;
    if (!existing.has(id)) rows.push([id, requestId, tanggal + " - " + kodePetugasKonten(petugas) + " - " + nama + " C" + i, status, petugas, waktu, "", ""]);
  }
  if (rows.length) sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADER_KONTEN.length).setValues(rows);
}

function perbaruiStatusKonten(requestId, status, lokasi) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_KONTEN);
  if (!sheet || sheet.getLastRow() < 2) return;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADER_KONTEN.length).getValues();
  const now = new Date();
  rows.forEach(function (row, i) {
    if (row[1] !== requestId) return;
    row[3] = status;
    if (!row[6]) row[6] = now;
    row[7] = lokasi || "";
    sheet.getRange(i + 2, 1, 1, HEADER_KONTEN.length).setValues([row]);
  });
}

function catatProgresKonten(requestId, daftarId, lokasi, rampungSemua) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const master = ss.getSheetByName(SHEET_PERMINTAAN);
  const detail = ss.getSheetByName(SHEET_KONTEN);
  if (!master || !detail) return { ok: false, message: "Sheet data permintaan atau data konten belum tersedia." };

  const idPermintaan = String(requestId || "").trim();
  const dipilih = Array.isArray(daftarId) ? daftarId.map(String) : [];
  const lokasiTeks = String(lokasi || "").trim();
  if (!idPermintaan || !dipilih.length) return { ok: false, message: "Pilih setidaknya satu konten." };
  if (rampungSemua && !AWALAN_LOKASI.test(lokasiTeks)) {
    return { ok: false, message: "Untuk menandai seluruh permintaan selesai, masukkan lokasi HDD yang diawali E:\\." };
  }
  if (!rampungSemua && lokasiTeks !== "Sebagian rampung" && !AWALAN_LOKASI.test(lokasiTeks)) {
    return { ok: false, message: "Lokasi penyimpanan tidak valid." };
  }

  const last = master.getLastRow();
  const idsMaster = last >= BARIS_AWAL_DATA
    ? master.getRange(BARIS_AWAL_DATA, KOLOM.requestId, last - BARIS_AWAL_DATA + 1, 1).getDisplayValues()
    : [];
  const indexMaster = idsMaster.findIndex(function (row) { return row[0] === idPermintaan; });
  if (indexMaster < 0) return { ok: false, message: "Permintaan tidak ditemukan." };
  const barisMaster = BARIS_AWAL_DATA + indexMaster;
  if (rapikanStatus(master.getRange(barisMaster, KOLOM.status).getDisplayValue()) !== "Proses") {
    return { ok: false, message: "Progres konten hanya dapat dicatat saat status permintaan Proses." };
  }

  if (detail.getLastRow() < 2) return { ok: false, message: "Daftar konten belum tersedia." };
  const rows = detail.getRange(2, 1, detail.getLastRow() - 1, HEADER_KONTEN.length).getValues();
  const indeksKonten = [];
  rows.forEach(function (row, i) { if (String(row[1]) === idPermintaan) indeksKonten.push(i); });
  if (!indeksKonten.length) return { ok: false, message: "Daftar konten untuk permintaan ini belum tersedia." };
  if (rampungSemua && dipilih.length !== indeksKonten.length) {
    return { ok: false, message: "Pilih seluruh konten sebelum menandai permintaan selesai." };
  }

  const validIds = new Set(indeksKonten.map(function (i) { return String(rows[i][0]); }));
  if (dipilih.some(function (id) { return !validIds.has(id); })) return { ok: false, message: "Pilihan konten tidak valid." };
  const now = new Date();
  const selectedSet = new Set(dipilih);
  indeksKonten.forEach(function (i) {
    if (!selectedSet.has(String(rows[i][0]))) return;
    const sebelumnyaRampung = rows[i][3] === "Sudah";
    rows[i][3] = "Sudah";
    if (!sebelumnyaRampung) rows[i][6] = now;
    rows[i][7] = lokasiTeks;
  });
  detail.getRange(2, 1, rows.length, HEADER_KONTEN.length).setValues(rows);
  master.getRange(barisMaster, KOLOM.lokasi).setValue(lokasiTeks);

  if (rampungSemua) {
    master.getRange(barisMaster, KOLOM.status).setValue("Sudah");
    catatWaktu(master, barisMaster, 2, 1);
  }
  return { ok: true, selesaiSemua: !!rampungSemua };
}

// Membaca ekspor Meta Ads XLSX/CSV. Kolom yang dipakai: A=tanggal laporan,
// C=nama iklan/konten, F=hasil (lead), M=jumlah dibelanjakan.
function bacaFileMetaAds(namaFile, base64) {
  const nama = String(namaFile || "").trim();
  const isiBase64 = String(base64 || "");
  if (!/\.(xlsx|csv)$/i.test(nama)) return { ok: false, message: "Pilih file Excel .xlsx atau CSV." };
  if (!isiBase64 || isiBase64.length > 14 * 1024 * 1024) {
    return { ok: false, message: "File kosong atau melebihi batas unggah 10 MB." };
  }

  try {
    const data = Utilities.base64Decode(isiBase64);
    if (data.length > 10 * 1024 * 1024) return { ok: false, message: "Ukuran file melebihi batas 10 MB." };
    const blob = Utilities.newBlob(data, "application/octet-stream", nama);
    let tabel;
    if (/\.csv$/i.test(nama)) {
      tabel = parseCsvMetaAds(blob.getDataAsString("UTF-8"));
    } else {
      tabel = parseXlsxMetaAds(blob);
    }

    const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    const hasil = [];
    tabel.forEach(function (row, index) {
      if (index === 0) {
        const awal = String(row[0] == null ? "" : row[0]).replace(/^\uFEFF/, "").trim().toLowerCase();
        const namaIklan = String(row[2] == null ? "" : row[2]).trim().toLowerCase();
        const hasilIklan = String(row[5] == null ? "" : row[5]).trim().toLowerCase();
        if (/^(awal pelaporan|reporting starts)$/.test(awal) || /^(nama iklan|ad name)$/.test(namaIklan) || /^(hasil|results)$/.test(hasilIklan)) return;
      }
      const tanggal = tanggalMetaAdsIso(row[0], timezone);
      const namaKonten = String(row[2] == null ? "" : row[2]).trim();
      const lead = angkaMetaAds(row[5]);
      const biaya = angkaMetaAds(row[12]);
      if (!tanggal && !namaKonten && (row[5] == null || row[5] === "") && (row[12] == null || row[12] === "")) return;
      hasil.push({ baris: index + 1, tanggal: tanggal, nama: namaKonten, lead: lead, biaya: biaya });
    });

    return { ok: true, rows: hasil };
  } catch (error) {
    return { ok: false, message: "File tidak dapat dibaca. Pastikan CSV menggunakan UTF-8 atau file Excel berformat .xlsx." };
  }
}

function parseCsvMetaAds(teks) {
  const sumber = String(teks || "").replace(/^\uFEFF/, "");
  const awal = sumber.split(/\r?\n/, 1)[0] || "";
  let delimiter = ",";
  if (awal.indexOf(",") < 0 && awal.indexOf(";") >= 0) delimiter = ";";
  else if (awal.indexOf(",") < 0 && awal.indexOf("\t") >= 0) delimiter = "\t";

  const baris = [];
  let row = [];
  let nilai = "";
  let kutip = false;
  for (let i = 0; i < sumber.length; i++) {
    const karakter = sumber.charAt(i);
    if (karakter === '"') {
      if (kutip && sumber.charAt(i + 1) === '"') { nilai += '"'; i++; }
      else kutip = !kutip;
    } else if (karakter === delimiter && !kutip) {
      row.push(nilai); nilai = "";
    } else if ((karakter === "\n" || karakter === "\r") && !kutip) {
      if (karakter === "\r" && sumber.charAt(i + 1) === "\n") i++;
      row.push(nilai); nilai = "";
      if (row.some(function (cell) { return String(cell).trim() !== ""; })) baris.push(row);
      row = [];
    } else {
      nilai += karakter;
    }
  }
  row.push(nilai);
  if (row.some(function (cell) { return String(cell).trim() !== ""; })) baris.push(row);
  return baris;
}

function parseXlsxMetaAds(blob) {
  const entries = Utilities.unzip(blob);
  const fileByName = {};
  entries.forEach(function (entry) { fileByName[entry.getName()] = entry; });
  const ns = XmlService.getNamespace("http://schemas.openxmlformats.org/spreadsheetml/2006/main");
  const packageNs = XmlService.getNamespace("http://schemas.openxmlformats.org/package/2006/relationships");
  const workbookBlob = fileByName["xl/workbook.xml"];
  if (!workbookBlob) throw new Error("workbook.xml tidak ditemukan");

  let sheetPath = "xl/worksheets/sheet1.xml";
  const relBlob = fileByName["xl/_rels/workbook.xml.rels"];
  if (relBlob) {
    const workbook = XmlService.parse(workbookBlob.getDataAsString("UTF-8")).getRootElement();
    const sheets = workbook.getChild("sheets", ns);
    const firstSheet = sheets && sheets.getChildren("sheet", ns)[0];
    const relationId = firstSheet && firstSheet.getAttribute("id", XmlService.getNamespace("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships"));
    if (relationId) {
      const relRoot = XmlService.parse(relBlob.getDataAsString("UTF-8")).getRootElement();
      const relation = relRoot.getChildren("Relationship", packageNs).filter(function (item) {
        return item.getAttribute("Id").getValue() === relationId.getValue();
      })[0];
      if (relation) {
        let target = relation.getAttribute("Target").getValue().replace(/^\//, "");
        sheetPath = target.indexOf("xl/") === 0 ? target : "xl/" + target;
      }
    }
  }
  const sheetBlob = fileByName[sheetPath];
  if (!sheetBlob) throw new Error("Worksheet tidak ditemukan");

  const shared = [];
  if (fileByName["xl/sharedStrings.xml"]) {
    const strings = XmlService.parse(fileByName["xl/sharedStrings.xml"].getDataAsString("UTF-8")).getRootElement();
    strings.getChildren("si", ns).forEach(function (si) { shared.push(xmlMetaText(si, ns)); });
  }
  const root = XmlService.parse(sheetBlob.getDataAsString("UTF-8")).getRootElement();
  const sheetData = root.getChild("sheetData", ns);
  if (!sheetData) return [];
  return sheetData.getChildren("row", ns).map(function (rowNode) {
    const rowNumber = Number((rowNode.getAttribute("r") || { getValue: function () { return "0"; } }).getValue());
    const values = [];
    rowNode.getChildren("c", ns).forEach(function (cell) {
      const address = cell.getAttribute("r").getValue();
      const letters = address.match(/^[A-Z]+/i);
      if (!letters) return;
      const column = letters[0].toUpperCase().split("").reduce(function (sum, letter) {
        return sum * 26 + letter.charCodeAt(0) - 64;
      }, 0) - 1;
      const typeAttr = cell.getAttribute("t");
      const type = typeAttr ? typeAttr.getValue() : "";
      const valueNode = cell.getChild("v", ns);
      let value = valueNode ? valueNode.getText() : "";
      if (type === "s") value = shared[Number(value)] || "";
      else if (type === "inlineStr") value = xmlMetaText(cell.getChild("is", ns), ns);
      if (column === 0 && /^\d+(?:\.\d+)?$/.test(String(value))) value = tanggalMetaAdsIso(Number(value), Session.getScriptTimeZone());
      values[column] = value;
    });
    values.__row = rowNumber;
    return values;
  });
}

function xmlMetaText(node, ns) {
  if (!node) return "";
  const hasil = [];
  node.getDescendants().forEach(function (content) {
    if (content.getType() === XmlService.ContentTypes.ELEMENT && content.asElement().getName() === "t") {
      hasil.push(content.asElement().getText());
    }
  });
  return hasil.join("");
}

function tanggalMetaAdsIso(nilai, timezone) {
  if (typeof nilai === "number" && isFinite(nilai)) {
    return Utilities.formatDate(new Date(Date.UTC(1899, 11, 30) + Math.floor(nilai) * 86400000), timezone, "yyyy-MM-dd");
  }
  const teks = String(nilai == null ? "" : nilai).trim();
  if (/^\d{5}(?:\.\d+)?$/.test(teks) && Number(teks) > 20000) {
    return Utilities.formatDate(new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(teks)) * 86400000), timezone, "yyyy-MM-dd");
  }
  let cocok = teks.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (cocok) return cocok[1] + "-" + ("0" + cocok[2]).slice(-2) + "-" + ("0" + cocok[3]).slice(-2);
  cocok = teks.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (cocok) return cocok[3] + "-" + ("0" + cocok[2]).slice(-2) + "-" + ("0" + cocok[1]).slice(-2);
  return "";
}

function angkaMetaAds(nilai) {
  if (nilai == null) return 0;
  const teksAsli = String(nilai).trim();
  if (!teksAsli || /^[-–—]$/.test(teksAsli)) return 0;
  if (typeof nilai === "number") return isFinite(nilai) && nilai >= 0 ? Math.round(nilai) : null;
  let teks = teksAsli.replace(/[^\d.,-]/g, "");
  if (!teks || teks.indexOf("-") >= 0) return null;
  const adaTitik = teks.indexOf(".") >= 0;
  const adaKoma = teks.indexOf(",") >= 0;
  if (adaTitik && adaKoma) {
    const desimalTerakhir = Math.max(teks.lastIndexOf("."), teks.lastIndexOf(","));
    const desimal = teks.length - desimalTerakhir - 1;
    teks = desimal > 0 && desimal <= 2
      ? teks.slice(0, desimalTerakhir).replace(/[.,]/g, "") + "." + teks.slice(desimalTerakhir + 1)
      : teks.replace(/[.,]/g, "");
  } else if (adaTitik || adaKoma) {
    const pemisah = adaTitik ? "." : ",";
    const bagian = teks.split(pemisah);
    if (bagian.length > 2 || (bagian.length === 2 && bagian[1].length === 3)) teks = bagian.join("");
    else teks = bagian.join(".");
  }
  const angka = Number(teks);
  return isFinite(angka) && angka >= 0 ? Math.round(angka) : null;
}

// Mencatat performa satu konten pada satu tanggal. Angka yang dikirim adalah
// tambahan hari itu: bila tanggal tersebut sudah punya baris, nilainya
// dijumlahkan ke baris itu (bukan ditimpa) sehingga riwayat harian tetap utuh
// dan total konten menjadi akumulasi perjalanan. CPA tidak disimpan;
// acuan klasifikasi = biaya / lead (CPA paid hanya informasi).
function catatHarianKonten(contentId, tanggalTeks, leadHarian, paidHarian, biayaHarian) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const master = ss.getSheetByName(SHEET_KONTEN);
    if (!master) return { ok: false, message: "Sheet data konten belum tersedia." };

    const id = String(contentId || "").trim();
    if (!id) return { ok: false, message: "Konten tidak valid." };

    const lead = angkaHarian(leadHarian);
    const paid = angkaHarian(paidHarian);
    const biaya = angkaHarian(biayaHarian);
    if (lead === null || paid === null || biaya === null) {
      return { ok: false, message: "Lead, paid, dan biaya iklan harus bilangan bulat 0 atau lebih." };
    }

    const timezone = ss.getSpreadsheetTimeZone();
    const tanggal = keTanggal(String(tanggalTeks || "").trim());
    if (!tanggal) return { ok: false, message: "Tanggal catatan wajib diisi." };

    const iso = Utilities.formatDate(tanggal, timezone, "yyyy-MM-dd");
    const hariIni = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
    if (iso > hariIni) return { ok: false, message: "Tanggal catatan tidak boleh melewati hari ini." };

    const lastKonten = master.getLastRow();
    if (lastKonten < 2) return { ok: false, message: "Daftar konten belum tersedia." };

    const kontenRows = master.getRange(2, 1, lastKonten - 1, HEADER_KONTEN.length).getValues();
    const indeksKonten = kontenRows.findIndex(function (row) { return String(row[0]).trim() === id; });
    if (indeksKonten < 0) return { ok: false, message: "Konten tidak ditemukan." };

    const requestId = String(kontenRows[indeksKonten][1] || "").trim();
    const dibuat = keTanggal(kontenRows[indeksKonten][5]);
    if (dibuat && iso < Utilities.formatDate(dibuat, timezone, "yyyy-MM-dd")) {
      return { ok: false, message: "Tanggal catatan minimal tanggal konten dibuat (tidak boleh H-1)." };
    }

    const sheet = ambilAtauBuatSheetHarian(ss);
    const last = sheet.getLastRow();
    const rows = last >= 2 ? sheet.getRange(2, 1, last - 1, HEADER_HARIAN.length).getValues() : [];
    let barisTarget = -1;
    const total = { lead: 0, paid: 0, biaya: 0 };

    rows.forEach(function (row, i) {
      const rowId = String(row[1] || "").trim();
      const rowTanggal = keTanggal(row[0]);
      if (!rowId || !rowTanggal) return;
      const rowIso = Utilities.formatDate(rowTanggal, timezone, "yyyy-MM-dd");
      if (rowId !== id) return;

      // Baris tanggal yang sama ikut dihitung: angka baru ditambahkan ke sana.
      if (rowIso === iso) barisTarget = i + 2;
      total.lead += angkaDariTeks(row[3]);
      total.paid += angkaDariTeks(row[4]);
      total.biaya += angkaDariTeks(row[5]);
    });

    const leadTotal = total.lead + lead;
    const paidTotal = total.paid + paid;
    if (paidTotal > leadTotal) {
      return {
        ok: false,
        message: "Paid tidak boleh melebihi lead (total " + paidTotal + " paid dari " + leadTotal + " lead).",
      };
    }

    const nilai = [tanggal, id, requestId, lead, paid, biaya, new Date()];
    if (barisTarget > 0) {
      const lama = sheet.getRange(barisTarget, 1, 1, HEADER_HARIAN.length).getValues()[0];
      nilai[3] = angkaDariTeks(lama[3]) + lead;
      nilai[4] = angkaDariTeks(lama[4]) + paid;
      nilai[5] = angkaDariTeks(lama[5]) + biaya;
      nilai[6] = new Date();
      sheet.getRange(barisTarget, 1, 1, HEADER_HARIAN.length).setValues([nilai]);
    } else {
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADER_HARIAN.length).setValues([nilai]);
    }

    const barisBaru = barisTarget > 0 ? barisTarget : sheet.getLastRow();
    sheet.getRange(barisBaru, 1).setNumberFormat(FORMAT_TANGGAL);
    sheet.getRange(barisBaru, 4, 1, 3).setNumberFormat("#,##0");

    const segar = bacaHarianKonten(ss)[id] || { lead: 0, paid: 0, biaya: 0, tayang: "", terakhir: "" };
    return {
      ok: true,
      lead: segar.lead,
      paid: segar.paid,
      biaya: segar.biaya,
      tayang: segar.tayang,
      terakhir: segar.terakhir,
      tanggal: Utilities.formatDate(tanggal, timezone, FORMAT_TANGGAL),
    };
  } finally {
    kunci.releaseLock();
  }
}

// Mencatat beberapa kombinasi konten dan tanggal dalam satu batch.
// Semua entri divalidasi sebelum sheet ditulis agar batch yang tidak valid
// tidak meninggalkan sebagian catatan tersimpan.
function catatHarianKontenMasal(daftarInput) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(10000);

  try {
    if (!Array.isArray(daftarInput) || daftarInput.length < 1) {
      return { ok: false, message: "Tidak ada baris catatan untuk disimpan." };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetKonten = ss.getSheetByName(SHEET_KONTEN);
    if (!sheetKonten || sheetKonten.getLastRow() < 2) {
      return { ok: false, message: "Daftar konten belum tersedia." };
    }

    const timezone = ss.getSpreadsheetTimeZone();
    const hariIni = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
    const kontenRows = sheetKonten.getRange(2, 1, sheetKonten.getLastRow() - 1, HEADER_KONTEN.length).getValues();
    const kontenById = Object.create(null);
    kontenRows.forEach(function (row) {
      const id = String(row[0] || "").trim();
      if (id) kontenById[id] = {
        requestId: String(row[1] || "").trim(),
        nama: String(row[2] || id).trim(),
        mulai: keTanggal(row[5]),
      };
    });

    const sheetHarian = ambilAtauBuatSheetHarian(ss);
    const lastHarian = sheetHarian.getLastRow();
    const rows = lastHarian >= 2
      ? sheetHarian.getRange(2, 1, lastHarian - 1, HEADER_HARIAN.length).getValues()
      : [];
    const totalById = Object.create(null);
    const rowByKey = Object.create(null);
    rows.forEach(function (row, i) {
      const id = String(row[1] || "").trim();
      const tanggal = keTanggal(row[0]);
      if (!id || !tanggal) return;
      const iso = Utilities.formatDate(tanggal, timezone, "yyyy-MM-dd");
      const key = id + "\u0000" + iso;
      rowByKey[key] = i;
      if (!totalById[id]) totalById[id] = { lead: 0, paid: 0 };
      totalById[id].lead += angkaDariTeks(row[3]);
      totalById[id].paid += angkaDariTeks(row[4]);
    });

    const tambahanById = Object.create(null);
    const tambahanByTanggal = Object.create(null);
    const errors = [];
    daftarInput.forEach(function (input, index) {
      input = input || {};
      const nomor = index + 1;
      const id = String(input.contentId || "").trim();
      const konten = kontenById[id];
      if (!konten) {
        errors.push("Baris " + nomor + ": pilih konten yang valid.");
        return;
      }

      const tanggal = keTanggal(String(input.tanggal || "").trim());
      if (!tanggal) {
        errors.push("Baris " + nomor + ": tanggal catatan wajib diisi.");
        return;
      }
      const iso = Utilities.formatDate(tanggal, timezone, "yyyy-MM-dd");
      if (iso > hariIni) {
        errors.push("Baris " + nomor + ": tanggal catatan tidak boleh melewati hari ini.");
        return;
      }
      if (konten.mulai && iso < Utilities.formatDate(konten.mulai, timezone, "yyyy-MM-dd")) {
        errors.push("Baris " + nomor + ": tanggal catatan lebih awal dari tanggal konten dibuat.");
        return;
      }

      const lead = angkaHarian(input.lead);
      const paid = angkaHarian(input.paid);
      const biaya = angkaHarian(input.biaya);
      if (lead === null || paid === null || biaya === null) {
        errors.push("Baris " + nomor + ": lead, paid, dan biaya harus bilangan bulat 0 atau lebih.");
        return;
      }

      if (!tambahanById[id]) tambahanById[id] = { lead: 0, paid: 0 };
      tambahanById[id].lead += lead;
      tambahanById[id].paid += paid;

      const pairKey = id + "\u0000" + iso;
      if (!tambahanByTanggal[pairKey]) {
        tambahanByTanggal[pairKey] = {
          tanggal: tanggal,
          id: id,
          requestId: konten.requestId,
          lead: 0,
          paid: 0,
          biaya: 0,
        };
      }
      tambahanByTanggal[pairKey].lead += lead;
      tambahanByTanggal[pairKey].paid += paid;
      tambahanByTanggal[pairKey].biaya += biaya;
    });

    if (errors.length) return { ok: false, message: errors.join(" ") };

    const totalErrors = [];
    Object.keys(tambahanById).forEach(function (id) {
      const lama = totalById[id] || { lead: 0, paid: 0 };
      const baru = tambahanById[id];
      if (lama.paid + baru.paid > lama.lead + baru.lead) {
        totalErrors.push("Paid total konten " + kontenById[id].nama + " tidak boleh melebihi lead.");
      }
    });
    if (totalErrors.length) return { ok: false, message: totalErrors.join(" ") };

    const sekarang = new Date();
    Object.keys(tambahanByTanggal).forEach(function (pairKey) {
      const tambahan = tambahanByTanggal[pairKey];
      const indeks = rowByKey[pairKey];
      if (indeks !== undefined) {
        rows[indeks][3] = angkaDariTeks(rows[indeks][3]) + tambahan.lead;
        rows[indeks][4] = angkaDariTeks(rows[indeks][4]) + tambahan.paid;
        rows[indeks][5] = angkaDariTeks(rows[indeks][5]) + tambahan.biaya;
        rows[indeks][6] = sekarang;
      } else {
        rows.push([tambahan.tanggal, tambahan.id, tambahan.requestId,
          tambahan.lead, tambahan.paid, tambahan.biaya, sekarang]);
      }
    });

    if (rows.length) {
      sheetHarian.getRange(2, 1, rows.length, HEADER_HARIAN.length).setValues(rows);
      sheetHarian.getRange(2, 1, rows.length, 1).setNumberFormat(FORMAT_TANGGAL);
      sheetHarian.getRange(2, 4, rows.length, 3).setNumberFormat("#,##0");
    }

    const segar = bacaHarianKonten(ss);
    return {
      ok: true,
      jumlahCatatan: daftarInput.length,
      konten: Object.keys(tambahanById).map(function (id) {
        const data = segar[id] || { lead: 0, paid: 0, biaya: 0 };
        return { id: id, lead: data.lead, paid: data.paid, biaya: data.biaya };
      }),
    };
  } finally {
    kunci.releaseLock();
  }
}

// Angka harian dari form: kosong = 0, hanya bilangan bulat >= 0.
function angkaHarian(nilai) {
  const teks = String(nilai == null ? "" : nilai).trim();
  if (teks === "") return 0;
  if (!/^\d+$/.test(teks)) return null;
  return parseInt(teks, 10);
}

// Mencatat waktu transisi status ke kolom K..M supaya pelacakan aktivitas terisi
// otomatis. Saat status mundur satu langkah, waktu status yang ditinggalkan dihapus.
function catatWaktu(sheet, nomor, indexBaru, indexLama) {
  const sekarang = new Date();

  if (indexLama === 2 && indexBaru < 2) {
    sheet.getRange(nomor, KOLOM.successAt).clearContent();
  }
  if (indexLama === 1 && indexBaru === 0) {
    sheet.getRange(nomor, KOLOM.processingAt).clearContent();
  }

  if (indexBaru === 1) {
    sheet.getRange(nomor, KOLOM.processingAt).setValue(sekarang).setNumberFormat(FORMAT_WAKTU);
  }

  if (indexBaru === 2) {
    // Belum -> Sudah memang diblokir, tetapi bila sel L kosong (mis. diisi manual)
    // waktu proses tetap diisi agar urutan pelacakan tidak berlubang.
    if (!sheet.getRange(nomor, KOLOM.processingAt).getValue()) {
      sheet.getRange(nomor, KOLOM.processingAt).setValue(sekarang).setNumberFormat(FORMAT_WAKTU);
    }
    sheet.getRange(nomor, KOLOM.successAt).setValue(sekarang).setNumberFormat(FORMAT_WAKTU);
  }
}


// ===== TETAPKAN PETUGAS (handle_by) DARI WEB APP =====

// Menyimpan nama petugas ke kolom J. Hanya Farhan / Arga yang diterima.
function tetapkanPetugas(baris, petugas) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    return { ok: false, message: 'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan.' };
  }

  const nomor = parseInt(baris, 10);
  if (isNaN(nomor) || nomor < BARIS_AWAL_DATA || nomor > sheet.getLastRow()) {
    return { ok: false, message: "Baris permintaan tidak valid." };
  }

  const nama = String(petugas || "").trim();
  const cocok = PETUGAS_TETAP.filter(function (pilihan) {
    return pilihan.toLowerCase() === nama.toLowerCase();
  })[0];

  if (!cocok) {
    return { ok: false, message: "Petugas harus Farhan atau Arga." };
  }

  sheet.getRange(nomor, KOLOM.handleBy).setValue(cocok);
  // Waktu penunjukan petugas dicatat untuk pelacakan aktivitas (K)
  sheet.getRange(nomor, KOLOM.handledAt).setValue(new Date()).setNumberFormat(FORMAT_WAKTU);

  return { ok: true, baris: nomor, handleBy: cocok };
}


// ===== VALIDASI DEADLINE DI SHEET =====

function onEdit(e) {
  if (!e || !e.range) return;

  const range = e.range;
  const sheet = range.getSheet();

  // Target hanya sheet SHEET_PERMINTAAN
  if (sheet.getName() !== SHEET_PERMINTAAN) return;

  // Target hanya kolom B (tenggat) mulai baris 2
  if (
    range.getColumn() > KOLOM.tenggat ||
    range.getLastColumn() < KOLOM.tenggat ||
    range.getLastRow() < BARIS_AWAL_DATA
  ) return;

  const timezone = e.source.getSpreadsheetTimeZone();

  // Tanggal hari ini
  const today = Utilities.formatDate(
    new Date(),
    timezone,
    "yyyy-MM-dd"
  );

  // Menghitung tanggal minimum H+2
  const minDate = new Date(today + "T00:00:00Z");
  minDate.setUTCDate(minDate.getUTCDate() + 2);

  const minimum = minDate.toISOString().substring(0, 10);

  const startRow = Math.max(BARIS_AWAL_DATA, range.getRow());
  const endRow = range.getLastRow();

  const invalidCells = [];

  // Memeriksa tanggal yang baru dimasukkan
  for (let row = startRow; row <= endRow; row++) {
    const cell = sheet.getRange(row, KOLOM.tenggat);
    const value = cell.getValue();

    if (value === "") continue;

    let invalid = false;

    // Input harus berupa tanggal
    if (!(value instanceof Date) || isNaN(value.getTime())) {
      invalid = true;
    } else {
      const inputDate = Utilities.formatDate(
        value,
        timezone,
        "yyyy-MM-dd"
      );

      // Menolak semua tanggal sebelum H+2
      if (inputDate < minimum) {
        invalid = true;
      }
    }

    if (invalid) {
      invalidCells.push(cell);
    }
  }

  // Hapus tanggal yang tidak memenuhi syarat
  if (invalidCells.length > 0) {

    invalidCells.forEach(cell => {
      cell.clearContent();
    });

    // Tampilkan notifikasi
    e.source.toast(
      "Ups, deadline yang kamu tentukan tidak dapat terpenuhi. coba masukan deadline H+2 dari hari ini!",
      "Deadline Tidak Valid",
      8
    );
  }
}


// AKTIVASI DATE PICKER
function aktifkanDatePicker() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_PERMINTAAN);

  if (!sheet) {
    SpreadsheetApp.getUi().alert(
      'Sheet "' + SHEET_PERMINTAAN + '" tidak ditemukan!'
    );
    return;
  }

  const range = sheet.getRange(
    "B" + BARIS_AWAL_DATA + ":B" + sheet.getMaxRows()
  );

  range.setNumberFormat("dd/MM/yyyy");

  const rule = SpreadsheetApp.newDataValidation()
    .requireDate()
    .setAllowInvalid(true)
    .setHelpText(
      "Deadline minimal H+2 dari hari ini."
    )
    .build();

  range.setDataValidation(rule);

  SpreadsheetApp.getUi().alert(
    "Date Picker berhasil diaktifkan pada kolom B sheet " +
      SHEET_PERMINTAAN +
      "!"
  );
}
