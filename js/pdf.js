/* ============================================================
 * Dietichen — Pembuat berkas PDF (murni, tanpa pustaka luar)
 * Halaman A4 portrait; tiap halaman memuat 2 etiket gambar.
 * Gambar etiket disematkan sebagai JPEG (DCTDecode) — pembaca PDF
 * memecahkan JPEG secara bawaan, jadi tidak perlu dekode PNG.
 * ============================================================ */
(function (global) {
  'use strict';

  /* --- util bytes --- */
  function bytes(str) {
    const b = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 0xff;
    return b;
  }
  function concat(arrs) {
    let len = 0;
    arrs.forEach(a => len += a.length);
    const out = new Uint8Array(len);
    let off = 0;
    arrs.forEach(a => { out.set(a, off); off += a.length; });
    return out;
  }

  /* --- A4 72dpi --- */
  const PW = 595.28, PH = 841.89;
  const M = 40;
  const SLOT_W = PW - 2 * M;

  function esc(s) {
    // PDF font standar (Helvetica) hanya Latin-1 aman di WinAnsi:
    // ganti tanda baca umum Indonesia agar tak muncul '?'
    return String(s)
      .replace(/[\u2014\u2013]/g, '-')   // em/en dash -> hyphen
      .replace(/\u00B7/g, ' ')          // middle dot -> spasi
      .replace(/\u2022/g, '-')          // bullet
      .replace(/\u2026/g, '...')        // ellipsis
      .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
      .replace(/[^\x20-\x7E]/g, '?');
  }

  function create(opts) {
    const title = (opts && opts.title) || 'Etiket Dietichen';
    const pages = [];   // [{ ops: [string...] }]
    const images = [];  // { id, w, h, bin }
    let imgIdSeq = 0;

    function cur() { return pages[pages.length - 1]; }

    function newPage(first) {
      if (first && pages.length) return;
      if (!pages.length || !first) pages.push({ ops: [] });
    }

    function header(text, sub) {
      const p = cur();
      p.ops.push('q');
      p.ops.push('0.0909 0.2745 0.4784 rg');
      p.ops.push(M + ' 792 ' + SLOT_W + ' 2 re f');
      p.ops.push('BT /F1 15 Tf 0.0909 0.2745 0.4784 rg ' + M + ' 806 Td (' + esc(text) + ') Tj ET');
      if (sub) p.ops.push('BT /F2 9 Tf 0.33 0.40 0.42 rg ' + M + ' 788 Td (' + esc(sub) + ') Tj ET');
      p.ops.push('Q');
    }

    function footer() {
      const p = cur();
      p.ops.push('q');
      p.ops.push('0.75 0.88 0.87 RG 1 w ' + M + ' 46 m ' + (PW - M) + ' 46 l S');
      p.ops.push('BT /F2 8 Tf 0.33 0.40 0.42 rg ' + M + ' 34 Td (' + esc('Dietichen — by Febriani Purwaningsih, S.Gz, Dietisien') + ') Tj ET');
      p.ops.push('Q');
    }

    /* posisi slot ke-i (0 atas, 1 bawah). Tinggi slot otomatis dari
       gambar pertama yang masuk — dihitung saat image() dipanggil. */
    const areaTop = 712;    // batas atas konten (y dari bawah)
    const areaBottom = 56;  // batas bawah konten
    function etiketSlot(i) {
      const areaH = areaTop - areaBottom;
      const slotH = areaH / 2;
      const yTop = areaTop - i * slotH;
      return { x: M, y: yTop, w: SLOT_W, h: slotH - 24 };
    }

    /* sematkan canvas: JPEG (DCTDecode), disesuaikan ke dalam slot */
    function image(canvas, slot) {
      const dataURI = canvas.toDataURL('image/jpeg', 0.95);
      const bin = dataURItoBytes(dataURI);
      const id = ++imgIdSeq;
      images.push({ id: id, w: canvas.width, h: canvas.height, bin: bin });
      // fit ke slot (kedua dimensi), aspek rasio dijaga, dipusatkan
      const ratio = canvas.height / canvas.width;
      let dispW = slot.w;
      let dispH = dispW * ratio;
      if (dispH > slot.h) { dispH = slot.h; dispW = dispH / ratio; }
      const x = slot.x + (slot.w - dispW) / 2;
      const y = slot.y - (slot.h - dispH) / 2 - dispH; // y = dasar gambar
      const p = cur();
      p.ops.push('q ' + dispW.toFixed(2) + ' 0 0 ' + dispH.toFixed(2) + ' ' +
        x.toFixed(2) + ' ' + y.toFixed(2) + ' cm /Im' + id + ' Do Q');
      return { id: id };
    }

    function dataURItoBytes(dataURI) {
      const bin = atob(dataURI.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr;
    }

    /* --- susun berkas PDF --- */
    function blob() {
      /* tata letak objek (array index ke-0 ditulis sebagai "1 0 obj"):
         #1 katalog, #2 pages-tree, #3 font F1, #4 font F2,
         #5..(4+N) gambar, lalu page objects, lalu content streams.
         Semua referensi memakai NOMOR objek = index + 1. */
      const IMG_BASE = 4; // index pertama gambar -> objek #5
      const nImg = images.length;
      const pageCount = pages.length;
      const pageStart = IMG_BASE + nImg;            // index -> objek #(pageStart+1)
      const contentStart = pageStart + pageCount;

      const objects = [];
      objects[0] = { dict: '<< /Type /Catalog /Pages 2 0 R >>' };
      const kids = [];
      for (let i = 0; i < pageCount; i++) kids.push((pageStart + i + 1) + ' 0 R');
      objects[1] = { dict: '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pageCount + ' >>' };
      objects[2] = { dict: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>' };
      objects[3] = { dict: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' };

      images.forEach((im, i) => {
        objects[IMG_BASE + i] = {
          dict: '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
            ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bin.length + ' >>',
          streamBin: im.bin
        };
      });

      pages.forEach((p, i) => {
        const xobj = images.map(im => '/Im' + im.id + ' ' + (IMG_BASE + images.indexOf(im) + 1) + ' 0 R').join(' ');
        objects[pageStart + i] = {
          dict: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW.toFixed(2) + ' ' + PH.toFixed(2) + ']' +
            ' /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ' + xobj + ' >> >>' +
            ' /Contents ' + (contentStart + i + 1) + ' 0 R >>'
        };
      });
      pages.forEach((p, i) => {
        objects[contentStart + i] = {
          dict: '<< /Length ' + p.ops.join('\n').length + ' >>',
          stream: p.ops.join('\n')
        };
      });
      // pastikan tak ada lubang index (objek kosong) sebelum xref
      for (let i = 0; i < objects.length; i++) if (!objects[i]) objects[i] = { dict: '<< >>' };

      /* seri byte + xref */
      const chunks = [];
      chunks.push(bytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
      const offsets = [];
      let pos = 0;
      function push(buf) { chunks.push(buf); pos += buf.length; }

      objects.forEach((o, i) => {
        offsets[i] = pos;
        push(bytes((i + 1) + ' 0 obj\n' + o.dict + '\n'));
        if (o.streamBin) {
          push(bytes('stream\n'));
          push(o.streamBin);
          push(bytes('\nendstream'));
        } else if (o.stream) {
          push(bytes('stream\n'));
          push(bytes(o.stream));
          push(bytes('\nendstream'));
        }
        push(bytes('\nendobj\n'));
      });

      const xrefPos = pos;
      let xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
      offsets.forEach(off => { xref += String(off).padStart(10, '0') + ' 00000 n \n'; });
      const trailer = 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
      push(bytes(xref));
      push(bytes(trailer));

      return new Blob([concat(chunks)], { type: 'application/pdf' });
    }

    return { newPage: newPage, header: header, footer: footer, etiketSlot: etiketSlot, image: image, blob: blob };
  }

  global.DietichenPDF = { create: create };
})(window);
