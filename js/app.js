/* ============================================================
 * Dietichen — Aplikasi worksheet pengawas gizi Program MBG
 * Berjalan sepenuhnya di sisi klien (vanilla JS, tanpa server).
 * Model data: SATU tabel terpadu — setiap baris = 1 bahan dengan
 * kolom menu; gizi & food cost dihitung menyeluruh.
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
    { f: 'b3', tk: 'niasin', label: 'Niasin', unit: 'mg', dec: 1 },
    { f: 'vitc', tk: 'vitc', label: 'Vitamin C', unit: 'mg', dec: 1 },
    { f: 'ca', tk: 'kalsium', label: 'Kalsium', unit: 'mg', dec: 0 },
    { f: 'p', tk: 'fosfor', label: 'Fosfor', unit: 'mg', dec: 0 },
    { f: 'fe', tk: 'besi', label: 'Besi', unit: 'mg', dec: 1 },
    { f: 'na', tk: 'natrium', label: 'Natrium', unit: 'mg', dec: 0 },
    { f: 'k', tk: 'kalium', label: 'Kalium', unit: 'mg', dec: 0 },
    { f: 'zn', tk: 'seng', label: 'Seng', unit: 'mg', dec: 1 },
    { f: 'cu', tk: 'tembaga', label: 'Tembaga', unit: 'mcg', dec: 0, x1000: true }
  ];
  const MAIN_COMPARE = ['energi', 'protein', 'lemak', 'kh', 'serat'];

  /* ============ 4. State (v2 — tabel terpadu) ============ */
  const LS_KEY = 'dietichen_v2';
  const LS_KEY_V1 = 'dietichen_v1';
  let state = defaultState();

  function defaultState() {
    return {
      kategori: 'tk_paud', detail: 'anak_4_6', kondisi: null,
      rows: [],                      // [{id, menu, nama, kode, bb, harga}]
      jumlahPM: 0,
      targetHarga: 0,
      bumbu: { aktif: false, mode: 'nominal', nilai: 0 },
      belanja: { aktif: false, buffer: 0 },
      akgCollapsed: false,
      updatedAt: null
    };
  }
  function newRow(menu) {
    return { id: uid('b'), menu: menu || '', nama: '', kode: null, bb: 0, harga: 0 };
  }

  let saveTimer = null;
  function saveState() {
    state.updatedAt = new Date().toISOString();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(state));
        const el = $('#saveStatus');
        if (el) el.textContent = '✓ tersimpan otomatis ' +
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      } catch (e) { /* kuota penuh dsb. */ }
    }, 350);
  }

  /* v1 (menus terpisah) -> v2 (rows terpadu) */
  function migrateV1(s) {
    if (!s || !Array.isArray(s.menus)) return null;
    const rows = [];
    s.menus.forEach(m => {
      (m.bahan || []).forEach(b => {
        rows.push({
          id: uid('b'), menu: m.nama || '', nama: b.nama || '',
          kode: b.kode || null, bb: parseNum(b.bb) || 0, harga: parseNum(b.harga) || 0
        });
      });
    });
    const first = s.menus[0] || {};
    return {
      kategori: s.kategori, detail: s.detail, kondisi: s.kondisi,
      rows: rows,
      jumlahPM: first.belanja ? (parseNum(first.belanja.porsi) || 0) : 0,
      targetHarga: parseNum(first.targetHarga) || 0,
      bumbu: Object.assign({ aktif: false, mode: 'nominal', nilai: 0 }, first.bumbu),
      belanja: {
        aktif: !!(first.belanja && first.belanja.aktif),
        buffer: first.belanja ? (parseNum(first.belanja.buffer) || 0) : 0
      }
    };
  }

  function normalizeState(s) {
    if (!s) return defaultState();
    if (!Array.isArray(s.rows) && Array.isArray(s.menus)) s = migrateV1(s) || defaultState();
    const out = Object.assign(defaultState(), s);
    out.rows = (out.rows || []).map(b => ({
      id: b.id || uid('b'), menu: b.menu || '', nama: b.nama || '',
      kode: b.kode || null, bb: parseNum(b.bb) || 0, harga: parseNum(b.harga) || 0
    }));
    out.bumbu = Object.assign({ aktif: false, mode: 'nominal', nilai: 0 }, out.bumbu);
    out.belanja = Object.assign({ aktif: false, buffer: 0 }, out.belanja);
    out.jumlahPM = parseNum(out.jumlahPM) || 0;
    out.targetHarga = parseNum(out.targetHarga) || 0;
    out.akgCollapsed = !!out.akgCollapsed;
    return sanitizeState(out);
  }

  function sanitizeState(s) {
    if (!KATEGORI_PM[s.kategori]) { s.kategori = 'tk_paud'; s.detail = 'anak_4_6'; s.kondisi = null; }
    if (!AKG_GROUPS[s.detail]) s.detail = KATEGORI_PM[s.kategori].pilih[0];
    const c = KATEGORI_PM[s.kategori];
    if (c.kondisi) {
      if (!AKG_TAMBAHAN[c.kondisi] || !AKG_TAMBAHAN[c.kondisi][s.kondisi])
        s.kondisi = Object.keys(AKG_TAMBAHAN[c.kondisi])[0];
    } else s.kondisi = null;
    return s;
  }

  function loadState() {
    try {
      let raw = localStorage.getItem(LS_KEY);
      let fromV1 = false;
      if (!raw) { raw = localStorage.getItem(LS_KEY_V1); fromV1 = !!raw; }
      if (!raw) return false;
      let obj = JSON.parse(raw);
      // dukung format berkas ekspor {app, state} maupun state langsung
      if (obj && obj.app === 'dietichen' && obj.state) obj = obj.state;
      state = normalizeState(obj);
      return fromV1 ? 'v1' : 'v2';
    } catch (e) { return false; }
  }

  /* ============ 5. Target AKG ============ */
  function targetGroup() { return AKG_GROUPS[state.detail] || AKG_GROUPS.anak_4_6; }
  function getTarget() {
    const g = targetGroup();
    const t = {};
    AKG_FIELDS.forEach((f, i) => t[f] = g.v[i]);
    if (state.kondisi) {
      const tam = (AKG_TAMBAHAN[state.kategori] || {})[state.kondisi];
      if (tam) for (const k in tam.d) t[k] = (t[k] || 0) + tam.d[k];
    }
    return t;
  }
  function getTargetParts() {
    const g = targetGroup();
    const base = {}; AKG_FIELDS.forEach((f, i) => base[f] = g.v[i]);
    const tam = state.kondisi ? (AKG_TAMBAHAN[state.kategori] || {})[state.kondisi] : null;
    return { base, tam };
  }
  function pmLabel() {
    const kat = KATEGORI_PM[state.kategori];
    let s = kat.label + ' — ' + targetGroup().label;
    if (state.kondisi && tamLabel()) s += ' (' + tamLabel() + ')';
    return s;
  }
  function tamLabel() {
    if (!state.kondisi) return '';
    const tam = (AKG_TAMBAHAN[state.kategori] || {})[state.kondisi];
    return tam ? tam.label : '';
  }

  /* Rata-rata AKG seluruh kelompok pada kategori terpilih */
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
      const c = KATEGORI_PM[state.kategori];
      state.detail = c.pilih[0];
      state.kondisi = c.kondisi ? Object.keys(AKG_TAMBAHAN[c.kondisi])[0] : null;
      renderPM(); recalcAll(); saveState();
    }));
  }

  function renderDetailBar() {
    const bar = $('#detailBar');
    const c = KATEGORI_PM[state.kategori];
    let html = '<span class="lbl">Rincian:</span>';
    const pilih = c.pilih.map(g => '<button type="button" class="chip' + (state.detail === g ? ' active' : '') +
      '" data-grp="' + g + '">' + esc(AKG_GROUPS[g].label) + '</button>').join('');
    html += '<span class="chips">' + pilih + '</span>';
    if (c.kondisi) {
      const klabel = c.kondisi === 'hamil' ? 'Kehamilan:' : 'Menyusui:';
      const items = Object.keys(AKG_TAMBAHAN[c.kondisi]).map(k => {
        const isActive = state.kondisi === k;
        return '<button type="button" class="chip' + (isActive ? ' active' : '') + '" data-kond="' + k + '">' +
          esc(AKG_TAMBAHAN[c.kondisi][k].label) + '</button>';
      }).join('');
      html += '<span class="lbl">' + klabel + '</span><span class="chips">' + items + '</span>';
    }
    html += '<span class="detail-note">Target = AKG dasar' + (c.kondisi ? ' + tambahan ' + (c.kondisi === 'hamil' ? 'kehamilan' : 'menyusui') : '') + ' (Permenkes 28/2019).</span>';
    bar.innerHTML = html;
    $$('[data-grp]', bar).forEach(el => el.addEventListener('click', () => {
      state.detail = el.dataset.grp; renderPM(); recalcAll(); saveState();
    }));
    $$('[data-kond]', bar).forEach(el => el.addEventListener('click', () => {
      state.kondisi = el.dataset.kond; renderPM(); recalcAll(); saveState();
    }));
  }

  function renderAkgPanel() {
    const el = $('#akgPanel');
    const { base, tam } = getTargetParts();
    const g = targetGroup();
    const avg = categoryAverage();
    // rata-rata kecukupan kategori (chips)
    const avgItems = [['energi', 'Energi', 'kkal'], ['protein', 'Protein', 'g'], ['lemak', 'Lemak', 'g'],
      ['kh', 'Karbohidrat', 'g'], ['serat', 'Serat', 'g']].map(a =>
        '<span class="avg-item">' + a[1] + ' <b>' + fmtNum(avg[a[0]], 0) + '</b> ' + a[2] + '</span>').join('');
    // dua tabel berdampingan
    const fields = AKG_FIELDS.filter(f => f !== 'bb' && f !== 'tb');
    const mid = Math.ceil(fields.length / 2);
    const half = (arr) => {
      let rows = '';
      arr.forEach(f => {
        const L = AKG_LABELS[f];
        const t = base[f] + (tam && tam.d[f] ? tam.d[f] : 0);
        const tamStr = tam && tam.d[f] ? ' +' + tam.d[f] : '';
        rows += '<tr><td>' + L[0] + ' (' + L[1] + ')</td><td><b>' + fmtNum(t, 2) + '</b>' +
          (tamStr ? '<span class="akg-tam">' + tamStr + '</span>' : '') + '</td></tr>';
      });
      return '<table class="akg-table"><tbody>' + rows + '</tbody></table>';
    };
    el.innerHTML =
      '<div class="akg-head"><h3>Target AKG 2019 per hari — ' + esc(g.label) +
      (tam ? ' (' + esc(tam.label) + ')' : '') + '</h3>' +
      '<button type="button" class="akg-min" id="btnAkgMin">' + (state.akgCollapsed ? '▸ Tampilkan' : '▾ Minimize') + '</button></div>' +
      '<div class="akg-meta">Berat badan acuan: <b>' + g.v[0] + ' kg</b> • Tinggi badan acuan: <b>' + g.v[1] + ' cm</b>' +
      (tam ? ' • Angka mengikuti tambahan ' + esc(tam.label) : '') + '</div>' +
      '<div class="akg-body' + (state.akgCollapsed ? ' collapsed' : '') + '" id="akgBody">' +
      '<div class="akg-avg"><span class="avg-lbl">&#10022; Rata-rata Kecukupan Gizi — ' + esc(KATEGORI_PM[state.kategori].label) + ':</span>' + avgItems + '</div>' +
      '<div class="akg-cols">' + half(fields.slice(0, mid)) + half(fields.slice(mid)) + '</div>' +
      '</div>';
    $('#btnAkgMin').addEventListener('click', () => {
      state.akgCollapsed = !state.akgCollapsed;
      renderAkgPanel();
      saveState();
    });
  }

  function renderPM() {
    renderKategori();
    renderDetailBar();
    renderAkgPanel();
  }

  /* ============ 8. Perhitungan ============ */
  function tkpiRow(kode) { return kode ? TKPI_IDX[kode] : null; }

  /* BDD otomatis dari TKPI (tidak diisi pengguna) */
  function bddOf(b) {
    const row = tkpiRow(b.kode);
    if (!row) return null;
    const v = row[TF.bdd];
    return v == null ? 100 : v;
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

  /* Perhitungan menyeluruh (satu komposisi = satu porsi) */
  function allCalc() {
    const rows = state.rows.map(b => ({ b: b, c: bahanCalc(b) }));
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
    // food cost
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
    // belanja
    const bl = state.belanja;
    const porsi = parseNum(state.jumlahPM);
    const blRows = rows.map(rc => {
      const kebG = rc.c.bk * porsi * (1 + parseNum(bl.buffer) / 100);
      const harga = (kebG / 1000) * parseNum(rc.b.harga);
      return { rc: rc, kebG: kebG, kebKg: kebG / 1000, harga: harga };
    });
    const blTotal = blRows.reduce((s, r) => s + r.harga, 0);
    return {
      rows: rows, tot: tot,
      cost: { subtotal, bumbuRp, total, target, pct, selisih },
      belanja: { rows: blRows, total: blTotal, aktif: !!bl.aktif, porsi: porsi }
    };
  }

  /* kelompokkan baris berurutan dengan nama menu sama */
  function menuGroups() {
    const groups = [];
    state.rows.forEach((b, i) => {
      const name = (b.menu || '').trim();
      const last = groups[groups.length - 1];
      if (name && last && last.name === name) last.items.push({ b, i });
      else groups.push({ name: name, items: [{ b, i }] });
    });
    return groups;
  }

  /* ============ 9. Render generator ============ */
  function renderRows() {
    const tb = $('#tbBahan');
    $('#menuEmpty').classList.toggle('hidden', state.rows.length > 0);
    // datalist nama menu
    const names = [];
    state.rows.forEach(b => {
      const n = (b.menu || '').trim();
      if (n && names.indexOf(n) < 0) names.push(n);
    });
    let dl = $('#dlMenu');
    if (!dl) {
      dl = document.createElement('datalist');
      dl.id = 'dlMenu';
      document.body.appendChild(dl);
    }
    dl.innerHTML = names.map(n => '<option value="' + esc(n) + '"></option>').join('');

    const groups = menuGroups();
    let html = '';
    let no = 0;
    groups.forEach(gr => {
      const rowspan = (gr.name && gr.items.length > 1) ? ' rowspan="' + gr.items.length + '"' : '';
      gr.items.forEach((it, k) => {
        no++;
        html += rowHtml(it.b, no, rowspan && k === 0 ? rowspan : '', rowspan && k > 0);
      });
    });
    tb.innerHTML = html;

    // tabel food cost + belanja
    $('#tbCost').innerHTML = state.rows.map(b => costRowHtml(b)).join('');
    renderBelanja();
    recalcAll();
  }

  function rowHtml(b, no, menuSpan, skipMenu) {
    return '<tr data-row="' + b.id + '" class="bahan-row' + (no % 2 === 0 ? ' alt' : '') + '">' +
      '<td class="cell-num">' + no + '</td>' +
      (skipMenu ? '' :
        '<td class="cell-menu"' + menuSpan + '>' +
        '<input class="in-menu" list="dlMenu" autocomplete="off" placeholder="Nama menu… contoh: Nasi" value="' + esc(b.menu || '') + '" data-act="row-menu" data-row="' + b.id + '">' +
        '</td>') +
      '<td class="cell-nama"><input class="in-bahan" autocomplete="off" placeholder="Ketik nama bahan… contoh: Beras" value="' + esc(b.nama) + '" data-act="bahan-nama" data-row="' + b.id + '">' +
      '<div class="bahan-meta" data-meta></div></td>' +
      '<td class="cell-num"><input type="number" min="0" step="any" class="in-num" value="' + (b.bb || 0) + '" data-act="bahan-bb" data-row="' + b.id + '"></td>' +
      '<td class="cell-num" data-calc="bdd">—</td>' +
      '<td class="cell-num" data-calc="bk">—</td>' +
      '<td class="cell-num" data-calc="energi">—</td>' +
      '<td class="cell-num" data-calc="protein">—</td>' +
      '<td class="cell-num" data-calc="lemak">—</td>' +
      '<td class="cell-num" data-calc="kh">—</td>' +
      '<td class="cell-num"><button type="button" class="btn-toggle-detail" data-act="toggle-detail" data-row="' + b.id + '" title="Rincian zat gizi lengkap">&#9662;</button></td>' +
      '<td><button type="button" class="btn-x" data-act="hapus-bahan" data-row="' + b.id + '" title="Hapus baris">&#10005;</button></td>' +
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
    el.innerHTML =
      '<h4>&#128722; Analisis Kebutuhan Belanja <label style="font-weight:600;font-size:.85rem;display:flex;align-items:center;gap:6px">' +
      '<input type="checkbox" id="blAktif"' + (state.belanja.aktif ? ' checked' : '') + '> aktifkan (opsional)</label></h4>' +
      '<div class="belanja-inputs">' +
      '<span style="font-size:.8rem;color:var(--ink-soft)">Jumlah porsi mengikuti <b>Jumlah Penerima Manfaat</b> pada panel kanan.</span>' +
      '<label>Buffer Stock (%): <input type="number" min="0" step="any" class="in-num" style="width:90px" id="blBuffer" value="' + (state.belanja.buffer || 0) + '"></label>' +
      '</div>' +
      '<div class="tbl-wrap alt"><table class="tbl-belanja"><thead><tr>' +
      '<th>Bahan</th><th>Menu</th><th>Kebutuhan (g)</th><th>Kebutuhan (kg)</th><th>Total Harga (Rp)</th>' +
      '</tr></thead><tbody id="tbBelanja"></tbody>' +
      '<tfoot><tr><td>Total Belanja</td><td></td><td></td><td></td><td class="cell-num" data-calc="bl-total">Rp 0</td></tr></tfoot></table></div>' +
      '<p class="fc-note">Kebutuhan = Berat Kotor × jumlah porsi × (1 + Buffer Stock %). Harga mengikuti kolom "Harga/kg" pada panel Food Cost.</p>';
    $('#tbBelanja').innerHTML = state.rows.map(b =>
      '<tr data-bl="' + b.id + '"><td data-bl-nama>—</td><td data-bl-menu>—</td>' +
      '<td class="cell-num" data-bl-g>—</td><td class="cell-num" data-bl-kg>—</td><td class="cell-num" data-bl-harga>—</td></tr>').join('');
    $('#blAktif').addEventListener('change', function () {
      state.belanja.aktif = this.checked; recalcAll(); saveState();
    });
    $('#blBuffer').addEventListener('input', function () {
      state.belanja.buffer = numOrNull(this.value) || 0; recalcAll(); saveState();
    });
  }

  /* pembaruan terarah seluruh angka terhitung */
  function recalcAll() {
    const calc = allCalc();
    state.rows.forEach(b => {
      const tr = $('[data-row="' + b.id + '"]');
      if (tr) updateBahanCells(tr, b, calc);
      const tc = $('[data-cost="' + b.id + '"]');
      if (tc) {
        const rc = calc.rows.find(r => r.b === b);
        $('[data-cnama]', tc).textContent = b.nama || '(bahan)';
        $('[data-cbk]', tc).textContent = fmtNum(rc.c.bk, 1);
        $('[data-cbiaya]', tc).textContent = fmtRp((rc.c.bk / 1000) * parseNum(b.harga));
      }
      const tb = $('[data-bl="' + b.id + '"]');
      if (tb) {
        const r = calc.belanja.rows.find(x => x.rc.b === b);
        $('[data-bl-nama]', tb).textContent = b.nama || '(bahan)';
        $('[data-bl-menu]', tb).textContent = (b.menu || '').trim() || '—';
        if (calc.belanja.aktif && calc.belanja.porsi > 0) {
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
    // total tabel utama
    $('[data-calc="tot-bb"]').textContent = fmtNum(state.rows.reduce((s, b) => s + parseNum(b.bb), 0), 1);
    $('[data-calc="tot-bk"]').textContent = fmtNum(calc.rows.reduce((s, r) => s + r.c.bk, 0), 1);
    $('[data-calc="tot-energi"]').textContent = fmtNum(calc.tot.energi, 1);
    $('[data-calc="tot-protein"]').textContent = fmtNum(calc.tot.protein, 2);
    $('[data-calc="tot-lemak"]').textContent = fmtNum(calc.tot.lemak, 2);
    $('[data-calc="tot-kh"]').textContent = fmtNum(calc.tot.kh, 2);
    // food cost
    $('[data-calc="fc-subtotal"]').textContent = fmtRp(calc.cost.subtotal);
    $('[data-calc="bumbu-rp"]').textContent = 'Bumbu: ' + fmtRp(calc.cost.bumbuRp) +
      (state.bumbu.aktif && state.bumbu.mode === 'persen' ? ' (' + fmtNum(parseNum(state.bumbu.nilai), 1) + '% × subtotal bahan)' : '');
    $('[data-calc="fc-total"]').textContent = fmtRp(calc.cost.total);
    const pctEl = $('[data-calc="fc-pct"]');
    if (calc.cost.pct == null) { pctEl.textContent = '—'; pctEl.className = 'pct-badge pct-ok'; }
    else {
      pctEl.textContent = fmtNum(calc.cost.pct, 1) + '%';
      pctEl.className = 'pct-badge ' + (calc.cost.pct <= 100 ? 'pct-ok' : calc.cost.pct <= 110 ? 'pct-warn' : 'pct-over');
    }
    $('[data-calc="fc-selisih"]').textContent = calc.cost.target > 0 ? fmtRp(calc.cost.selisih) : '—';
    $('[data-calc="fc-selisih-lbl"]').textContent = calc.cost.target > 0
      ? (calc.cost.selisih >= 0 ? 'Sisa anggaran / porsi' : 'Melebihi target / porsi') : 'Selisih terhadap Target';
    $('[data-calc="bl-total"]').textContent = (calc.belanja.aktif && calc.belanja.porsi > 0) ? fmtRp(calc.belanja.total) : '—';
    const belanjaEl = $('#belanjaWrap');
    if (belanjaEl) belanjaEl.style.opacity = (calc.belanja.aktif && calc.belanja.porsi > 0) ? '1' : '.6';

    renderCompare(calc);
    renderEtiket(calc);
  }

  function updateBahanCells(tr, b, calc) {
    const rc = calc.rows.find(r => r.b === b);
    const meta = $('[data-meta]', tr);
    const bddEl = $('[data-calc="bdd"]', tr);
    if (rc.c.matched) {
      const trow = tkpiRow(b.kode);
      bddEl.innerHTML = '<span class="bdd-auto" title="BDD otomatis dari data TKPI 2019">' +
        (trow[TF.bdd] == null ? '100*' : fmtNum(trow[TF.bdd], 0)) + '</span>';
      $('[data-calc="bk"]', tr).textContent = fmtNum(rc.c.bk, 1);
      $('[data-calc="energi"]', tr).textContent = fmtNum(rc.c.gizi.energi, 1);
      $('[data-calc="protein"]', tr).textContent = fmtNum(rc.c.gizi.protein, 2);
      $('[data-calc="lemak"]', tr).textContent = fmtNum(rc.c.gizi.lemak, 2);
      $('[data-calc="kh"]', tr).textContent = fmtNum(rc.c.gizi.kh, 2);
      let metaHtml = '<span class="kode-badge">' + trow[0] + '</span>';
      if (trow[TF.bdd] == null) metaHtml += '<div class="bdd-note">BDD tidak tercantum pada TKPI — dianggap 100%.</div>';
      meta.innerHTML = metaHtml;
    } else {
      bddEl.textContent = '—';
      $('[data-calc="bk"]', tr).textContent = parseNum(b.bb) ? fmtNum(rc.c.bk, 1) : '—';
      ['energi', 'protein', 'lemak', 'kh'].forEach(k => $('[data-calc="' + k + '"]', tr).textContent = '—');
      meta.innerHTML = b.nama ? '<div class="bahan-warn">&#9888; Bahan tidak ditemukan pada data TKPI 2019 — gizi tidak dihitung.</div>' : '';
    }
    // rincian detail (jika terbuka)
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
    grid.innerHTML =
      '<div class="dg-src">Kode TKPI: <b>' + trow[0] + '</b> • Sumber: <b>' + esc(trow[2]) + '</b> • per ' + fmtNum(parseNum(b.bb), 1) + ' g berat bersih • BDD TKPI: <b>' + (trow[TF.bdd] == null ? '100* (tidak tercantum)' : fmtNum(trow[TF.bdd], 0) + '%') + '</b></div>' +
      item('Energi', g.energi, 'kkal') + item('Protein', g.protein, 'g') + item('Lemak', g.lemak, 'g') +
      item('Karbohidrat', g.kh, 'g') + item('Serat', g.serat, 'g') + item('Air', g.air, 'g') + item('Abu', g.abu, 'g') +
      item('Kalsium', g.kalsium, 'mg') + item('Fosfor', g.fosfor, 'mg') + item('Besi', g.besi, 'mg') +
      item('Natrium', g.natrium, 'mg') + item('Kalium', g.kalium, 'mg') + item('Tembaga', g.tembaga, 'mg') +
      item('Seng', g.seng, 'mg') + item('Retinol', g.retinol, 'mcg') + item('B-Karoten', g.bkar, 'mcg') +
      item('Kar. Total', g.kartotal, 'mcg') + item('Thiamin', g.thiamin, 'mg') + item('Riboflavin', g.riboflavin, 'mg') +
      item('Niasin', g.niasin, 'mg') + item('Vit C', g.vitc, 'mg') +
      item('Vit A (RE)', g.re, 'RE');
  }

  function renderCompare(calc) {
    const wrap = $('#akgCompare');
    if (!wrap) return;
    const detailsEl = $('#akgCmpMore');
    const wasOpen = detailsEl ? detailsEl.open : false;
    const t = getTarget();
    const main = NUT_COMPARE.filter(n => MAIN_COMPARE.includes(n.f));
    const mainHtml = main.map(n => {
      const val = calc.tot[n.f];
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
      const val = calc.tot[n.f];
      const tg = t[n.f];
      const pct = tg > 0 ? (val / tg) * 100 : null;
      return '<tr><td>' + n.label + ' (' + n.unit + ')</td><td>' + fmtNum(val, n.dec) + '</td>' +
        '<td>' + fmtNum(tg, 1) + '</td><td><b>' + (pct == null ? '—' : fmtNum(pct, 0) + '%') + '</b></td></tr>';
    }).join('');
    wrap.innerHTML = '<h4>Pemenuhan AKG — ' + esc(pmLabel()) + '</h4>' +
      '<div class="cmp-main">' + mainHtml + '</div>' +
      '<details class="cmp-more" id="akgCmpMore"' + (wasOpen ? ' open' : '') + '><summary>Lihat semua zat gizi (17 zat)</summary>' +
      '<table class="tbl-cmp"><thead><tr><th>Zat Gizi</th><th>Nilai Tercapai</th><th>Target AKG</th><th>% Pemenuhan</th></tr></thead>' +
      '<tbody>' + allRows + '</tbody></table></details>';
  }

  /* ============ 10. Etiket ============ */
  const LOGO_DATAURI = 'data:image/png;base64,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';

  function etiketData(calc) {
    const names = [];
    state.rows.forEach(b => {
      const n = (b.menu || '').trim();
      if (n && names.indexOf(n) < 0) names.push(n);
    });
    return {
      pm: pmLabel(),
      jumlah: parseNum(state.jumlahPM) || 0,
      menus: names.join(', '),
      tot: calc.tot,
      harga: calc.cost.total,
      tanggal: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    };
  }

  function renderEtiket(calc) {
    const list = $('#etiketList');
    const hasData = state.rows.some(b => b.nama || (b.menu || '').trim());
    if (!hasData) {
      list.innerHTML = '<p class="etiket-empty">Etiket akan muncul otomatis setelah Anda mengisi menu dan bahan.</p>';
      return;
    }
    const d = etiketData(calc);
    list.innerHTML =
      '<div class="etiket">' +
      '<div class="etiket-head">' +
      '<img class="etiket-logo" src="' + LOGO_DATAURI + '" alt="Logo Dietichen">' +
      '<div><span class="et-title">Dietichen — Etiket Menu MBG</span>' +
      '<span class="et-sub">PROGRAM MAKAN BERGIZI GRATIS</span></div></div>' +
      '<div class="etiket-body">' +
      '<div class="etiket-row"><span class="e-lbl">Penerima Manfaat</span><span class="e-val">' + esc(d.pm) + '</span></div>' +
      '<div class="etiket-row"><span class="e-lbl">Jumlah Penerima Manfaat</span><span class="e-val">' + (d.jumlah > 0 ? fmtNum(d.jumlah, 0) + ' porsi' : '—') + '</span></div>' +
      '<div class="etiket-row"><span class="e-lbl">Daftar Menu</span><span class="e-val">' + esc(d.menus || '(belum ada nama menu)') + '</span></div>' +
      '<div class="etiket-gizi">' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.energi, 0) + '</div><div class="eg-lbl">Energi (kkal)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.protein, 1) + '</div><div class="eg-lbl">Protein (g)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.lemak, 1) + '</div><div class="eg-lbl">Lemak (g)</div></div>' +
      '<div class="eg-item"><div class="eg-val">' + fmtNum(d.tot.kh, 1) + '</div><div class="eg-lbl">Karbohidrat (g)</div></div>' +
      '</div>' +
      '<div class="etiket-harga"><span>Harga per Porsi</span><b>' + fmtRp(d.harga) + '</b></div>' +
      '</div>' +
      '<div class="etiket-foot"><span>Tanggal Cetak: <b>' + esc(d.tanggal) + '</b></span>' +
      '<span>Dietichen — by <b>Febriani Purwaningsih, S.Gz, Dietisien</b></span></div>' +
      '</div>';
  }

  /* ---- Etiket sebagai gambar (canvas) sesuai ukuran etiket ---- */
  function drawEtiketImage(scale, cb) {
    const calc = allCalc();
    const d = etiketData(calc);
    const W = 760, H = 400;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    const TEAL = '#17797a', TEAL_DEEP = '#0c4647', INK = '#1f2d2d', SOFT = '#54676a',
      ORANGE = '#e8912d', AMBER_LINE = '#f3d9ab', TEAL_LINE = '#bfe0de';
    const F = (w, s) => (w ? w + ' ' : '') + (s || 15) + 'px "Segoe UI", Arial, sans-serif';

    function rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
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
    rr(1, 1, W - 2, H - 2, 16); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = TEAL;
    rr(1.5, 1.5, W - 3, H - 3, 16); ctx.stroke();

    // header
    ctx.fillStyle = grad(0, 0, W, 0, '#fffdf7', '#fff6e3');
    ctx.fillRect(2, 2, W - 4, 64);
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, 66); ctx.lineTo(W - 2, 66); ctx.stroke();

    const img = new Image();
    img.onload = function () {
      ctx.drawImage(img, 20, 9, 46, 46);
      ctx.fillStyle = TEAL_DEEP; ctx.font = F('700', 19); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Dietichen — Etiket Menu MBG', 80, 32);
      ctx.fillStyle = ORANGE; ctx.font = F('700', 9.5);
      ctx.fillText('P R O G R A M   M A K A N   B E R G I Z I   G R A T I S', 80, 50);

      // baris info
      const row = (y, lbl, val, valBold) => {
        ctx.fillStyle = SOFT; ctx.font = F('600', 13.5); ctx.textAlign = 'left';
        ctx.fillText(lbl, 22, y, 165);
        ctx.fillStyle = INK; ctx.font = F(valBold ? '700' : '', 14.5);
        ctx.fillText(val, 205, y, W - 227);
      };
      row(94, 'Penerima Manfaat', d.pm, true);
      row(116, 'Jumlah Penerima Manfaat', d.jumlah > 0 ? fmtNum(d.jumlah, 0) + ' porsi' : '—', true);
      ctx.font = F('600', 13.5); ctx.fillStyle = SOFT;
      ctx.fillText('Daftar Menu', 22, 138, 165);
      ctx.fillStyle = INK; ctx.font = F('700', 14.5);
      const lines = wrap(d.menus || '(belum ada nama menu)', W - 227, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, 205, 138 + i * 19));

      // kotak gizi
      const gy = 168, gh = 66, gap = 10;
      const gw = (W - 44 - 3 * gap) / 4;
      const boxes = [
        [fmtNum(d.tot.energi, 0), 'Energi (kkal)'],
        [fmtNum(d.tot.protein, 1), 'Protein (g)'],
        [fmtNum(d.tot.lemak, 1), 'Lemak (g)'],
        [fmtNum(d.tot.kh, 1), 'Karbohidrat (g)']
      ];
      boxes.forEach((bx, i) => {
        const x = 22 + i * (gw + gap);
        ctx.fillStyle = grad(x, gy, x + gw, gy + gh, '#eef8f5', '#e2f2ec');
        rr(x, gy, gw, gh, 10); ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = TEAL_LINE; rr(x, gy, gw, gh, 10); ctx.stroke();
        ctx.fillStyle = TEAL_DEEP; ctx.font = F('800', 19);
        ctx.textAlign = 'center';
        ctx.fillText(bx[0], x + gw / 2, gy + 30);
        ctx.fillStyle = SOFT; ctx.font = F('600', 9.5);
        ctx.fillText(bx[1], x + gw / 2, gy + 49);
      });

      // pita harga
      const hy = 250, hh = 44;
      ctx.fillStyle = grad(0, hy, W, hy + hh, '#fff6e8', '#fdf0da');
      rr(22, hy, W - 44, hh, 10); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = AMBER_LINE; rr(22, hy, W - 44, hh, 10); ctx.stroke();
      ctx.fillStyle = '#7c4f00'; ctx.font = F('700', 14.5); ctx.textAlign = 'left';
      ctx.fillText('Harga per Porsi', 38, hy + 28);
      ctx.fillStyle = ORANGE; ctx.font = F('800', 20); ctx.textAlign = 'right';
      ctx.fillText(fmtRp(d.harga), W - 38, hy + 29);

      // catatan kecil
      ctx.fillStyle = SOFT; ctx.font = F('', 10.5); ctx.textAlign = 'left';
      ctx.fillText('Angka gizi dihitung dari TKPI 2019 berdasarkan gramasi berat bersih; harga mengacu pada perhitungan food cost.', 22, hy + hh + 22);

      // pita bawah
      const fy = H - 38;
      ctx.fillStyle = grad(0, fy, W, fy + 36, '#eef8f5', '#e4f2ee');
      ctx.fillRect(2, fy + 2, W - 4, 34);
      ctx.strokeStyle = TEAL_LINE; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(2, fy + 2); ctx.lineTo(W - 2, fy + 2); ctx.stroke();
      ctx.fillStyle = SOFT; ctx.font = F('600', 11);
      ctx.fillText('Tanggal Cetak: ' + d.tanggal, 22, fy + 24);
      ctx.textAlign = 'right';
      ctx.fillStyle = TEAL_DEEP; ctx.font = F('700', 11);
      ctx.fillText('Dietichen — by Febriani Purwaningsih, S.Gz, Dietisien', W - 22, fy + 24);

      cb(canvas);
    };
    img.src = LOGO_DATAURI;
  }

  function unduhEtiketPng() {
    const hasData = state.rows.some(b => b.nama || (b.menu || '').trim());
    if (!hasData) { showToast('Isi menu dan bahan terlebih dahulu untuk membuat etiket.'); return; }
    drawEtiketImage(2, function (canvas) {
      canvas.toBlob(function (blob) {
        if (!blob) { showToast('Gagal membuat gambar etiket.'); return; }
        downloadBlob(blob, 'Dietichen_Etiket_' + new Date().toISOString().slice(0, 10) + '.png');
        showToast('Etiket berhasil diunduh sebagai gambar PNG.');
      }, 'image/png');
    });
  }

  /* ============ 11. Autocomplete TKPI ============ */
  function attachAutocomplete(input, onPick) {
    let drop = null, items = [], active = -1;
    function close() {
      if (drop) { drop.remove(); drop = null; items = []; active = -1; }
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
      input.parentElement.appendChild(drop);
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
  function rowOf(rowId) { return state.rows.find(r => r.id === rowId); }

  document.addEventListener('click', function (e) {
    const nav = e.target.closest('[data-view]');
    if (nav && nav.classList.contains('nav-btn')) { switchView(nav.dataset.view); return; }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const rowId = btn.dataset.row;
    if (act === 'hapus-bahan') {
      state.rows = state.rows.filter(r => r.id !== rowId);
      renderRows(); saveState();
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
      return;
    }
    const rowId = el.dataset.row;
    if (act === 'row-menu') {
      const r = rowOf(rowId);
      if (r) {
        r.menu = el.value;
        // perbarui datalist tanpa render ulang tabel (agar fokus tidak hilang)
        const names = [];
        state.rows.forEach(b => { const n = (b.menu || '').trim(); if (n && names.indexOf(n) < 0) names.push(n); });
        const dl = $('#dlMenu');
        if (dl) dl.innerHTML = names.map(n => '<option value="' + esc(n) + '"></option>').join('');
        renderEtiket(allCalc());
      }
    } else if (act === 'bahan-bb') {
      const r = rowOf(rowId); if (r) { r.bb = numOrNull(el.value) || 0; recalcAll(); saveState(); }
    } else if (act === 'bahan-harga') {
      const r = rowOf(rowId); if (r) { r.harga = numOrNull(el.value) || 0; recalcAll(); saveState(); }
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
    if (!state.rows.length) { state.rows.push(newRow('')); renderRows(); }
    switchView('workspace');
    saveState();
  });
  $('#btnTambahMenu').addEventListener('click', () => {
    state.rows.push(newRow(''));
    renderRows(); saveState();
    const inputs = $$('.in-menu');
    if (inputs.length) inputs[inputs.length - 1].focus();
    const cards = $('#tblBahan');
    if (cards) cards.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#btnTambahBahan').addEventListener('click', () => {
    let lastMenu = '';
    for (let i = state.rows.length - 1; i >= 0; i--) {
      const n = (state.rows[i].menu || '').trim();
      if (n) { lastMenu = n; break; }
    }
    state.rows.push(newRow(lastMenu));
    renderRows(); saveState();
    const inputs = $$('.in-bahan');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });
  $('#btnUnduhEtiket').addEventListener('click', unduhEtiketPng);
  $('#btnCetakEtiket').addEventListener('click', () => window.print());
  $('#btnReset').addEventListener('click', () => {
    if (!confirm('Hapus SEMUA data (penerima manfaat, menu, bahan, dan harga) dari peramban ini? Tindakan ini tidak dapat dibatalkan.')) return;
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem(LS_KEY_V1);
    state = defaultState();
    state.rows.push(newRow(''));
    renderAll(); showToast('Semua data telah dihapus.');
  });

  /* ---------- Ekspor / Impor JSON ---------- */
  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  $('#btnEksporJson').addEventListener('click', () => {
    const data = { app: 'dietichen', version: 2, savedAt: new Date().toISOString(), state: state };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      'dietichen-data-' + new Date().toISOString().slice(0, 10) + '.json');
    showToast('Berkas JSON berhasil diekspor.');
  });
  $('#fileImpor').addEventListener('change', function () {
    const f = this.files && this.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || data.app !== 'dietichen' || !data.state) throw new Error('format');
        state = normalizeState(data.state);
        renderAll(); saveState();
        showToast('Data berhasil diimpor.');
      } catch (err) {
        showToast('Gagal mengimpor: gunakan berkas JSON Dietichen yang valid.');
      }
      $('#fileImpor').value = '';
    };
    reader.readAsText(f);
  });

  /* ============ 14. Ekspor Excel ============ */
  function exportExcel() {
    if (!state.rows.some(b => b.nama)) { showToast('Belum ada bahan — isi menu terlebih dahulu.'); return; }
    const X = window.DietichenXLSX, S = X.S, C = X.C;
    const calc = allCalc();
    const t = getTarget();
    const avg = categoryAverage();
    const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const groups = menuGroups();
    const num0 = (v) => v == null ? null : +v.toFixed(2);

    /* --- Sheet 1: Ringkasan --- */
    const r1 = [];
    r1.push([C('Dietichen — Rekap Menu & Kontrol Gizi Program MBG', S.TITLE)]);
    r1.push([C('Worksheet digital pengawas gizi — Dietichen by Febriani Purwaningsih, S.Gz, Dietisien', S.NOTE)]);
    r1.push([C('Penerima Manfaat: ' + pmLabel() + (parseNum(state.jumlahPM) > 0 ? ' • Jumlah: ' + fmtNum(parseNum(state.jumlahPM), 0) + ' porsi' : ''), S.NOTE)]);
    r1.push([C('Target AKG 2019/hari: Energi ' + fmtNum(t.energi, 0) + ' kkal • Protein ' + fmtNum(t.protein, 0) + ' g • Lemak ' + fmtNum(t.lemak, 0) + ' g • KH ' + fmtNum(t.kh, 0) + ' g (Permenkes No. 28/2019)', S.NOTE)]);
    r1.push([C('Dicetak: ' + tgl, S.NOTE)]);
    r1.push([]);
    r1.push({ h: 30, c: ['No', 'Menu', 'Jml Bahan', 'Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'KH (g)', 'Serat (g)',
      '% Energi AKG', '% Protein AKG', 'Biaya Bahan (Rp)'].map(h => C(h, S.HEADER)) });
    let gi = 0;
    const gCosts = [];
    groups.forEach(gr => {
      gi++;
      const gEn = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.gizi ? c.gizi.energi : 0); }, 0);
      const gPr = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.gizi ? c.gizi.protein : 0); }, 0);
      const gLm = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.gizi ? c.gizi.lemak : 0); }, 0);
      const gKh = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.gizi ? c.gizi.kh : 0); }, 0);
      const gSr = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.gizi ? c.gizi.serat : 0); }, 0);
      const gCost = gr.items.reduce((s, it) => { const c = bahanCalc(it.b); return s + (c.bk / 1000) * parseNum(it.b.harga); }, 0);
      gCosts.push(gCost);
      r1.push([
        C(gi, S.NUM0), C(gr.name || '(tanpa nama menu)'), C(gr.items.length, S.NUM0),
        C(+gEn.toFixed(2), S.NUM2), C(+gPr.toFixed(2), S.NUM2), C(+gLm.toFixed(2), S.NUM2),
        C(+gKh.toFixed(2), S.NUM2), C(+gSr.toFixed(2), S.NUM2),
        C(t.energi > 0 ? +(gEn / t.energi * 100).toFixed(1) : null, S.PCT),
        C(t.protein > 0 ? +(gPr / t.protein * 100).toFixed(1) : null, S.PCT),
        C(Math.round(gCost), S.RP)
      ]);
    });
    r1.push([C('', S.TOTAL_TEXT), C('JUMLAH SELURUH MENU', S.TOTAL_TEXT),
      C(state.rows.length, S.TOTAL_TEXT),
      C(+calc.tot.energi.toFixed(2), S.TOTAL_NUM2), C(+calc.tot.protein.toFixed(2), S.TOTAL_NUM2),
      C(+calc.tot.lemak.toFixed(2), S.TOTAL_NUM2), C(+calc.tot.kh.toFixed(2), S.TOTAL_NUM2),
      C(+calc.tot.serat.toFixed(2), S.TOTAL_NUM2), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT),
      C(Math.round(calc.cost.subtotal), S.TOTAL_RP)]);
    r1.push([]);
    r1.push([C('FOOD COST', S.SECTION)]);
    r1.push([C('Target Harga per Porsi (Rp)', S.BOLD), C(Math.round(calc.cost.target), S.RP)]);
    r1.push([C('Subtotal Bahan (Rp)', S.BOLD), C(Math.round(calc.cost.subtotal), S.RP)]);
    if (state.bumbu.aktif) {
      const lbl = state.bumbu.mode === 'persen' ? 'Bumbu (' + fmtNum(parseNum(state.bumbu.nilai), 1) + '% × food cost bahan)' : 'Bumbu (nominal)';
      r1.push([C(lbl, S.BOLD), C(Math.round(calc.cost.bumbuRp), S.RP)]);
    }
    r1.push([C('TOTAL FOOD COST / PORSI (Rp)', S.BOLD), C(Math.round(calc.cost.total), S.RP)]);
    r1.push([C('% Food Cost terhadap Target', S.BOLD), C(calc.cost.pct == null ? null : +calc.cost.pct.toFixed(1), S.PCT)]);
    r1.push([C(calc.cost.target > 0 ? (calc.cost.selisih >= 0 ? 'Sisa Anggaran / Porsi (Rp)' : 'Melebihi Target / Porsi (Rp)') : 'Selisih terhadap Target (Rp)', S.BOLD),
      C(calc.cost.target > 0 ? Math.round(Math.abs(calc.cost.selisih)) : null, S.RP)]);

    /* --- Sheet 2: Rincian Bahan --- */
    const r2 = [];
    r2.push({ h: 32, c: ['Menu', 'Kode TKPI', 'Nama Bahan', 'Sumber', 'Berat Bersih (g)', 'BDD (%)', 'Berat Kotor (g)',
      'Air (g)', 'Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'KH (g)', 'Serat (g)', 'Abu (g)',
      'Kalsium (mg)', 'Fosfor (mg)', 'Besi (mg)', 'Natrium (mg)', 'Kalium (mg)', 'Tembaga (mg)',
      'Seng (mg)', 'Retinol (mcg)', 'B-Karoten (mcg)', 'Kar. Total (mcg)', 'Thiamin (mg)',
      'Riboflavin (mg)', 'Niasin (mg)', 'Vit C (mg)', 'Harga/kg (Rp)', 'Biaya (Rp)'].map(h => C(h, S.HEADER)) });
    calc.rows.forEach(rc => {
      const b = rc.b;
      const g = rc.c.gizi;
      const trow = tkpiRow(b.kode);
      const num = (v) => v == null ? null : C(+v.toFixed(2), S.NUM2);
      r2.push([
        C((b.menu || '').trim() || '(tanpa nama menu)'), C(trow ? trow[0] : '—'), C(b.nama || '—'), C(trow ? trow[2] : '—'),
        C(+parseNum(b.bb).toFixed(2), S.NUM2), C(rc.c.bdd == null ? null : +rc.c.bdd.toFixed(1), S.NUM2),
        C(+rc.c.bk.toFixed(2), S.NUM2),
        g ? num(g.air) : null, g ? num(g.energi) : null, g ? num(g.protein) : null, g ? num(g.lemak) : null,
        g ? num(g.kh) : null, g ? num(g.serat) : null, g ? num(g.abu) : null, g ? num(g.kalsium) : null,
        g ? num(g.fosfor) : null, g ? num(g.besi) : null, g ? num(g.natrium) : null, g ? num(g.kalium) : null,
        g ? num(g.tembaga) : null, g ? num(g.seng) : null, g ? num(g.retinol) : null, g ? num(g.bkar) : null,
        g ? num(g.kartotal) : null, g ? num(g.thiamin) : null, g ? num(g.riboflavin) : null,
        g ? num(g.niasin) : null, g ? num(g.vitc) : null,
        C(Math.round(parseNum(b.harga)), S.RP), C(Math.round((rc.c.bk / 1000) * parseNum(b.harga)), S.RP)
      ]);
    });
    const totRow = [C('JUMLAH PER PORSI', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
      C(+state.rows.reduce((s, b) => s + parseNum(b.bb), 0).toFixed(2), S.NUM2_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C(+calc.rows.reduce((s, r) => s + r.c.bk, 0).toFixed(2), S.NUM2_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C(+calc.tot.energi.toFixed(2), S.NUM2_SUBTOTAL), C(+calc.tot.protein.toFixed(2), S.NUM2_SUBTOTAL),
      C(+calc.tot.lemak.toFixed(2), S.NUM2_SUBTOTAL), C(+calc.tot.kh.toFixed(2), S.NUM2_SUBTOTAL), C(+calc.tot.serat.toFixed(2), S.NUM2_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL), C('', S.TEXT_SUBTOTAL),
      C('', S.TEXT_SUBTOTAL), C(Math.round(calc.cost.subtotal), S.TOTAL_RP)];
    totRow[28] = C('', S.TEXT_SUBTOTAL);
    r2.push(totRow);

    /* --- Sheet 3: Food Cost --- */
    const r3 = [];
    r3.push([C('Food Cost — Dietichen', S.TITLE)]);
    r3.push([C('Penerima Manfaat: ' + pmLabel(), S.NOTE)]);
    r3.push([]);
    r3.push({ h: 28, c: ['Menu', 'Bahan', 'Berat Kotor (g)', 'Harga per kg (Rp)', 'Biaya (Rp)'].map(h => C(h, S.HEADER)) });
    state.rows.forEach(b => {
      const rc = calc.rows.find(r => r.b === b);
      r3.push([C((b.menu || '').trim() || '—'), C(b.nama || '(bahan)'), C(+rc.c.bk.toFixed(2), S.NUM2),
        C(Math.round(parseNum(b.harga)), S.RP), C(Math.round((rc.c.bk / 1000) * parseNum(b.harga)), S.RP)]);
    });
    r3.push([C('Subtotal Bahan', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C(Math.round(calc.cost.subtotal), S.TOTAL_RP)]);
    if (state.bumbu.aktif) {
      const lbl = state.bumbu.mode === 'persen' ? 'Bumbu (' + fmtNum(parseNum(state.bumbu.nilai), 1) + '% × food cost bahan)' : 'Bumbu (nominal)';
      r3.push([C(lbl, S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C(Math.round(calc.cost.bumbuRp), S.TOTAL_RP)]);
    }
    r3.push([C('TOTAL FOOD COST / PORSI', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C(Math.round(calc.cost.total), S.TOTAL_RP)]);
    r3.push([C('Target Harga per Porsi', S.BOLD), C('', S.BOLD), C('', S.BOLD), C('', S.BOLD), C(Math.round(calc.cost.target), S.RP)]);
    r3.push([C('% Food Cost terhadap Target', S.BOLD), C(calc.cost.pct == null ? null : +calc.cost.pct.toFixed(1), S.PCT)]);
    r3.push([C(calc.cost.selisih >= 0 ? 'Sisa Anggaran / Porsi' : 'Melebihi Target / Porsi', S.BOLD),
      C(Math.round(Math.abs(calc.cost.selisih)), S.RP)]);
    r3.push([]);
    r3.push([C('Biaya bahan = (Berat Kotor ÷ 1000) × harga per kg. % Food Cost = Total Food Cost ÷ Target Harga × 100%.', S.NOTE)]);

    /* --- Sheet 4: Analisis Belanja --- */
    const r4 = [];
    if (state.belanja.aktif && parseNum(state.jumlahPM) > 0) {
      r4.push([C('Analisis Kebutuhan Belanja — Dietichen', S.TITLE)]);
      r4.push([C('Penerima Manfaat: ' + pmLabel() + ' • Jumlah: ' + fmtNum(parseNum(state.jumlahPM), 0) + ' porsi • Buffer Stock: ' + fmtNum(parseNum(state.belanja.buffer), 1) + '%', S.NOTE)]);
      r4.push([]);
      r4.push({ h: 28, c: ['Menu', 'Bahan', 'Kebutuhan (g)', 'Kebutuhan (kg)', 'Harga/kg (Rp)', 'Total Harga (Rp)'].map(h => C(h, S.HEADER)) });
      state.rows.forEach(b => {
        const r = calc.belanja.rows.find(y => y.rc.b === b);
        r4.push([C((b.menu || '').trim() || '—'), C(b.nama || '(bahan)'), C(Math.round(r.kebG), S.NUM0),
          C(+r.kebKg.toFixed(2), S.NUM2), C(Math.round(parseNum(b.harga)), S.RP), C(Math.round(r.harga), S.RP)]);
      });
      r4.push([C('TOTAL BELANJA', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C('', S.TOTAL_TEXT), C(Math.round(calc.belanja.total), S.TOTAL_RP)]);
      r4.push([]);
      r4.push([C('Kebutuhan = Berat Kotor × jumlah porsi × (1 + Buffer Stock %).', S.NOTE)]);
    }

    /* --- Sheet 5: Etiket --- */
    const d = etiketData(calc);
    const r5 = [];
    r5.push([C('Etiket Makanan — Dietichen', S.TITLE)]);
    r5.push([]);
    r5.push({ h: 26, c: ['Keterangan', 'Nilai'].map(h => C(h, S.HEADER)) });
    r5.push([C('Penerima Manfaat'), C(d.pm)]);
    r5.push([C('Jumlah Penerima Manfaat'), C(d.jumlah > 0 ? fmtNum(d.jumlah, 0) + ' porsi' : '—')]);
    r5.push([C('Daftar Menu'), C(d.menus || '(belum ada nama menu)')]);
    r5.push([C('Energi (kkal)'), C(num0(d.tot.energi), S.NUM2)]);
    r5.push([C('Protein (g)'), C(num0(d.tot.protein), S.NUM2)]);
    r5.push([C('Lemak (g)'), C(num0(d.tot.lemak), S.NUM2)]);
    r5.push([C('Karbohidrat (g)'), C(num0(d.tot.kh), S.NUM2)]);
    r5.push([C('Harga per Porsi'), C(Math.round(d.harga), S.RP)]);
    r5.push([C('Tanggal Cetak'), C(d.tanggal)]);

    /* --- Sheet 6: Target AKG --- */
    const { base, tam } = getTargetParts();
    const r6 = [];
    r6.push([C('Target AKG 2019 — ' + pmLabel(), S.TITLE)]);
    r6.push([C('Sumber: Permenkes RI No. 28 Tahun 2019 (per orang per hari)', S.NOTE)]);
    r6.push([]);
    r6.push({ h: 26, c: ['Zat Gizi', 'Satuan', 'AKG Dasar', 'Tambahan', 'Total', 'Rata-rata Kategori'].map(h => C(h, S.HEADER)) });
    AKG_FIELDS.forEach(f => {
      if (f === 'bb' || f === 'tb') return;
      const L = AKG_LABELS[f];
      const add = tam && tam.d[f] ? tam.d[f] : 0;
      r6.push([C(L[0]), C(L[1], S.TEXT), C(base[f], S.NUM2), C(add || null, S.NUM2),
        C(base[f] + add, S.NUM2), C(+avg[f].toFixed(2), S.NUM2)]);
    });
    r6.push([C('Berat Badan Acuan', S.TEXT), C('kg', S.TEXT), C(base.bb, S.NUM2), C(null), C(base.bb, S.NUM2), C(null)]);
    r6.push([C('Tinggi Badan Acuan', S.TEXT), C('cm', S.TEXT), C(base.tb, S.NUM2), C(null), C(base.tb, S.NUM2), C(null)]);

    const sheets = [
      { name: 'Ringkasan', rows: r1, widths: [5, 26, 9, 12, 11, 10, 10, 9, 12, 12, 14], landscape: true, printRows: '7:7' },
      { name: 'Rincian Bahan', rows: r2, freezeRow: 1, widths: [24, 10, 28, 12, 12, 8, 12, 8, 10, 10, 9, 8, 8, 8, 10, 10, 9, 11, 10, 10, 8, 10, 11, 12, 10, 11, 9, 8, 12, 12], landscape: true, printRows: '1:1' },
      { name: 'Food Cost', rows: r3, widths: [24, 28, 14, 15, 14], landscape: true, printRows: '4:4' },
      { name: 'Analisis Belanja', rows: r4, widths: [24, 28, 14, 15, 13, 15], landscape: true, printRows: '4:4' },
      { name: 'Etiket', rows: r5, widths: [26, 46] },
      { name: 'Target AKG', rows: r6, widths: [24, 9, 12, 11, 12, 15], printRows: '4:4' }
    ].filter(s => s.rows.length);

    const blob = X.buildWorkbook(sheets);
    downloadBlob(blob, 'Dietichen_Rekap_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    showToast('Berkas Excel berhasil diunduh.');
  }
  $('#btnExcel').addEventListener('click', exportExcel);

  /* ============ 15. Init ============ */
  function renderAll() {
    renderPM();
    renderRows();
  }
  function init() {
    const loaded = loadState();
    if (loaded === 'v1') { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {} }
    if (!state.rows.length) state.rows.push(newRow(''));
    renderAll();
    // nilai input umum
    $('#inJumlahPM').value = state.jumlahPM || 0;
    $('#inTargetHarga').value = state.targetHarga || 0;
    $('#bmAktif').checked = state.bumbu.aktif;
    $('#bmMode').value = state.bumbu.mode === 'persen' ? 'persen' : 'nominal';
    $('#bmMode').disabled = !state.bumbu.aktif;
    $('#bmNilai').value = state.bumbu.nilai || 0;
    $('#bmNilai').disabled = !state.bumbu.aktif;
    if (loaded) showToast('Data tersimpan dimuat dari peramban ini.');
  }
  init();
})();
