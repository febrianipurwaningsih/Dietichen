/* ============================================================
 * Dietichen — Aplikasi worksheet pengawas gizi Program MBG
 * Berjalan sepenuhnya di sisi klien (vanilla JS, tanpa server).
 * Model data v3.2: SATU SIKLUS berisi beberapa PAKET MENU (hari);
 * tiap paket = satu tabel bahan; gizi & food cost dihitung per paket,
 * belanja diakumulasikan seluruh paket dalam siklus.
 * v3.4: kolom Serat (g) pada tabel, etiket & rekap Excel; tombol
 * "Unduh Etiket (PNG)" kembali tersedia (seluruh etiket siklus,
 * digambar ulang per kartu lalu digabung dalam SATU gambar).
 * ============================================================ */
(function () {
  'use strict';

  /* ============ 1. Util ============ */
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const fmtRp = (n) => 'Rp ' + (Math.round(n || 0)).toLocaleString('id-ID');
  const fmtNum = (n, dec) => (n == null || isNaN(n)) ? '—' :
    Number(n).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: dec });
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const uid = (p) => p + Math.random().toString(36).slice(2, 9);
  const parseNum = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
  const numOrNull = (v) => { const s = String(v).trim().replace(',', '.'); if (s === '') return null; const n = parseFloat(s); return isNaN(n) ? null : n; };
  const slug = (s) => String(s || '').trim().replace(/[^\w\u00C0-\u024F-]+/g, '_').replace(/^_+|_+$/g, '') || 'etiket';

  function showToast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ============ 2. Indeks TKPI ============ */
  const TKPI_IDX = {};      // kode -> row array
  const TKPI_BYNAME = {};   // lowercase nama -> row array
  const TKPI_SEARCH = [];   // [{q: lowercase nama, r: row}]
  (function buildIndex() {
    TKPI_DATA.forEach(function (r) {
      TKPI_IDX[r[0]] = r;
      const low = r[1].toLowerCase();
      if (!TKPI_BYNAME[low]) TKPI_BYNAME[low] = r;
      TKPI_SEARCH.push({ q: low, r: r });
    });
  })();
  const TF = {}; TKPI_FIELDS.forEach((f, i) => TF[f] = i);

  /* ============ 3. Definisi zat gizi ============ */
  const AKG_LABELS = {
    energi: ['Energi', 'kkal'], protein: ['Protein', 'g'], lemak: ['Lemak, total', 'g'],
    omega3: ['Lemak, Omega 3', 'g'], omega6: ['Lemak, Omega 6', 'g'], kh: ['Karbohidrat', 'g'],
    serat: ['Serat', 'g'], air: ['Air', 'ml'], vitA: ['Vitamin A', 'RE'], vitD: ['Vitamin D', 'mcg'],
    vitE: ['Vitamin E', 'mcg'], vitK: ['Vitamin K', 'mcg'], b1: ['Thiamin (B1)', 'mg'],
    b2: ['Riboflavin (B2)', 'mg'], b3: ['Niasin (B3)', 'mg'], b5: ['Asam Pantotenat (B5)', 'mg'],
    b6: ['Vitamin B6', 'mg'], folat: ['Folat', 'mcg'], b12: ['Vitamin B12', 'mcg'],
    biotin: ['Biotin', 'mcg'], kolin: ['Kolin', 'mg'], vitc: ['Vitamin C', 'mg'],
    ca: ['Kalsium', 'mg'], p: ['Fosfor', 'mg'], mg: ['Magnesium', 'mg'], fe: ['Besi', 'mg'],
    iod: ['Iodium', 'mcg'], zn: ['Seng', 'mg'], se: ['Selenium', 'mcg'], mn: ['Mangan', 'mg'],
    f: ['Fluor', 'mg'], cr: ['Kromium', 'mcg'], k: ['Kalium', 'mg'], na: ['Natrium', 'mg'],
    cl: ['Klor', 'mg'], cu: ['Tembaga', 'mcg']
  };

  /* pemetaan zat gizi perbandingan menu -> kolom TKPI */
  const NUT_COMPARE = [
    { f: 'energi', tk: 'energi', label: 'Energi', unit: 'kkal', dec: 0 },
    { f: 'protein', tk: 'protein', label: 'Protein', unit: 'g', dec: 1 },
    { f: 'lemak', tk: 'lemak', label: 'Lemak', unit: 'g', dec: 1 },
    { f: 'kh', tk: 'kh', label: 'Karbohidrat', unit: 'g', dec: 1 },
    { f: 'serat', tk: 'serat', label: 'Serat', unit: 'g', dec: 1 },
    { f: 'vitA', tk: 'retinol', label: 'Vitamin A', unit: 'RE', dec: 0, re: true },
    { f: 'b1', tk: 'thiamin', label: 'Thiamin (B1)', unit: 'mg', dec: 2 },
    { f: 'b2', tk: 'riboflavin', label: 'Riboflavin (B2)', unit: 'mg', dec: 2 },
    { f: 'b3', tk: 'niasin', label: 'Niasin (B3)', unit: 'mg', dec: 2 },
    { f: 'b6', tk: 'b6', label: 'Vitamin B6', unit: 'mg', dec: 2 },
    { f: 'folat', tk: 'folat', label: 'Folat', unit: 'mcg', dec: 0 },
    { f: 'b12', tk: 'b12', label: 'Vitamin B12', unit: 'mcg', dec: 0 },
    { f: 'vitc', tk: 'vitc', label: 'Vitamin C', unit: 'mg', dec: 1 },
    { f: 'ca', tk: 'kalsium', label: 'Kalsium', unit: 'mg', dec: 0 },
    { f: 'fe', tk: 'besi', label: 'Besi', unit: 'mg', dec: 1 },
    { f: 'zn', tk: 'seng', label: 'Seng', unit: 'mg', dec: 1 },
    { f: 'k', tk: 'kalium', label: 'Kalium', unit: 'mg', dec: 0 }
  ];
  const MAIN_COMPARE = ['energi', 'protein', 'lemak', 'kh', 'serat'];

  /* ============ 4. State (v3.2 — siklus multi-paket, buffer per bahan) ============ */
  const LS_KEY = 'dietichen_v3';
  const LS_KEY_V2 = 'dietichen_v2';
  const LS_KEY_V1 = 'dietichen_v1';
  const PORSI_SIANG = 0.35; // makan siang = 35% AKG (1 porsi MBG)
  let state = defaultState();

  function defaultState() {
    return {
      pengawas: { nama: '', jabatan: '' },
      kategori: 'tk_paud',
      siklus: '',
      paket: [],
      paketAktif: null,
      jumlahPM: 0,
      targetHarga: 0,
      bumbu: { aktif: false, mode: 'nominal', nilai: 0 },
      belanja: { aktif: false, bufferDefault: 10 },
      akgCollapsed: false,
      updatedAt: null
    };
  }
  function newPaket(label) {
    return { id: uid('p'), label: label || '', rows: [] };
  }
  function newRow(menu) {
    return { id: uid('b'), menu: menu || '', nama: '', kode: null, bb: 0, harga: 0, buffer: 10 };
  }
  function bufOf(b) { const n = parseNum(b.buffer); return isNaN(n) || n < 0 ? 0 : n; }
  function activePaket() {
    let pk = state.paket.find(p => p.id === state.paketAktif);
    if (!pk) pk = state.paket[0];
    return pk;
  }
  function paketLabel(pk) {
    const l = (pk.label || '').trim();
    if (l) return l;
    return 'Hari ' + (state.paket.indexOf(pk) + 1);
  }
  function findRow(rowId) {
    for (let i = 0; i < state.paket.length; i++) {
      const b = state.paket[i].rows.find(r => r.id === rowId);
      if (b) return { pk: state.paket[i], b: b };
    }
    return null;
  }

  /* v1 (menus terpisah) -> v3 (rows terpadu, perantara) */
  function migrateV1(s) {
    if (!s || !Array.isArray(s.menus)) return null;
    const rows = [];
    s.menus.forEach(m => {
      (m.bahan || []).forEach(b => {
        rows.push({
          id: uid('b'), menu: m.nama || '', nama: b.nama || '',
          kode: b.kode || null, bb: parseNum(b.bb) || 0, harga: parseNum(b.harga) || 0, buffer: 10
        });
      });
    });
    const first = s.menus[0] || {};
    return {
      pengawas: { nama: '', jabatan: '' },
      kategori: s.kategori,
      rows: rows,
      jumlahPM: first.belanja ? (parseNum(first.belanja.porsi) || 0) : 0,
      targetHarga: parseNum(first.targetHarga) || 0,
      bumbu: Object.assign({ aktif: false, mode: 'nominal', nilai: 0 }, first.bumbu),
      belanja: {
        aktif: !!(first.belanja && first.belanja.aktif),
        bufferDefault: first.belanja ? (parseNum(first.belanja.buffer) || 10) : 10
      }
    };
  }

  /* bentuk v3.0/v3.1 (rows flat) -> v3.2 (paket) */
  function toPaketShape(obj) {
    if (Array.isArray(obj.paket)) return obj;
    obj.paket = [Object.assign(newPaket('Hari 1'), { rows: obj.rows || [] })];
    delete obj.rows;
    return obj;
  }

  function normalizeState(s) {
    if (!s) return defaultState();
    if (!Array.isArray(s.rows) && !Array.isArray(s.paket) && Array.isArray(s.menus))
      s = migrateV1(s) || defaultState();
    let out = Object.assign(defaultState(), s);
    out.pengawas = Object.assign({ nama: '', jabatan: '' }, out.pengawas);
    out = toPaketShape(out);
    out.paket = (out.paket || []).map(pk => {
      const p = Object.assign(newPaket(pk.label), pk);
      p.rows = (p.rows || []).map(b => ({
        id: b.id || uid('b'), menu: b.menu || '', nama: b.nama || '',
        kode: b.kode || null, bb: parseNum(b.bb) || 0, harga: parseNum(b.harga) || 0,
        buffer: (b.buffer == null) ? 10 : (parseNum(b.buffer) || 0)
      }));
      return p;
    });
    if (!out.paket.length) out.paket = [newPaket('Hari 1')];
    out.bumbu = Object.assign({ aktif: false, mode: 'nominal', nilai: 0 }, out.bumbu);
    out.belanja = Object.assign({ aktif: false, bufferDefault: 10 }, out.belanja);
    out.jumlahPM = parseNum(out.jumlahPM) || 0;
    out.targetHarga = parseNum(out.targetHarga) || 0;
    out.akgCollapsed = !!out.akgCollapsed;
    out.siklus = String(out.siklus || '');
    out.paketAktif = out.paket.some(p => p.id === out.paketAktif) ? out.paketAktif : out.paket[0].id;
    return sanitizeState(out);
  }

  function sanitizeState(s) {
    if (!KATEGORI_PM[s.kategori]) s.kategori = 'tk_paud';
    return s;
  }

  function loadState() {
    try {
      let raw = localStorage.getItem(LS_KEY);
      let legacy = null;
      if (!raw) { raw = localStorage.getItem(LS_KEY_V2); legacy = 'v2'; }
      if (!raw) { raw = localStorage.getItem(LS_KEY_V1); legacy = 'v1'; }
      if (!raw) return false;
      let obj = JSON.parse(raw);
      if (obj && obj.app === 'dietichen' && obj.state) obj = obj.state;
      state = normalizeState(obj);
      return legacy || 'v3';
    } catch (e) { return false; }
  }

  let saveTimer = null;
  function saveState() {
    state.updatedAt = new Date().toISOString();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(state));
      } catch (e) { /* kuota penuh dsb. */ }
    }, 350);
  }

  /* ============ 5. Target AKG ============ */
  /* Pembanding menu = RATA-RATA AKG seluruh kelompok usia pada kategori
     terpilih × 35% (porsi makan siang). Rentang usia hanya referensi. */
  function categoryAverage() {
    const c = KATEGORI_PM[state.kategori];
    const conds = c.kondisi ? Object.keys(AKG_TAMBAHAN[c.kondisi]) : [null];
    const targets = [];
    c.pilih.forEach(g => {
      const base = AKG_GROUPS[g].v;
      conds.forEach(k => {
        const tam = k ? AKG_TAMBAHAN[c.kondisi][k].d : null;
        const t = {};
        AKG_FIELDS.forEach((f, i) => t[f] = base[i] + (tam && tam[f] ? tam[f] : 0));
        targets.push(t);
      });
    });
    const avg = {};
    AKG_FIELDS.forEach(f => avg[f] = targets.reduce((s, t) => s + t[f], 0) / targets.length);
    return avg;
  }
  /* target pembanding makan siang = rata-rata × 35% */
  function targetSiang() {
    const avg = categoryAverage();
    const t = {};
    AKG_FIELDS.forEach(f => t[f] = avg[f] * PORSI_SIANG);
    return t;
  }
  function pmLabel() {
    return KATEGORI_PM[state.kategori].label;
  }

  /* ============ 6. Navigasi view ============ */
  function switchView(v) {
    $$('.view').forEach(el => el.classList.add('hidden'));
    $('#view-' + v).classList.remove('hidden');
    $$('.nav-btn[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    window.scrollTo({ top: 0 });
  }

  /* ============ 7. Penerima manfaat & panel AKG ============ */
  const KAT_DESC = {
    tk_paud: 'Anak usia 4–6 tahun',
    sd: 'Anak 7–9 th; L/P 10–12 th',
    smp: 'L/P 10–12 th; L/P 13–15 th',
    sma: 'L/P 13–15 th; L/P 16–18 th',
    hamil: 'WUS 19–29 / 30–49 th + trimester',
    menyusui: 'WUS 19–29 / 30–49 th + periode'
  };
  function renderKategori() {
    const grid = $('#kategoriGrid');
    grid.innerHTML = Object.keys(KATEGORI_PM).map(k => {
      const c = KATEGORI_PM[k];
      return '<div class="kat-card' + (state.kategori === k ? ' selected' : '') + '" data-kat="' + k + '">' +
        '<span class="kat-ico">' + c.ikon + '</span><span class="kat-label">' + c.label + '</span>' +
        '<span class="kat-desc">' + KAT_DESC[k] + '</span></div>';
    }).join('');
    $$('.kat-card', grid).forEach(el => el.addEventListener('click', () => {
      state.kategori = el.dataset.kat;
      renderPM(); recalcAll(); saveState();
    }));
  }

  function renderAkgPanel() {
    const el = $('#akgPanel');
    const avg = categoryAverage();
    const tgt = targetSiang();
    const avgItems = [['energi', 'Energi', 'kkal'], ['protein', 'Protein', 'g'], ['lemak', 'Lemak', 'g'],
      ['kh', 'Karbohidrat', 'g'], ['serat', 'Serat', 'g']].map(a =>
        '<span class="avg-item">' + a[1] + ' <b>' + fmtNum(avg[a[0]], 0) + '</b> ' + a[2] + '</span>').join('');
    const tgtItems = [['energi', 'Energi', 'kkal'], ['protein', 'Protein', 'g'], ['lemak', 'Lemak', 'g'],
      ['kh', 'Karbohidrat', 'g'], ['serat', 'Serat', 'g']].map(a =>
        '<span class="avg2-item">' + a[1] + ' <b>' + fmtNum(tgt[a[0]], 0) + '</b> ' + a[2] + '</span>').join('');
    const c = KATEGORI_PM[state.kategori];
    const conds = c.kondisi ? Object.keys(AKG_TAMBAHAN[c.kondisi]) : [null];
    const refRows = [];
    c.pilih.forEach(g => {
      const base = AKG_GROUPS[g].v;
      conds.forEach(k => {
        const tam = k ? AKG_TAMBAHAN[c.kondisi][k].d : null;
        const label = AKG_GROUPS[g].label + (k ? ' (' + AKG_TAMBAHAN[c.kondisi][k].label + ')' : '');
        const en = base[AKG_FIELDS.indexOf('energi')] + (tam && tam.energi ? tam.energi : 0);
        const pr = base[AKG_FIELDS.indexOf('protein')] + (tam && tam.protein ? tam.protein : 0);
        const lm = base[AKG_FIELDS.indexOf('lemak')] + (tam && tam.lemak ? tam.lemak : 0);
        const kh = base[AKG_FIELDS.indexOf('kh')] + (tam && tam.kh ? tam.kh : 0);
        refRows.push('<tr><td>' + esc(label) + '</td><td class="cell-num">' + fmtNum(en, 0) + '</td>' +
          '<td class="cell-num">' + fmtNum(pr, 0) + '</td><td class="cell-num">' + fmtNum(lm, 0) + '</td>' +
          '<td class="cell-num">' + fmtNum(kh, 0) + '</td></tr>');
      });
    });
    const refTable = '<table class="akg-table"><thead><tr>' +
      '<th>Kelompok Usia (referensi)</th><th>Energi (kkal)</th><th>Protein (g)</th><th>Lemak (g)</th><th>KH (g)</th></tr></thead>' +
      '<tbody>' + refRows.join('') + '</tbody></table>';
    el.innerHTML =
      '<div class="akg-head"><h3>Target AKG 2019 — Kategori ' + esc(c.label) + '</h3>' +
      '<button type="button" class="akg-min" id="btnAkgMin">' + (state.akgCollapsed ? '&#9656; Tampilkan' : '&#9662; Minimize') + '</button></div>' +
      '<div class="akg-body' + (state.akgCollapsed ? ' collapsed' : '') + '" id="akgBody">' +
      '<div class="akg-avg"><span class="avg-lbl">&#10022; Rata-rata AKG/hari — ' + esc(c.label) + ':</span>' + avgItems + '</div>' +
      '<div class="akg-avg2"><span class="avg2-lbl">&#127869;&#65039; Target 1 Porsi Makan Siang (35% rata-rata AKG) — dipakai sebagai pembanding menu:</span>' + tgtItems + '</div>' +
      '<div class="akg-cols"><div class="akg-ref">' + refTable + '</div></div>' +
      '</div>';
    $('#btnAkgMin').addEventListener('click', () => {
      state.akgCollapsed = !state.akgCollapsed;
      renderAkgPanel();
      saveState();
    });
  }

  function renderPM() {
    renderKategori();
    renderAkgPanel();
  }

  /* ============ 8. Perhitungan ============ */
  function tkpiRow(kode) { return kode ? TKPI_IDX[kode] : null; }

  /* BDD ikan: TKPI banyak mencantumkan BDD ikan sebagai "-" (null).
     Aturan praktik: ikan tanpa BDD TKPI dianggap 80% (mis. lele, bandeng,
     gabus, kakap segar). Cakupan: kode GR (ikan segar), GP (ikan & hasil
     laut olahan), DP (kepiting/udang dsb.), DR (siput/kerang dsb.),
     ER (udang) — kecuali "ikan telur" (HP). Sumber keputusan: DKBM. */
  const KODE_IKAN = /^(GR|GP|DP|DR|ER)/;
  const BDD_IKAN_DEFAULT = 80;

  function isFishRow(row) {
    if (!row) return false;
    if (/^HP/.test(row[0])) return false;         // telur ikan asin — bukan daging ikan
    return KODE_IKAN.test(row[0]);
  }

  /* BDD otomatis dari TKPI (tidak diisi pengguna) */
  function bddOf(b) {
    const row = tkpiRow(b.kode);
    if (!row) return null;
    const v = row[TF.bdd];
    if (v != null) return v;
    // ikan: pakai 80 (keputusan pengawas gizi; DKBM)
    if (isFishRow(row)) return BDD_IKAN_DEFAULT;
    return 100;
  }

  function bahanCalc(b) {
    const row = tkpiRow(b.kode);
    const bb = parseNum(b.bb);
    const bdd = bddOf(b);
    const bk = (bdd != null && bdd > 0) ? bb / (bdd / 100) : bb;
    const out = { bk: bk, matched: !!row, bdd: bdd, gizi: null, re: null };
    if (row) {
      const f = 0.01 * bb;
      const g = {};
      ['air', 'energi', 'protein', 'lemak', 'kh', 'serat', 'abu', 'kalsium', 'fosfor', 'besi',
        'natrium', 'kalium', 'tembaga', 'seng', 'retinol', 'bkar', 'kartotal', 'thiamin',
        'riboflavin', 'niasin', 'vitc'].forEach(k => {
          const v = row[TF[k]];
          g[k] = (v == null) ? null : v * f;
        });
      // Vitamin A (RE) = retinol + B-karoten/6 + karotenoid total/12
      const r = row[TF.retinol], bk2 = row[TF.bkar], kt = row[TF.kartotal];
      if (r == null && bk2 == null && kt == null) g.re = null;
      else g.re = ((r || 0) + (bk2 || 0) / 6 + (kt || 0) / 12) * f;
      out.gizi = g;
    }
    return out;
  }

  /* kelompokkan baris berurutan dengan nama menu sama (dalam satu paket) */
  function menuGroups(pk) {
    const groups = [];
    (pk ? pk.rows : []).forEach((b, i) => {
      const name = (b.menu || '').trim();
      const last = groups[groups.length - 1];
      if (name && last && last.name === name) last.items.push({ b, i });
      else groups.push({ name: name, items: [{ b, i }] });
    });
    return groups;
  }

  /* kalkulasi SATU PAKET (satu porsi makan siang) */
  function paketCalc(pk) {
    const rows = pk.rows.map(b => ({ b: b, c: bahanCalc(b) }));
    const tot = {};
    NUT_COMPARE.forEach(n => { tot[n.f] = 0; });
    rows.forEach(rc => {
      if (!rc.c.gizi) return;
      NUT_COMPARE.forEach(n => {
        let v = rc.c.gizi[n.tk];
        if (v == null) return;
        if (n.re) v = null; // ditangani khusus
        if (n.x1000) v = v * 1000;
        if (v != null) tot[n.f] += v;
      });
      if (rc.c.gizi.re != null) tot.vitA += rc.c.gizi.re;
    });
    // food cost paket ini
    let subtotal = 0;
    rows.forEach(rc => { subtotal += (rc.c.bk / 1000) * parseNum(rc.b.harga); });
    let bumbuRp = 0;
    if (state.bumbu.aktif) {
      bumbuRp = state.bumbu.mode === 'persen' ? subtotal * parseNum(state.bumbu.nilai) / 100 : parseNum(state.bumbu.nilai);
    }
    const total = subtotal + bumbuRp;
    const target = parseNum(state.targetHarga);
    const pct = target > 0 ? (total / target) * 100 : null;
    const selisih = target - total;
    return { pk: pk, rows: rows, tot: tot, cost: { subtotal, bumbuRp, total, target, pct, selisih } };
  }

  /* kalkulasi SELURUH SIKLUS: tiap paket + belanja terakumulasi */
  function siklusCalc() {
    const paket = state.paket.map(pk => paketCalc(pk));
    const porsi = parseNum(state.jumlahPM);
    const blRows = [];
    paket.forEach(pc => {
      pc.rows.forEach(rc => {
        const kebG = rc.c.bk * porsi * (1 + bufOf(rc.b) / 100);
        const harga = (kebG / 1000) * parseNum(rc.b.harga);
        blRows.push({ pc: pc, rc: rc, kebG: kebG, kebKg: kebG / 1000, harga: harga });
      });
    });
    return {
      paket: paket, porsi: porsi,
      belanja: { rows: blRows, total: blRows.reduce((s, r) => s + r.harga, 0) }
    };
  }
  function curCalc() { return paketCalc(activePaket()); }

  /* SVG ikon (tong sampah & plus) — inline, tanpa berkas luar */
  const SVG_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
  const SVG_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  /* ============ 9. Render: tab paket & tabel generator ============ */
  function renderPaketBar() {
    const wrap = $('#paketBar');
    if (!wrap) return;
    const pkAktif = activePaket();
    let html = '';
    state.paket.forEach((pk, i) => {
      const aktif = pk.id === state.paketAktif;
      html += '<span class="pkt-tab' + (aktif ? ' aktif' : '') + '" data-act="pilih-paket" data-paket="' + pk.id + '" tabindex="0">' +
        '<span class="pkt-idx">' + (i + 1) + '</span><span class="pkt-name">' + esc(paketLabel(pk)) + '</span>' +
        '<span class="pkt-x" data-act="hapus-paket" data-paket="' + pk.id + '" title="Hapus paket menu ini">&times;</span></span>';
    });
    html += '<button type="button" class="pkt-add" data-act="tambah-paket" title="Tambah paket menu baru (hari berikutnya)">' + SVG_PLUS + ' Tambah Menu Hari Berikutnya</button>';
    wrap.innerHTML = html;
    // judul tabel mengikuti paket aktif
    const lbl = $('#generatorLabel');
    if (lbl) {
      lbl.innerHTML = '&#127869;&#65039; Generator &amp; Kontrol Menu <span class="gen-sub">— ' + esc(paketLabel(pkAktif)) +
        (state.siklus.trim() ? ' · Siklus ' + esc(state.siklus.trim()) : '') + '</span>';
    }
  }

  function renderRows() {
    renderPaketBar();
    const pk = activePaket();
    const tb = $('#tbBahan');
    $('#menuEmpty').classList.toggle('hidden', pk.rows.length > 0);
    // datalist nama menu (seluruh siklus)
    const names = [];
    state.paket.forEach(p => p.rows.forEach(b => {
      const n = (b.menu || '').trim();
      if (n && names.indexOf(n) < 0) names.push(n);
    }));
    let dl = $('#dlMenu');
    if (!dl) {
      dl = document.createElement('datalist');
      dl.id = 'dlMenu';
      document.body.appendChild(dl);
    }
    dl.innerHTML = names.map(n => '<option value="' + esc(n) + '"></option>').join('');

    const groups = menuGroups(pk);
    let html = '';
    let no = 0;
    groups.forEach((gr, gi) => {
      if (gi > 0) html += addMenuRowHtml();
      const rowspan = (gr.name && gr.items.length > 1) ? ' rowspan="' + gr.items.length + '"' : '';
      gr.items.forEach((it, k) => {
        no++;
        html += rowHtml(it.b, no, rowspan && k === 0 ? rowspan : '', rowspan && k > 0);
      });
      html += addRowHtml(gr);
    });
    html += addMenuRowHtml();
    tb.innerHTML = html;

    // tabel food cost: hanya PAKET AKTIF — food cost tiap hari berbeda
    // anggaran, tidak perlu mencampur paket lain di layar (total belanja
    // keseluruhan siklus tetap diakumulasi pada tabel Analisis Belanja)
    const pkA = activePaket();
    $('#tbCost').innerHTML = pkA.rows.map(b => costRowHtml(b)).join('');
    renderBelanja();
    recalcAll();
  }

  function addRowHtml(gr) {
    const lastMenu = (gr.name || '').trim();
    return '<tr class="add-row"><td colspan="12">' +
      '<button type="button" class="btn-add-row" data-act="tambah-bahan" data-menu="' + esc(lastMenu) + '">' +
      SVG_PLUS + ' Tambah bahan' + (lastMenu ? ' untuk ' + esc(lastMenu) : '') + '</button></td></tr>';
  }

  function addMenuRowHtml() {
    return '<tr class="add-menu-row"><td colspan="12" style="text-align:center">' +
      '<button type="button" class="btn-add-menu" data-act="tambah-menu">' + SVG_PLUS + ' Tambah Menu (hidangan baru)</button></td></tr>';
  }

  function rowHtml(b, no, menuSpan, skipMenu) {
    return '<tr data-row="' + b.id + '" class="bahan-row">' +
      '<td class="cell-num">' + no + '</td>' +
      (skipMenu ? '' :
        '<td class="cell-menu"' + menuSpan + '>' +
        '<input class="in-menu" list="dlMenu" autocomplete="off" placeholder="Nama menu… contoh: Nasi" value="' + esc(b.menu || '') + '" data-act="row-menu" data-row="' + b.id + '">' +
        '</td>') +
      '<td class="cell-nama"><div class="bahan-nama-wrap">' +
      '<button type="button" class="btn-del" data-act="hapus-bahan" data-row="' + b.id + '" title="Hapus bahan">' + SVG_TRASH + '</button>' +
      '<span class="ac-host"><input class="in-bahan" autocomplete="off" placeholder="Ketik nama bahan… contoh: Beras" value="' + esc(b.nama) + '" data-act="bahan-nama" data-row="' + b.id + '">' +
      '<div class="bahan-meta" data-meta></div></span></div></td>' +
      '<td class="cell-num"><input type="number" min="0" step="any" class="in-num" value="' + (b.bb || 0) + '" data-act="bahan-bb" data-row="' + b.id + '"></td>' +
      '<td class="cell-num" data-calc="bdd">—</td>' +
      '<td class="cell-num" data-calc="bk">—</td>' +
      '<td class="cell-num" data-calc="energi">—</td>' +
      '<td class="cell-num" data-calc="protein">—</td>' +
      '<td class="cell-num" data-calc="lemak">—</td>' +
      '<td class="cell-num" data-calc="kh">—</td>' +
      '<td class="cell-num" data-calc="serat">—</td>' +
      '<td class="cell-num"><button type="button" class="btn-toggle-detail" data-act="toggle-detail" data-row="' + b.id + '" title="Rincian zat gizi lengkap">&#9662;</button></td>' +
      '</tr>' +
      '<tr class="detail-row hidden" data-detail="' + b.id + '"><td colspan="12"><div class="detail-grid" data-detail-grid></div></td></tr>';
  }

  function costRowHtml(b) {
    return '<tr data-cost="' + b.id + '">' +
      '<td class="c-bahan" data-cnama>—</td>' +
      '<td class="cell-num" data-cbk>—</td>' +
      '<td class="cell-num"><input type="number" min="0" step="any" class="in-num" value="' + (b.harga || 0) + '" data-act="bahan-harga" data-row="' + b.id + '"></td>' +
      '<td class="cell-num" data-cbiaya>—</td></tr>';
  }

  function renderBelanja() {
    const el = $('#belanjaWrap');
    const pkA = activePaket();
    el.innerHTML =
      '<h4>&#128722; Analisis Kebutuhan Belanja <label style="font-weight:600;font-size:.85rem;display:flex;align-items:center;gap:6px">' +
      '<input type="checkbox" id="blAktif"' + (state.belanja.aktif ? ' checked' : '') + '> aktifkan (opsional)</label></h4>' +
      '<div class="belanja-inputs">' +
      '<span style="font-size:.8rem;color:var(--ink-soft)">Tabel berikut untuk <b>' + esc(paketLabel(pkA)) + '</b> saja' +
      (state.siklus.trim() ? ' · Siklus ' + esc(state.siklus.trim()) : '') +
      '; <b>Total Belanja 1 Siklus</b> di baris bawah tetap mengakumulasi seluruh paket. Atur <b>buffer stock per bahan</b> pada kolom Buffer (%).</span>' +
      '</div>' +
      '<div class="tbl-wrap alt"><table class="tbl-belanja"><thead><tr>' +
      '<th>Bahan</th><th>Menu</th><th class="th-buf">Buffer<br>(%)</th><th>Kebutuhan (g)</th><th>Kebutuhan (kg)</th><th>Total Harga (Rp)</th>' +
      '</tr></thead><tbody id="tbBelanja"></tbody>' +
      '<tfoot><tr><td colspan="5">Total Belanja 1 Siklus (seluruh ' + state.paket.length + ' paket)</td><td class="cell-num" data-calc="bl-total">Rp 0</td></tr></tfoot></table></div>' +
      '<p class="fc-note">Kebutuhan = Berat Kotor × jumlah porsi × (1 + Buffer bahan %). Baris menampilkan bahan ' + esc(paketLabel(pkA)) + '; total menggabungkan semua paket dalam siklus.</p>';
    // baris belanja: hanya bahan PAKET AKTIF (harga/buffer paket lain tetap
    // tersimpan di data — diisi saat tab paket itu dibuka)
    $('#tbBelanja').innerHTML = pkA.rows.map(b =>
      '<tr data-bl="' + b.id + '"><td data-bl-nama>—</td><td data-bl-menu>—</td>' +
      '<td class="cell-num"><input type="number" min="0" step="any" class="in-num buf" value="' + (b.buffer == null ? 10 : b.buffer) + '" data-act="bahan-buffer" data-row="' + b.id + '" title="Buffer stock bahan ini (%)"></td>' +
      '<td class="cell-num" data-bl-g>—</td><td class="cell-num" data-bl-kg>—</td><td class="cell-num" data-bl-harga>—</td></tr>').join('');
    $('#blAktif').addEventListener('change', function () {
      state.belanja.aktif = this.checked; recalcAll(); saveState();
    });
  }

  /* pembaruan terarah seluruh angka terhitung */
  function recalcAll() {
    const pk = activePaket();
    const pc = paketCalc(pk);
    const sc = siklusCalc();
    pk.rows.forEach(b => {
      const tr = $('[data-row="' + b.id + '"]');
      if (tr) updateBahanCells(tr, b, pc);
      const tc = $('[data-cost="' + b.id + '"]');
      if (tc) {
        const rc = pc.rows.find(r => r.b === b);
        $('[data-cnama]', tc).textContent = b.nama || '(bahan)';
        $('[data-cbk]', tc).textContent = fmtNum(rc.c.bk, 1);
        $('[data-cbiaya]', tc).textContent = fmtRp((rc.c.bk / 1000) * parseNum(b.harga));
      }
      const tb = $('[data-bl="' + b.id + '"]');
      if (tb) {
        const r = sc.belanja.rows.find(x => x.rc.b === b);
        $('[data-bl-nama]', tb).textContent = b.nama || '(bahan)';
        $('[data-bl-menu]', tb).textContent = (b.menu || '').trim() || '—';
        if (state.belanja.aktif && sc.porsi > 0) {
          $('[data-bl-g]', tb).textContent = fmtNum(r.kebG, 0);
          $('[data-bl-kg]', tb).textContent = fmtNum(r.kebKg, 2);
          $('[data-bl-harga]', tb).textContent = fmtRp(r.harga);
        } else {
          $('[data-bl-g]', tb).textContent = '—';
          $('[data-bl-kg]', tb).textContent = '—';
          $('[data-bl-harga]', tb).textContent = '—';
        }
      }
    });
    // total tabel utama (paket aktif)
    $('[data-calc="tot-bb"]').textContent = fmtNum(pk.rows.reduce((s, b) => s + parseNum(b.bb), 0), 1);
    $('[data-calc="tot-bk"]').textContent = fmtNum(pc.rows.reduce((s, r) => s + r.c.bk, 0), 1);
    $('[data-calc="tot-energi"]').textContent = fmtNum(pc.tot.energi, 1);
    $('[data-calc="tot-protein"]').textContent = fmtNum(pc.tot.protein, 2);
    $('[data-calc="tot-lemak"]').textContent = fmtNum(pc.tot.lemak, 2);
    $('[data-calc="tot-kh"]').textContent = fmtNum(pc.tot.kh, 2);
    $('[data-calc="tot-serat"]').textContent = fmtNum(pc.tot.serat, 2);
    // food cost paket aktif
    $('[data-calc="fc-subtotal"]').textContent = fmtRp(pc.cost.subtotal);
    $('[data-calc="bumbu-rp"]').textContent = 'Bumbu: ' + fmtRp(pc.cost.bumbuRp) +
      (state.bumbu.aktif && state.bumbu.mode === 'persen' ? ' (' + fmtNum(parseNum(state.bumbu.nilai), 1) + '% × subtotal bahan)' : '');
    $('[data-calc="fc-total"]').textContent = fmtRp(pc.cost.total);
    const pctEl = $('[data-calc="fc-pct"]');
    if (pc.cost.pct == null) { pctEl.textContent = '—'; pctEl.className = 'pct-badge pct-ok'; }
    else {
      pctEl.textContent = fmtNum(pc.cost.pct, 1) + '%';
      pctEl.className = 'pct-badge ' + (pc.cost.pct <= 100 ? 'pct-ok' : pc.cost.pct <= 110 ? 'pct-warn' : 'pct-over');
    }
    $('[data-calc="fc-selisih"]').textContent = pc.cost.target > 0 ? fmtRp(pc.cost.selisih) : '—';
    $('[data-calc="fc-selisih-lbl"]').textContent = pc.cost.target > 0
      ? (pc.cost.selisih >= 0 ? 'Sisa anggaran / porsi' : 'Melebihi target / porsi') : 'Selisih terhadap Target';
    $('[data-calc="bl-total"]').textContent = (state.belanja.aktif && sc.porsi > 0) ? fmtRp(sc.belanja.total) : '—';
    const belanjaEl = $('#belanjaWrap');
    if (belanjaEl) belanjaEl.style.opacity = (state.belanja.aktif && sc.porsi > 0) ? '1' : '.6';

    renderCompare(pc);
    renderEtiketAll(sc);
  }

  function updateBahanCells(tr, b, pc) {
    const rc = pc.rows.find(r => r.b === b);
    const meta = $('[data-meta]', tr);
    const bddEl = $('[data-calc="bdd"]', tr);
    if (rc.c.matched) {
      const trow = tkpiRow(b.kode);
      const bddSrc = bddOf(b);                       // sudah termasuk aturan ikan 80
      const isDefault = trow[TF.bdd] == null;        // TKPI tidak mencantumkan
      bddEl.innerHTML = '<span class="bdd-auto" title="' +
        (isDefault && isFishRow(trow)
          ? 'BDD ikan tidak tercantum pada TKPI — dianggap 80% (DKBM)'
          : 'BDD otomatis dari data TKPI 2019') + '">' +
        fmtNum(bddSrc, 0) + (isDefault ? '*' : '') + '</span>';
      $('[data-calc="bk"]', tr).textContent = fmtNum(rc.c.bk, 1);
      $('[data-calc="energi"]', tr).textContent = fmtNum(rc.c.gizi.energi, 1);
      $('[data-calc="protein"]', tr).textContent = fmtNum(rc.c.gizi.protein, 2);
      $('[data-calc="lemak"]', tr).textContent = fmtNum(rc.c.gizi.lemak, 2);
      $('[data-calc="kh"]', tr).textContent = fmtNum(rc.c.gizi.kh, 2);
      $('[data-calc="serat"]', tr).textContent = fmtNum(rc.c.gizi.serat, 2);
      let metaHtml = '<span class="kode-badge">' + trow[0] + '</span>';
      if (isDefault && isFishRow(trow))
        metaHtml += '<div class="bdd-note">BDD ikan tidak tercantum pada TKPI — dianggap 80% (DKBM).</div>';
      else if (isDefault)
        metaHtml += '<div class="bdd-note">BDD tidak tercantum pada TKPI — dianggap 100%.</div>';
      meta.innerHTML = metaHtml;
    } else {
      bddEl.textContent = '—';
      $('[data-calc="bk"]', tr).textContent = parseNum(b.bb) ? fmtNum(rc.c.bk, 1) : '—';
      ['energi', 'protein', 'lemak', 'kh', 'serat'].forEach(k => $('[data-calc="' + k + '"]', tr).textContent = '—');
      meta.innerHTML = b.nama ? '<div class="bahan-warn">&#9888; Bahan tidak ditemukan pada data TKPI 2019 — gizi tidak dihitung.</div>' : '';
    }
    const detTr = $('[data-detail="' + b.id + '"]');
    const grid = detTr ? $('[data-detail-grid]', detTr) : null;
    if (grid && grid.dataset.for === b.id) fillDetailGrid(grid, b);
  }

  function fillDetailGrid(grid, b) {
    const c = bahanCalc(b);
    if (!c.matched) { grid.innerHTML = '<div class="dg-src">Pilih bahan dari TKPI 2019 untuk melihat rincian zat gizi.</div>'; return; }
    const trow = tkpiRow(b.kode);
    const g = c.gizi;
    const item = (l, v, u) => '<div class="dg-item"><b>' + l + ':</b> ' + (v == null ? '—' : fmtNum(v, 2)) + ' ' + u + '</div>';
    const bddTxt = trow[TF.bdd] == null
      ? (isFishRow(trow) ? '80* (ikan, tidak tercantum — DKBM)' : '100* (tidak tercantum)')
      : fmtNum(trow[TF.bdd], 0) + '%';
    grid.innerHTML =
      '<div class="dg-src">Kode TKPI: <b>' + trow[0] + '</b> • Sumber: <b>' + esc(trow[2]) + '</b> • per ' + fmtNum(parseNum(b.bb), 1) + ' g berat bersih • BDD: <b>' + bddTxt + '</b></div>' +
      item('Energi', g.energi, 'kkal') + item('Protein', g.protein, 'g') + item('Lemak', g.lemak, 'g') +
      item('Karbohidrat', g.kh, 'g') + item('Serat', g.serat, 'g') + item('Air', g.air, 'g') + item('Abu', g.abu, 'g') +
      item('Kalsium', g.kalsium, 'mg') + item('Fosfor', g.fosfor, 'mg') + item('Besi', g.besi, 'mg') +
      item('Natrium', g.natrium, 'mg') + item('Kalium', g.kalium, 'mg') + item('Tembaga', g.tembaga, 'mg') +
      item('Seng', g.seng, 'mg') + item('Retinol', g.retinol, 'mcg') + item('B-Karoten', g.bkar, 'mcg') +
      item('Kar. Total', g.kartotal, 'mcg') + item('Thiamin', g.thiamin, 'mg') + item('Riboflavin', g.riboflavin, 'mg') +
      item('Niasin', g.niasin, 'mg') + item('Vit C', g.vitc, 'mg') +
      item('Vit A (RE)', g.re, 'RE');
  }

  function renderCompare(pc) {
    const wrap = $('#akgCompare');
    if (!wrap) return;
    const detailsEl = $('#akgCmpMore');
    const wasOpen = detailsEl ? detailsEl.open : false;
    const t = targetSiang(); // pembanding = 35% rata-rata AKG kategori
    const main = NUT_COMPARE.filter(n => MAIN_COMPARE.includes(n.f));
    const mainHtml = main.map(n => {
      const val = pc.tot[n.f];
      const pct = t[n.f] > 0 ? (val / t[n.f]) * 100 : 0;
      const cls = pct >= 90 && pct <= 110 ? 'cmp-ok' : (pct < 40 ? 'cmp-low' : (pct > 150 ? 'cmp-high' : 'cmp-mid'));
      const pcls = pct >= 90 && pct <= 110 ? 'pct-ok' : (pct < 40 ? 'pct-low' : (pct > 150 ? 'pct-high' : 'pct-mid'));
      const w = Math.max(0, Math.min(100, pct));
      return '<div class="cmp-item"><div class="cmp-top"><b>' + n.label + '</b>' +
        '<span class="cmp-val ' + pcls + '">' + fmtNum(pct, 0) + '%</span></div>' +
        '<div class="cmp-bar"><div class="' + cls + '" style="width:' + w + '%"></div></div>' +
        '<div class="cmp-top" style="margin-top:2px"><span>' + fmtNum(val, n.dec) + ' ' + n.unit + '</span><span>/' + fmtNum(t[n.f], 0) + '</span></div></div>';
    }).join('');
    const allRows = NUT_COMPARE.map(n => {
      const val = pc.tot[n.f];
      const tg = t[n.f];
      const pct = tg > 0 ? (val / tg) * 100 : null;
      return '<tr><td>' + n.label + ' (' + n.unit + ')</td><td>' + fmtNum(val, n.dec) + '</td>' +
        '<td>' + fmtNum(tg, 1) + '</td><td><b>' + (pct == null ? '—' : fmtNum(pct, 0) + '%') + '</b></td></tr>';
    }).join('');
    wrap.innerHTML = '<h4>Pemenuhan Gizi Makan Siang — ' + esc(paketLabel(pc.pk)) + ' · vs 35% Rata-rata AKG ' + esc(pmLabel()) + '</h4>' +
      '<div class="cmp-main">' + mainHtml + '</div>' +
      '<details class="cmp-more" id="akgCmpMore"' + (wasOpen ? ' open' : '') + '><summary>Lihat semua zat gizi (17 zat)</summary>' +
      '<table class="tbl-cmp"><thead><tr><th>Zat Gizi</th><th>Nilai Tercapai</th><th>Target 35% Rata-rata AKG</th><th>% Pemenuhan</th></tr></thead>' +
      '<tbody>' + allRows + '</tbody></table></details>';
  }
  /* ============ 10. Etiket (multi-paket) ============ */
  const LOGO_DATAURI = 'data:image/png;base64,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';

  function etiketData(pc) {
    const pk = pc.pk;
    const names = [];
    pk.rows.forEach(b => {
      const n = (b.menu || '').trim();
      if (n && names.indexOf(n) < 0) names.push(n);
    });
    const nama = (state.pengawas && state.pengawas.nama || '').trim();
    const jabatan = (state.pengawas && state.pengawas.jabatan || '').trim();
    return {
      paket: paketLabel(pk),
      pm: pmLabel(),
      siklus: (state.siklus || '').trim(),
      pengawas: nama,
      pengawasLengkap: jabatan ? (nama ? nama + ' — ' + jabatan : jabatan) : nama,
      jumlah: parseNum(state.jumlahPM) || 0,
      menus: names.join(', '),
      tot: pc.tot,
      harga: pc.cost.total,
      tanggal: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    };
  }

  /* grid etiket seluruh paket — makin banyak paket, kartu makin kecil
     (maksimal 4 kolom; baris ke bawah tidak terbatas) */
  function renderEtiketAll(sc) {
    const list = $('#etiketList');
    const withData = sc.paket.filter(pc => pc.pk.rows.some(b => b.nama || (b.menu || '').trim()));
    if (!withData.length) {
      list.innerHTML = '<p class="etiket-empty">Etiket akan muncul otomatis setelah Anda mengisi menu dan bahan.</p>';
      return;
    }
    list.innerHTML = withData.map(pc => etiketHtml(pc)).join('');
  }

  function etiketHtml(pc) {
    const d = etiketData(pc);
    // Etiket RINGKAS: tetap persegi panjang (≈ 2:1) seperti kartu aslinya —
    // tidak memanjang ke bawah; semua teks diperkecil.
    return '<div class="etiket" data-etiket="' + pc.pk.id + '">' +
      '<div class="etiket-head">' +
      '<img class="etiket-logo" src="' + LOGO_DATAURI + '" alt="Logo Dietichen">' +
      '<div><span class="et-title">Dietichen — Etiket Menu MBG</span>' +
      '<span class="et-sub">PROGRAM MAKAN BERGIZI GRATIS</span></div>' +
        '<span class="et-paket">' + esc(d.paket) + (d.siklus ? ' · ' + esc(d.siklus) : '') + '</span></div>' +
      '<div class="etiket-body">' +
      '<div class="etiket-idn"><span class="idn-l">Pengawas Gizi: <b>' + esc(d.pengawasLengkap || '—') + '</b></span>' +
      '<span class="idn-r">Penerima Manfaat: <b>' + esc(d.pm) + '</b></span></div>' +
      '<div class="etiket-gizi">' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.energi, 0) + '</div><div class="eg-lbl">Energi (kkal)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.protein, 1) + '</div><div class="eg-lbl">Protein (g)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.lemak, 1) + '</div><div class="eg-lbl">Lemak (g)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.kh, 1) + '</div><div class="eg-lbl">Karbohidrat (g)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.serat, 1) + '</div><div class="eg-lbl">Serat (g)</div></div>' +
      '</div>' +
      '<div class="etiket-menu"><span class="em-lbl">Menu:</span> ' + esc(d.menus || '(belum ada nama menu)') + '</div>' +
      '<div class="etiket-harga"><span>Harga per Porsi</span><b>' + fmtRp(d.harga) + '</b></div>' +
      '</div>' +
      '<div class="etiket-foot"><span>Tanggal Cetak: <b>' + esc(d.tanggal) + '</b></span>' +
      '<span class="et-credit">Dietichen — by Febriani Purwaningsih, S.Gz, Dietisien</span></div>' +
      '</div>';
  }


  /* ---- Etiket sebagai gambar (canvas) — v3.4 ----
     Diporting kembali dari v3.1, disesuaikan: digambar PER PAKET
     (data etiketData(pc)), kotak gizi kini 5 buah (termasuk Serat),
     plus badge "paket · siklus" di kanan atas seperti kartu di layar. */
  function drawEtiketCard(scale, d, cb) {
    const W = 760;
    const TEAL = '#17797a', TEAL_DEEP = '#0c4647', INK = '#1f2d2d', SOFT = '#54676a',
      ORANGE = '#c98a4b', AMBER_LINE = '#ecd9bd', TEAL_LINE = '#bfe0de';
    const F = (w, s) => (w ? w + ' ' : '') + (s || 15) + 'px "Segoe UI", Arial, sans-serif';

    /* Layout dihitung dulu agar tinggi kartu PAS dengan isi — tidak ada
       ruang kosong atau pemotongan (perbaikan cutting etiket). */
    const hasPengawas = !!d.pengawasLengkap;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = F('700', 14.5);
    const wrapProbe = (text, maxW, maxLines) => {
      const words = String(text).split(' ');
      const lines = []; let cur = '';
      words.forEach(wd => {
        const test = cur ? cur + ' ' + wd : wd;
        if (probe.measureText(test).width > maxW && cur) {
          lines.push(cur); cur = wd;
          if (lines.length === maxLines) return;
        } else cur = test;
      });
      if (cur && lines.length < maxLines) lines.push(cur);
      return lines;
    };
    const menuLines = wrapProbe(d.menus || '(belum ada nama menu)', W - 230, 2);

    const PAD_TOP = 94;                        // baris info pertama mulai di bawah header (64) + jarak
    let y = PAD_TOP;
    if (hasPengawas) y += 23;
    y += 23 + 23;                              // penerima manfaat + jumlah
    const yMenu = y;                           // baris "Daftar Menu"
    const menuEnd = yMenu + (menuLines.length - 1) * 19;
    const gy = menuEnd + 30, gh = 66, gap = 10; // kotak gizi
    const hy = gy + gh + 14, hh = 46;           // pita harga
    const fh = 36;                              // pita bawah
    const H = hy + hh + 14 + fh + 4;

    const canvas = document.createElement('canvas');
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    function rr(x, yy, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, yy);
      ctx.arcTo(x + w, yy, x + w, yy + h, r);
      ctx.arcTo(x + w, yy + h, x, yy + h, r);
      ctx.arcTo(x, yy + h, x, yy, r);
      ctx.arcTo(x, yy, x + w, yy, r);
      ctx.closePath();
    }
    function grad(x0, y0, x1, y1, c0, c1) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, c0); g.addColorStop(1, c1);
      return g;
    }
    function wrap(text, maxW, maxLines) {
      const words = String(text).split(' ');
      const lines = []; let cur = '';
      words.forEach(wd => {
        const test = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur); cur = wd;
          if (lines.length === maxLines) return;
        } else cur = test;
      });
      if (cur && lines.length < maxLines) lines.push(cur);
      if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
        let t = lines[maxLines - 1];
        while (ctx.measureText(t + '…').width > maxW && t.length > 1) t = t.slice(0, -1);
        lines[maxLines - 1] = t + '…';
      }
      return lines;
    }

    // kartu
    ctx.fillStyle = '#ffffff';
    rr(1.5, 1.5, W - 3, H - 3, 16); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = TEAL;
    rr(1.5, 1.5, W - 3, H - 3, 16); ctx.stroke();

    // header
    ctx.fillStyle = grad(0, 0, W, 0, '#fffdf7', '#fff6e3');
    ctx.fillRect(3, 3, W - 6, 64);
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, 67); ctx.lineTo(W - 3, 67); ctx.stroke();

    const img = new Image();
    img.onload = function () {
      ctx.drawImage(img, 22, 10, 46, 46);
      ctx.fillStyle = TEAL_DEEP; ctx.font = F('700', 19); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Dietichen — Etiket Menu MBG', 82, 32);
      ctx.fillStyle = ORANGE; ctx.font = F('700', 9.5);
      ctx.fillText('P R O G R A M   M A K A N   B E R G I Z I   G R A T I S', 82, 50);
      // badge paket · siklus (kanan atas, seperti kartu di layar)
      const badge = (d.paket || '') + (d.siklus ? ' · ' + d.siklus : '');
      if (badge) {
        ctx.font = F('800', 10.5);
        const bw = ctx.measureText(badge).width + 22;
        ctx.fillStyle = '#eef8f5';
        rr(W - 24 - bw, 22, bw, 24, 12); ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = TEAL_LINE;
        rr(W - 24 - bw, 22, bw, 24, 12); ctx.stroke();
        ctx.fillStyle = TEAL_DEEP; ctx.textAlign = 'center';
        ctx.fillText(badge, W - 24 - bw / 2, 38);
      }

      // baris info
      let yy = PAD_TOP;
      const row = (yv, lbl, val, valBold) => {
        ctx.fillStyle = SOFT; ctx.font = F('600', 13.5); ctx.textAlign = 'left';
        ctx.fillText(lbl, 24, yv, 170);
        ctx.fillStyle = INK; ctx.font = F(valBold ? '700' : '', 14.5);
        ctx.fillText(val, 206, yv, W - 230);
      };
      if (hasPengawas) {
        row(yy, 'Pengawas Gizi', d.pengawasLengkap, true);
        yy += 23;
      }
      row(yy, 'Penerima Manfaat', d.pm, true);
      yy += 23;
      row(yy, 'Jumlah Penerima Manfaat', d.jumlah > 0 ? fmtNum(d.jumlah, 0) + ' porsi' : '—', true);
      yy += 23;
      ctx.font = F('600', 13.5); ctx.fillStyle = SOFT;
      ctx.fillText('Daftar Menu', 24, yMenu, 170);
      ctx.fillStyle = INK; ctx.font = F('700', 14.5);
      const lines = wrap(d.menus || '(belum ada nama menu)', W - 230, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, 206, yMenu + i * 19));

      // kotak gizi — 5 buah (v3.4: + Serat)
      const gw = (W - 48 - 4 * gap) / 5;
      const boxes = [
        [fmtNum(d.tot.energi, 0), 'Energi (kkal)'],
        [fmtNum(d.tot.protein, 1), 'Protein (g)'],
        [fmtNum(d.tot.lemak, 1), 'Lemak (g)'],
        [fmtNum(d.tot.kh, 1), 'Karbohidrat (g)'],
        [fmtNum(d.tot.serat, 1), 'Serat (g)']
      ];
      boxes.forEach((bx, i) => {
        const x = 24 + i * (gw + gap);
        ctx.fillStyle = grad(x, gy, x + gw, gy + gh, '#eef8f5', '#e2f2ec');
        rr(x, gy, gw, gh, 10); ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = TEAL_LINE; rr(x, gy, gw, gh, 10); ctx.stroke();
        ctx.fillStyle = TEAL_DEEP; ctx.font = F('800', 18);
        ctx.textAlign = 'center';
        ctx.fillText(bx[0], x + gw / 2, gy + 30);
        ctx.fillStyle = SOFT; ctx.font = F('600', 9.5);
        ctx.fillText(bx[1], x + gw / 2, gy + 49);
      });

      // pita harga
      ctx.fillStyle = grad(0, hy, W, hy + hh, '#fff6e8', '#fdf0da');
      rr(24, hy, W - 48, hh, 10); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = AMBER_LINE; rr(24, hy, W - 48, hh, 10); ctx.stroke();
      ctx.fillStyle = '#8a6a3f'; ctx.font = F('700', 14.5); ctx.textAlign = 'left';
      ctx.fillText('Harga per Porsi', 40, hy + 29);
      ctx.fillStyle = ORANGE; ctx.font = F('800', 20); ctx.textAlign = 'right';
      ctx.fillText(fmtRp(d.harga), W - 40, hy + 30);

      // pita bawah (menempel rapi di dasar kartu)
      const fy = H - fh - 2;
      ctx.fillStyle = grad(0, fy, W, fy + fh, '#eef8f5', '#e4f2ee');
      ctx.fillRect(3, fy, W - 6, fh);
      ctx.strokeStyle = TEAL_LINE; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(3, fy); ctx.lineTo(W - 3, fy); ctx.stroke();
      ctx.fillStyle = SOFT; ctx.font = F('600', 11);
      ctx.textAlign = 'left';
      ctx.fillText('Tanggal Cetak: ' + d.tanggal, 24, fy + 23);
      ctx.textAlign = 'right';
      // lisensi: kecil, tidak tebal, tetap di pojok kanan bawah
      ctx.fillStyle = SOFT; ctx.font = F('', 9.5);
      ctx.fillText('Dietichen — by Febriani Purwaningsih, S.Gz, Dietisien', W - 24, fy + 22);

      cb(canvas);
    };
    img.src = LOGO_DATAURI;
  }

  /* Unduh PNG: seluruh etiket siklus digabung dalam SATU gambar
     (tiap kartu digambar scale 2, lalu disusun vertikal). */
  function unduhEtiketPng() {
    const sc = siklusCalc();
    const list = sc.paket.filter(pc => pc.pk.rows.some(b => b.nama || (b.menu || '').trim()));
    if (!list.length) {
      showToast('Isi menu dan bahan terlebih dahulu untuk membuat etiket.');
      return;
    }
    const SCALE = 2;
    const datas = list.map(pc => etiketData(pc));
    const cards = [];
    let idx = 0;
    function next() {
      if (idx >= datas.length) { finish(); return; }
      drawEtiketCard(SCALE, datas[idx], function (canvas) {
        cards.push(canvas);
        idx++;
        next();
      });
    }
    function finish() {
      const GAPY = 36 * SCALE;
      const W = cards[0].width;
      const totalH = cards.reduce((s, c) => s + c.height, 0) + GAPY * (cards.length - 1);
      const out = document.createElement('canvas');
      out.width = W; out.height = totalH;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, totalH);
      let oy = 0;
      cards.forEach(c => { ctx.drawImage(c, 0, oy); oy += c.height + GAPY; });
      out.toBlob(function (blob) {
        if (!blob) { showToast('Gagal membuat gambar etiket.'); return; }
        downloadBlob(blob, 'Dietichen_Etiket_' + slug(state.siklus || 'siklus') + '_' +
          new Date().toISOString().slice(0, 10) + '.png');
        showToast('Etiket berhasil diunduh sebagai PNG (' + cards.length +
          ' kartu dalam satu gambar).');
      }, 'image/png');
    }
    next();
  }

  /* ============ 11. Autocomplete TKPI ============ */
  function attachAutocomplete(input, onPick) {
    let drop = null, items = [], active = -1;
    function close() {
      if (drop) { drop.remove(); drop = null; items = []; active = -1; }
    }
    function position() {
      // dropdown fixed di bawah input — menembus batas tabel; jika ruang
      // bawah tidak cukup, naik ke atas input.
      const r = input.getBoundingClientRect();
      const h = drop ? drop.offsetHeight : 280;
      const below = r.bottom + 3;
      if (below + h > window.innerHeight - 8 && r.top - h - 3 > 8) {
        drop.style.top = (r.top - h - 3) + 'px';
      } else {
        drop.style.top = Math.max(8, below) + 'px';
        drop.style.maxHeight = Math.max(160, window.innerHeight - below - 8) + 'px';
      }
      drop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 360)) + 'px';
    }
    function open() {
      const q = input.value.trim().toLowerCase();
      const res = searchTkpi(q);
      close();
      if (!res.length) return;
      drop = document.createElement('div');
      drop.className = 'ac-drop';
      drop.innerHTML = res.map((r, i) =>
        '<div class="ac-item' + (i === 0 ? ' active' : '') + '" data-i="' + i + '"><span>' + esc(r[1]) + '</span><span class="ac-kode">' + r[0] + '</span></div>'
      ).join('');
      items = res;
      active = 0;
      document.body.appendChild(drop);
      position();
      $$('.ac-item', drop).forEach(it => {
        it.addEventListener('mousedown', (e) => { e.preventDefault(); pick(parseInt(it.dataset.i, 10)); });
      });
    }
    function pick(i) {
      const r = items[i];
      if (r) {
        input.value = r[1];
        onPick(r);
      }
      close();
    }
    function move(d) {
      if (!drop) return;
      const its = $$('.ac-item', drop);
      if (!its.length) return;
      active = (active + d + its.length) % its.length;
      its.forEach((x, i) => x.classList.toggle('active', i === active));
      its[active].scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', () => { open(); });
    input.addEventListener('focus', () => { if (input.value.trim()) open(); });
    input.addEventListener('keydown', (e) => {
      if (!drop) { if (e.key === 'ArrowDown') open(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape') { close(); }
    });
    input.addEventListener('blur', () => setTimeout(close, 120));
    window.addEventListener('scroll', () => { if (drop) position(); }, true);
  }
  function searchTkpi(q) {
    if (!q) return TKPI_SEARCH.slice(0, 12).map(x => x.r);
    const starts = [], incl = [];
    for (let i = 0; i < TKPI_SEARCH.length; i++) {
      const s = TKPI_SEARCH[i];
      const pos = s.q.indexOf(q);
      if (pos === 0) starts.push(s.r);
      else if (pos > 0) incl.push(s.r);
      if (starts.length + incl.length >= 60) break;
    }
    return starts.concat(incl).slice(0, 20);
  }

  /* ============ 12. Event ============ */
  function rowOf(rowId) {
    const f = findRow(rowId);
    return f ? f.b : null;
  }

  document.addEventListener('click', function (e) {
    const nav = e.target.closest('[data-view]');
    if (nav && nav.classList.contains('nav-btn')) { switchView(nav.dataset.view); return; }
    // tombol dalam tab paket: cek tombol hapus lebih dulu (di dalam span tab)
    const delPaket = e.target.closest('[data-act="hapus-paket"]');
    if (delPaket) {
      const id = delPaket.dataset.paket;
      if (state.paket.length <= 1) { showToast('Minimal harus ada satu paket menu.'); return; }
      const pk = state.paket.find(p => p.id === id);
      const nBahan = pk ? pk.rows.length : 0;
      if (!confirm('Hapus paket "' + (pk ? paketLabel(pk) : '') + '" (' + nBahan + ' bahan)?')) return;
      state.paket = state.paket.filter(p => p.id !== id);
      if (state.paketAktif === id) state.paketAktif = state.paket[0].id;
      renderRows(); saveState();
      showToast('Paket menu dihapus.');
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const rowId = btn.dataset.row;
    if (act === 'pilih-paket') {
      state.paketAktif = btn.dataset.paket;
      renderRows(); saveState();
    } else if (act === 'tambah-paket') {
      const pk = newPaket('');
      state.paket.push(pk);
      state.paketAktif = pk.id;
      pk.rows.push(newRow(''));
      renderRows(); saveState();
      showToast('Paket menu baru ditambahkan. Beri nama hari/labelnya pada tab.');
    } else if (act === 'hapus-bahan') {
      const f = findRow(rowId);
      if (f) {
        f.pk.rows = f.pk.rows.filter(r => r.id !== rowId);
        renderRows(); saveState();
      }
    } else if (act === 'tambah-bahan') {
      const pk = activePaket();
      const menu = btn.dataset.menu || '';
      let idx = pk.rows.length;
      if (menu) {
        for (let i = pk.rows.length - 1; i >= 0; i--) {
          if ((pk.rows[i].menu || '').trim() === menu) { idx = i + 1; break; }
        }
      }
      pk.rows.splice(idx, 0, newRow(menu));
      renderRows(); saveState();
      const input = document.querySelector('[data-act="bahan-nama"][data-row="' + pk.rows[idx].id + '"]');
      if (input) input.focus();
    } else if (act === 'tambah-menu') {
      const pk = activePaket();
      pk.rows.push(newRow(''));
      renderRows(); saveState();
      const inputs = $$('.in-menu');
      if (inputs.length) {
        inputs[inputs.length - 1].focus();
        inputs[inputs.length - 1].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else if (act === 'toggle-detail') {
      const row = $('[data-detail="' + rowId + '"]');
      const grid = row ? $('[data-detail-grid]', row) : null;
      if (row && grid) {
        if (!row.classList.contains('hidden')) {
          row.classList.add('hidden');
          grid.dataset.for = '';
        } else {
          grid.dataset.for = rowId;
          fillDetailGrid(grid, rowOf(rowId));
          row.classList.remove('hidden');
        }
      }
    }
  });

  document.addEventListener('input', function (e) {
    const el = e.target;
    const act = el.dataset ? el.dataset.act : null;
    if (!act) {
      if (el.id === 'inJumlahPM') { state.jumlahPM = numOrNull(el.value) || 0; recalcAll(); saveState(); }
      else if (el.id === 'inTargetHarga') { state.targetHarga = numOrNull(el.value) || 0; recalcAll(); saveState(); }
      else if (el.id === 'bmNilai') { state.bumbu.nilai = numOrNull(el.value) || 0; recalcAll(); saveState(); }
      else if (el.id === 'inPengawas') { state.pengawas.nama = el.value; recalcAll(); saveState(); }
      else if (el.id === 'inPengawasJabatan') { state.pengawas.jabatan = el.value; recalcAll(); saveState(); }
      else if (el.id === 'inSiklus') { state.siklus = el.value; recalcAll(); saveState(); }
      else if (el.classList && el.classList.contains('pkt-name-input')) {
        // edit label paket langsung pada tab
        const pk = state.paket.find(p => p.id === el.dataset.paket);
        if (pk) { pk.label = el.value; renderPaketBar(); recalcAll(); saveState(); }
      }
      return;
    }
    const rowId = el.dataset.row;
    if (act === 'row-menu') {
      const f = findRow(rowId);
      if (f) {
        // ganti nama hidangan: berlaku untuk SELURUH bahan dalam kelompok
        // menu ini (rename hidangan), bukan memecah kelompok.
        const groups = menuGroups(f.pk);
        const gr = groups.find(g => g.items.some(it => it.b === f.b));
        (gr ? gr.items.map(it => it.b) : [f.b]).forEach(b => { b.menu = el.value; });
        const names = [];
        state.paket.forEach(p => p.rows.forEach(b => {
          const n = (b.menu || '').trim();
          if (n && names.indexOf(n) < 0) names.push(n);
        }));
        const dl = $('#dlMenu');
        if (dl) dl.innerHTML = names.map(n => '<option value="' + esc(n) + '"></option>').join('');
        recalcAll();
      }
    } else if (act === 'bahan-bb') {
      const r = rowOf(rowId); if (r) { r.bb = numOrNull(el.value) || 0; recalcAll(); saveState(); }
    } else if (act === 'bahan-harga') {
      const r = rowOf(rowId); if (r) { r.harga = numOrNull(el.value) || 0; recalcAll(); saveState(); }
    } else if (act === 'bahan-buffer') {
      const r = rowOf(rowId);
      if (r) { r.buffer = numOrNull(el.value); if (r.buffer == null) r.buffer = 0; recalcAll(); saveState(); }
    }
  });

  document.addEventListener('change', function (e) {
    const el = e.target;
    const act = el.dataset ? el.dataset.act : null;
    if (act === 'row-menu') {
      renderRows(); saveState(); // regroup rowspan
    } else if (act === 'bahan-nama') {
      const rowId = el.dataset.row;
      const r = rowOf(rowId);
      if (r) {
        r.nama = el.value;
        const low = el.value.trim().toLowerCase();
        const row = TKPI_BYNAME[low];
        if (row) { r.nama = row[1]; r.kode = row[0]; el.value = row[1]; }
        else r.kode = null;
        recalcAll(); saveState();
      }
    } else if (el.id === 'bmAktif') {
      state.bumbu.aktif = el.checked;
      $('#bmMode').disabled = !el.checked;
      $('#bmNilai').disabled = !el.checked;
      recalcAll(); saveState();
    } else if (el.id === 'bmMode') {
      state.bumbu.mode = el.value; recalcAll(); saveState();
    }
  });

  /* pasang autocomplete pada input nama bahan (delegasi focus) */
  document.addEventListener('focusin', function (e) {
    const el = e.target;
    if (el.classList && el.classList.contains('in-bahan') && !el._ac) {
      el._ac = true;
      attachAutocomplete(el, function (trow) {
        const rowId = el.dataset.row;
        const r = rowOf(rowId);
        if (r) {
          r.nama = trow[1];
          r.kode = trow[0];
          el.value = trow[1];
          recalcAll(); saveState();
        }
      });
    }
  });

  /* ============ 13. Tombol utama ============ */
  $('#btnMulai').addEventListener('click', () => {
    const pk = activePaket();
    if (!pk.rows.length) { pk.rows.push(newRow('')); renderRows(); }
    switchView('workspace');
    saveState();
  });
  $('#btnCetakEtiket').addEventListener('click', () => window.print());
  $('#btnUnduhEtiket').addEventListener('click', unduhEtiketPng);

  /* ---------- Unduh berkas ---------- */
  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  /* ============ 14. Ekspor Excel (rekap 1 siklus) ============ */
  function exportExcel() {
    const anyBahan = state.paket.some(p => p.rows.some(b => b.nama));
    if (!anyBahan) { showToast('Belum ada bahan — isi menu terlebih dahulu.'); return; }
    const X = window.DietichenXLSX, S = X.S, C = X.C;
    const sc = siklusCalc();
    const avg = categoryAverage();
    const t = targetSiang();
    const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const num0 = (v) => v == null ? null : +v.toFixed(2);
    const namaPg = (state.pengawas && state.pengawas.nama || '').trim();
    const jabatanPg = (state.pengawas && state.pengawas.jabatan || '').trim();
    const sik = state.siklus.trim();

    /* --- Sheet 1: Ringkasan (per paket) --- */
    const r1 = [];
    r1.push([C('Dietichen — Rekap Menu & Kontrol Gizi Program MBG', S.TITLE)]);
    r1.push([C('Worksheet digital pengawas gizi — Dietichen by Febriani Purwaningsih, S.Gz, Dietisien', S.NOTE)]);
    if (namaPg) r1.push([C('Pengawas Gizi: ' + namaPg + (jabatanPg ? ' — ' + jabatanPg : ''), S.NOTE)]);
    r1.push([C('Siklus: ' + (sik || '(belum dinamai)') + ' • ' + state.paket.length + ' paket menu • Penerima Manfaat: ' + pmLabel() +
      (parseNum(state.jumlahPM) > 0 ? ' • Jumlah: ' + fmtNum(parseNum(state.jumlahPM), 0) + ' porsi/hari' : ''), S.NOTE)]);
    r1.push([C('Pembanding: 35% Rata-rata AKG 2019/hari kategori ' + pmLabel() + ' (1 porsi makan siang) — Energi ' + fmtNum(t.energi, 0) + ' kkal • Protein ' + fmtNum(t.protein, 0) + ' g • Lemak ' + fmtNum(t.lemak, 0) + ' g • KH ' + fmtNum(t.kh, 0) + ' g (Permenkes No. 28/2019)', S.NOTE)]);
    r1.push([C('Dicetak: ' + tgl, S.NOTE)]);
    r1.push([]);
    r1.push({ h: 30, c: ['No', 'Paket Menu', 'Menu (hidangan)', 'Jml Bahan', 'Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'KH (g)', 'Serat (g)',
      '% Energi Target', '% Protein Target', 'Food Cost (Rp)'].map(h => C(h, S.HEADER)) });
    sc.paket.forEach((pc, pi) => {
      const pk = pc.pk;
      const groups = menuGroups(pk);
      const hidangan = groups.map(g => g.name || '?').join(', ');
      const jml = pk.rows.length;
      const gEn = pc.rows.reduce((s, rc) => s + (rc.c.gizi ? rc.c.gizi.energi : 0), 0);
      const gPr = pc.rows.reduce((s, rc) => s + (rc.c.gizi ? rc.c.gizi.protein : 0), 0);
      const gLm = pc.rows.reduce((s, rc) => s + (rc.c.gizi ? rc.c.gizi.lemak : 0), 0);
      const gKh = pc.rows.reduce((s, rc) => s + (rc.c.gizi ? rc.c.gizi.kh : 0), 0);
      const gSr = pc.rows.reduce((s, rc) => s + (rc.c.gizi ? rc.c.gizi.serat : 0), 0);
      r1.push([
        C(pi + 1, S.NUM0), C(paketLabel(pk)), C(hidangan || '—'), C(jml, S.NUM0),
        C(+gEn.toFixed(2), S.NUM2), C(+gPr.toFixed(2), S.NUM2), C(+gLm.toFixed(2), S.NUM2),
        C(+gKh.toFixed(2), S.NUM2), C(+gSr.toFixed(2), S.NUM2),
        C(t.energi > 0 ? +(gEn / t.energi * 100).toFixed(1) : null, S.PCT),
        C(t.protein > 0 ? +(gPr / t.protein * 100).toFixed(1) : null, S.PCT),
        C(Math.round(pc.cost.total), S.RP)
      ]);
    });
    // rata-rata seluruh siklus
    const nPk = sc.paket.length || 1;
    const sum = { en: 0, pr: 0, lm: 0, kh: 0, sr: 0, cost: 0 };
    sc.paket.forEach(pc => {
      sum.en += pc.tot.energi; sum.pr += pc.tot.protein; sum.lm += pc.tot.lemak;
      sum.kh += pc.tot.kh; sum.sr += pc.tot.serat; sum.cost += pc.cost.total;
    });
    r1.push([C('', S.TOTAL_TEXT), C('RATA-RATA 1 SIKLUS', S.TOTAL_TEXT),
      C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT),
      C(+(sum.en / nPk).toFixed(2), S.TOTAL_NUM2), C(+(sum.pr / nPk).toFixed(2), S.TOTAL_NUM2),
      C(+(sum.lm / nPk).toFixed(2), S.TOTAL_NUM2), C(+(sum.kh / nPk).toFixed(2), S.TOTAL_NUM2),
      C(+(sum.sr / nPk).toFixed(2), S.TOTAL_NUM2),
      C(t.energi > 0 ? +((sum.en / nPk) / t.energi * 100).toFixed(1) : null, S.TOTAL_TEXT),
      C(t.protein > 0 ? +((sum.pr / nPk) / t.protein * 100).toFixed(1) : null, S.TOTAL_TEXT),
      C(Math.round(sum.cost / nPk), S.TOTAL_RP)]);
    r1.push([]);
    r1.push([C('FOOD COST (rata-rata seluruh paket)', S.SECTION)]);
    r1.push([C('Target Harga per Porsi (Rp)', S.BOLD), C(Math.round(parseNum(state.targetHarga)), S.RP)]);
    r1.push([C('Rata-rata Food Cost / Porsi (Rp)', S.BOLD), C(Math.round(sum.cost / nPk), S.RP)]);
    if (state.bumbu.aktif) {
      const lbl = state.bumbu.mode === 'persen' ? 'Bumbu (' + fmtNum(parseNum(state.bumbu.nilai), 1) + '% × food cost bahan)' : 'Bumbu (nominal)';
      r1.push([C(lbl, S.BOLD), C('', S.RP)]);
    }
    r1.push([C('Total Belanja 1 Siklus (Rp)', S.BOLD), C(Math.round(sc.belanja.total), S.RP)]);

    /* --- Sheet 2: Rincian Bahan (seluruh paket) --- */
    const r2 = [];
    r2.push({ h: 32, c: ['Paket', 'Menu', 'Kode TKPI', 'Nama Bahan', 'Sumber', 'Berat Bersih (g)', 'BDD (%)', 'Berat Kotor (g)',
      'Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'KH (g)', 'Serat (g)',
      'Kalsium (mg)', 'Besi (mg)', 'Kalium (mg)', 'Seng (mg)', 'Vit A (RE)', 'Vit C (mg)',
      'Harga/kg (Rp)', 'Biaya (Rp)'].map(h => C(h, S.HEADER)) });
    sc.paket.forEach(pc => {
      const pk = pc.pk;
      pc.rows.forEach(rc => {
        const b = rc.b;
        const g = rc.c.gizi;
        const trow = tkpiRow(b.kode);
        const num = (v) => v == null ? null : C(+v.toFixed(2), S.NUM2);
        r2.push([
          C(paketLabel(pk)), C((b.menu || '').trim() || '(tanpa nama menu)'), C(trow ? trow[0] : '—'), C(b.nama || '—'), C(trow ? trow[2] : '—'),
          C(+parseNum(b.bb).toFixed(2), S.NUM2), C(rc.c.bdd == null ? null : +rc.c.bdd.toFixed(1), S.NUM2),
          C(+rc.c.bk.toFixed(2), S.NUM2),
          g ? num(g.energi) : null, g ? num(g.protein) : null, g ? num(g.lemak) : null,
          g ? num(g.kh) : null, g ? num(g.serat) : null,
          g ? num(g.kalsium) : null, g ? num(g.besi) : null, g ? num(g.kalium) : null,
          g ? num(g.seng) : null, g ? num(g.re) : null, g ? num(g.vitc) : null,
          C(Math.round(parseNum(b.harga)), S.RP), C(Math.round((rc.c.bk / 1000) * parseNum(b.harga)), S.RP)
        ]);
      });
    });

    /* --- Sheet 3: Food Cost (per paket) --- */
    const r3 = [];
    r3.push([C('Food Cost per Paket — Siklus ' + (sik || '(belum dinamai)'), S.TITLE)]);
    if (namaPg) r3.push([C('Pengawas Gizi: ' + namaPg + (jabatanPg ? ' — ' + jabatanPg : ''), S.NOTE)]);
    r3.push([C('Penerima Manfaat: ' + pmLabel(), S.NOTE)]);
    r3.push([]);
    r3.push({ h: 28, c: ['Paket', 'Menu', 'Bahan', 'Berat Kotor (g)', 'Harga per kg (Rp)', 'Biaya (Rp)'].map(h => C(h, S.HEADER)) });
    sc.paket.forEach(pc => {
      const pk = pc.pk;
      pk.rows.forEach(b => {
        const rc = pc.rows.find(r => r.b === b);
        r3.push([C(paketLabel(pk)), C((b.menu || '').trim() || '—'), C(b.nama || '(bahan)'), C(+rc.c.bk.toFixed(2), S.NUM2),
          C(Math.round(parseNum(b.harga)), S.RP), C(Math.round((rc.c.bk / 1000) * parseNum(b.harga)), S.RP)]);
      });
      const tot = pc.cost.subtotal;
      r3.push([C(paketLabel(pk), S.TEXT_SUBTOTAL), C('Subtotal bahan', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
        C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C(Math.round(tot), S.NUM2_SUBTOTAL)]);
    });
    r3.push([]);
    r3.push([C('Biaya bahan = (Berat Kotor ÷ 1000) × harga per kg.', S.NOTE)]);

    /* --- Sheet 4: Analisis Belanja (1 siklus penuh) --- */
    const r4 = [];
    if (state.belanja.aktif && sc.porsi > 0) {
      r4.push([C('Analisis Kebutuhan Belanja 1 Siklus — ' + (sik || '(belum dinamai)'), S.TITLE)]);
      if (namaPg) r4.push([C('Pengawas Gizi: ' + namaPg + (jabatanPg ? ' — ' + jabatanPg : ''), S.NOTE)]);
      r4.push([C('Penerima Manfaat: ' + pmLabel() + ' • ' + fmtNum(sc.porsi, 0) + ' porsi/hari • ' + state.paket.length +
        ' paket • Buffer stock diatur per bahan', S.NOTE)]);
      r4.push([]);
      r4.push({ h: 28, c: ['Paket', 'Menu', 'Bahan', 'Buffer (%)', 'Kebutuhan (g)', 'Kebutuhan (kg)', 'Harga/kg (Rp)', 'Total Harga (Rp)'].map(h => C(h, S.HEADER)) });
      sc.belanja.rows.forEach(r => {
        const b = r.rc.b;
        r4.push([C(paketLabel(r.pc.pk)), C((b.menu || '').trim() || '—'), C(b.nama || '(bahan)'), C(bufOf(b), S.NUM0),
          C(Math.round(r.kebG), S.NUM0), C(+r.kebKg.toFixed(2), S.NUM2), C(Math.round(parseNum(b.harga)), S.RP), C(Math.round(r.harga), S.RP)]);
      });
      r4.push([C('TOTAL BELANJA 1 SIKLUS', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT),
        C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C(Math.round(sc.belanja.total), S.TOTAL_RP)]);
      r4.push([]);
      r4.push([C('Kebutuhan per bahan = Berat Kotor × jumlah porsi × (1 + Buffer bahan %), diakumulasi dari seluruh paket dalam siklus.', S.NOTE)]);
    }

    /* --- Sheet 5: Etiket (ringkasan per paket) --- */
    const r5 = [];
    r5.push([C('Etiket Makanan 1 Siklus — ' + (sik || '(belum dinamai)'), S.TITLE)]);
    r5.push([]);
    r5.push({ h: 26, c: ['Paket', 'Keterangan', 'Nilai'].map(h => C(h, S.HEADER)) });
    sc.paket.forEach(pc => {
      const d = etiketData(pc);
      r5.push([C(d.paket), C('Daftar Menu'), C(d.menus || '(belum ada nama menu)')]);
      if (d.pengawasLengkap) r5.push([C('', S.TEXT), C('Pengawas Gizi'), C(d.pengawasLengkap)]);
      r5.push([C('', S.TEXT), C('Penerima Manfaat'), C(d.pm)]);
      r5.push([C('', S.TEXT), C('Jumlah Penerima Manfaat'), C(d.jumlah > 0 ? fmtNum(d.jumlah, 0) + ' porsi' : '—')]);
      r5.push([C('', S.TEXT), C('Energi (kkal)'), C(num0(d.tot.energi), S.NUM2)]);
      r5.push([C('', S.TEXT), C('Protein (g)'), C(num0(d.tot.protein), S.NUM2)]);
      r5.push([C('', S.TEXT), C('Lemak (g)'), C(num0(d.tot.lemak), S.NUM2)]);
      r5.push([C('', S.TEXT), C('Karbohidrat (g)'), C(num0(d.tot.kh), S.NUM2)]);
      r5.push([C('', S.TEXT), C('Serat (g)'), C(num0(d.tot.serat), S.NUM2)]);
      r5.push([C('', S.TEXT), C('Harga per Porsi'), C(Math.round(d.harga), S.RP)]);
      r5.push([C('', S.TEXT), C('Tanggal Cetak'), C(d.tanggal)]);
    });

    /* --- Sheet 6: Target AKG (referensi per kelompok usia) --- */
    const cKat = KATEGORI_PM[state.kategori];
    const conds = cKat.kondisi ? Object.keys(AKG_TAMBAHAN[cKat.kondisi]) : [null];
    const r6 = [];
    r6.push([C('Target AKG 2019 — Kategori ' + pmLabel(), S.TITLE)]);
    r6.push([C('Pembanding menu = 35% rata-rata AKG kategori (1 porsi makan siang). Sumber: Permenkes RI No. 28 Tahun 2019 (per orang per hari)', S.NOTE)]);
    r6.push([]);
    r6.push({ h: 26, c: ['Zat Gizi', 'Satuan', 'Rata-rata Kategori/hari', 'Target Makan Siang (35%)'].map(h => C(h, S.HEADER)) });
    AKG_FIELDS.forEach(f => {
      if (f === 'bb' || f === 'tb') return;
      const L = AKG_LABELS[f];
      r6.push([C(L[0]), C(L[1], S.TEXT), C(+avg[f].toFixed(2), S.NUM2), C(+(avg[f] * PORSI_SIANG).toFixed(2), S.NUM2)]);
    });
    r6.push([]);
    r6.push([C('REFERENSI: Angka AKG per kelompok usia pada kategori ' + pmLabel(), S.SECTION)]);
    r6.push({ h: 26, c: ['Kelompok Usia (referensi)', 'Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'KH (g)'].map(h => C(h, S.HEADER)) });
    cKat.pilih.forEach(g => {
      const base = AKG_GROUPS[g].v;
      conds.forEach(k => {
        const tam = k ? AKG_TAMBAHAN[cKat.kondisi][k].d : null;
        const label = AKG_GROUPS[g].label + (k ? ' (' + AKG_TAMBAHAN[cKat.kondisi][k].label + ')' : '');
        const idx = (f) => AKG_FIELDS.indexOf(f);
        const en = base[idx('energi')] + (tam && tam.energi ? tam.energi : 0);
        const pr = base[idx('protein')] + (tam && tam.protein ? tam.protein : 0);
        const lm = base[idx('lemak')] + (tam && tam.lemak ? tam.lemak : 0);
        const kh = base[idx('kh')] + (tam && tam.kh ? tam.kh : 0);
        r6.push([C(label), C(en, S.NUM0), C(pr, S.NUM0), C(lm, S.NUM0), C(kh, S.NUM0)]);
      });
    });

    const sheets = [
      { name: 'Ringkasan', rows: r1, widths: [5, 20, 30, 9, 12, 11, 10, 10, 9, 13, 13, 14], landscape: true, printRows: '7:7' },
      { name: 'Rincian Bahan', rows: r2, freezeRow: 1, widths: [14, 24, 10, 28, 12, 12, 8, 12, 10, 10, 9, 8, 8, 10, 10, 10, 10, 10, 9, 12, 12], landscape: true, printRows: '1:1' },
      { name: 'Food Cost', rows: r3, widths: [14, 24, 28, 14, 15, 14], landscape: true, printRows: '4:4' },
      { name: 'Analisis Belanja', rows: r4, widths: [14, 24, 28, 11, 14, 15, 13, 15], landscape: true, printRows: '4:4' },
      { name: 'Etiket', rows: r5, widths: [16, 26, 46] },
      { name: 'Target AKG', rows: r6, widths: [30, 9, 20, 22], printRows: '4:4' }
    ].filter(s => s.rows.length);

    const blob = X.buildWorkbook(sheets);
    downloadBlob(blob, 'Dietichen_Rekap_Siklus_' + slug(sik || 'siklus') + '_' +
      new Date().toISOString().slice(0, 10) + '.xlsx');
    showToast('Rekap Excel 1 siklus (' + state.paket.length + ' paket) berhasil diunduh.');
  }
  $('#btnExcel').addEventListener('click', exportExcel);

  /* ============ 15. Init ============ */
  function renderAll() {
    renderPM();
    renderRows();
  }
  function init() {
    const loaded = loadState();
    if (loaded && loaded !== 'v3') { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {} }
    // pastikan minimal 1 paket & 1 baris input
    if (!state.paket.length) state.paket = [newPaket('Hari 1')];
    state.paketAktif = state.paket.some(p => p.id === state.paketAktif) ? state.paketAktif : state.paket[0].id;
    if (!activePaket().rows.length) activePaket().rows.push(newRow(''));
    renderAll();
    // nilai input umum
    $('#inJumlahPM').value = state.jumlahPM || 0;
    $('#inTargetHarga').value = state.targetHarga || 0;
    $('#bmAktif').checked = state.bumbu.aktif;
    $('#bmMode').value = state.bumbu.mode === 'persen' ? 'persen' : 'nominal';
    $('#bmMode').disabled = !state.bumbu.aktif;
    $('#bmNilai').value = state.bumbu.nilai || 0;
    $('#bmNilai').disabled = !state.bumbu.aktif;
    $('#inPengawas').value = state.pengawas.nama || '';
    $('#inPengawasJabatan').value = state.pengawas.jabatan || '';
    $('#inSiklus').value = state.siklus || '';
    if (loaded) showToast('Data tersimpan dimuat dari peramban ini.');
  }
  init();
})();
