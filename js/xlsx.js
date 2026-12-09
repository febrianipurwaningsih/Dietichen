/* ============================================================
 * Dietichen — Penulis Excel (.xlsx) murni tanpa dependensi.
 * Menghasilkan ZIP (metode STORE) berisi OOXML SpreadsheetML:
 * judul bold, tabel berwarna, format angka Rp, seluruhnya klien.
 * ============================================================ */
(function (global) {
  'use strict';

  /* ---------- CRC32 ---------- */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /* ---------- ZIP (STORE / tanpa kompresi) ---------- */
  function makeZip(files) {
    var enc = new TextEncoder();
    var chunks = [], central = [], offset = 0;
    var DOS_TIME = 0, DOS_DATE = 0x5C21; // 2024-01-01
    files.forEach(function (f) {
      var nameB = enc.encode(f.name);
      var data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      var crc = crc32(data);
      var lh = new Uint8Array(30 + nameB.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);            // versi
      dv.setUint16(6, 0, true);             // flag
      dv.setUint16(8, 0, true);             // metode STORE
      dv.setUint16(10, DOS_TIME, true);
      dv.setUint16(12, DOS_DATE, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameB.length, true);
      dv.setUint16(28, 0, true);
      lh.set(nameB, 30);
      chunks.push(lh, data);
      central.push({ nameB: nameB, crc: crc, size: data.length, offset: offset });
      offset += lh.length + data.length;
    });
    var cdChunks = [], cdSize = 0;
    central.forEach(function (c) {
      var h = new Uint8Array(46 + c.nameB.length);
      var dv = new DataView(h.buffer);
      dv.setUint32(0, 0x02014b50, true);
      dv.setUint16(4, 20, true); dv.setUint16(6, 20, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, 0, true);
      dv.setUint16(12, DOS_TIME, true); dv.setUint16(14, DOS_DATE, true);
      dv.setUint32(16, c.crc, true);
      dv.setUint32(20, c.size, true); dv.setUint32(24, c.size, true);
      dv.setUint16(28, c.nameB.length, true);
      dv.setUint32(42, c.offset, true);
      h.set(c.nameB, 46);
      cdChunks.push(h); cdSize += h.length;
    });
    var eocd = new Uint8Array(22);
    var ed = new DataView(eocd.buffer);
    ed.setUint32(0, 0x06054b50, true);
    ed.setUint16(8, central.length, true);
    ed.setUint16(10, central.length, true);
    ed.setUint32(12, cdSize, true);
    ed.setUint32(16, offset, true);
    return new Blob(chunks.concat(cdChunks, [eocd]),
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- Util XML ---------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }
  function colRef(i) { // 0 -> A
    var s = '';
    i = Math.floor(i);
    while (i >= 0) { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; }
    return s;
  }

  /* ---------- Styles ---------- */
  var TEAL = 'FF17797A', TEAL_LIGHT = 'FFE8F4F3', ORANGE_LIGHT = 'FFFDF0DC',
      GRAY_LIGHT = 'FFF4F4F4', INK_SOFT = 'FF6B6B6B', BORDER = 'FFD5DEDD';

  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="4">' +
    '<numFmt numFmtId="164" formatCode="&quot;Rp &quot;#,##0"/>' +
    '<numFmt numFmtId="165" formatCode="0.00"/>' +
    '<numFmt numFmtId="166" formatCode="0.0&quot;%&quot;"/>' +
    '<numFmt numFmtId="167" formatCode="#,##0"/>' +
    '</numFmts>' +
    '<fonts count="6">' +
    '<font><sz val="10"/><name val="Calibri"/></font>' +                                             // 0
    '<font><b/><sz val="10"/><name val="Calibri"/></font>' +                                          // 1
    '<font><b/><sz val="15"/><color rgb="FF0C4647"/><name val="Calibri"/></font>' +                   // 2
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +                    // 3
    '<font><i/><sz val="9"/><color rgb="' + INK_SOFT + '"/><name val="Calibri"/></font>' +            // 4
    '<font><b/><sz val="11"/><color rgb="FF0C4647"/><name val="Calibri"/></font>' +                   // 5
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="' + TEAL + '"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="' + TEAL_LIGHT + '"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="' + ORANGE_LIGHT + '"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="' + GRAY_LIGHT + '"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border>' +
    '<left style="thin"><color rgb="' + BORDER + '"/></left>' +
    '<right style="thin"><color rgb="' + BORDER + '"/></right>' +
    '<top style="thin"><color rgb="' + BORDER + '"/></top>' +
    '<bottom style="thin"><color rgb="' + BORDER + '"/></bottom>' +
    '<diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="21">' +
    /* 0 */ '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
    /* 1 */ '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>' +
    /* 2 */ '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>' +
    /* 3 */ '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    /* 4 */ '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    /* 5 */ '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    /* 6 */ '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    /* 7 */ '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    /* 8 */ '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    /* 9 */ '<xf numFmtId="165" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>' +
    /* 10 */ '<xf numFmtId="0" fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    /* 11 */ '<xf numFmtId="164" fontId="1" fillId="4" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    /* 12 */ '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1"/>' +
    /* 13 */ '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" applyFont="1"/>' +
    /* 14 */ '<xf numFmtId="0" fontId="0" fillId="5" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    /* 15 */ '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    /* 16 */ '<xf numFmtId="165" fontId="1" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    /* 17 */ '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    /* 18 */ '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>' +
    /* 19 */ '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment horizontal="right"/></xf>' +
    /* 20 */ '<xf numFmtId="165" fontId="1" fillId="4" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  /* Konstanta gaya sel (indeks cellXfs) */
  var S = {
    DEFAULT: 0, BOLD: 1, TITLE: 2, HEADER: 3,
    TEXT: 4, NUM2: 5, RP: 6, NUM0: 7,
    TEXT_ALT: 8, NUM2_ALT: 9,
    TOTAL_TEXT: 10, TOTAL_RP: 11,
    NOTE: 12, SECTION: 13, GRAY: 14, PCT: 15,
    NUM2_SUBTOTAL: 16, TEXT_SUBTOTAL: 17, NUM0_ALT: 18, TOTAL_NUM2: 20
  };

  /* ---------- Sheet builder ---------- */
  /**
   * sheet: { name, rows, widths, freezeRow }
   *  - rows: baris berupa array sel [[cell,...], ...] ATAU objek {h:tinggi, c:[cell,...]}
   *    (h = tinggi baris dalam poin, mis. 28–30 untuk header multi-baris)
   *  - cell: { v, s (style), t ('str'|'n') } — default: string jika typeof v === 'string'
   *    atau number jika number. Sel dengan v kosong tetapi bergaya (mis. baris total)
   *    tetap dirender agar warna baris tersambung.
   */
  function sheetXml(sheet) {
    var rowsXml = '';
    var maxCol = 1;
    sheet.rows.forEach(function (row, ri) {
      var r = ri + 1;
      var cellsXml = '';
      var isArr = Array.isArray(row);
      var cells = isArr ? row : (row && row.c) || [];
      var ht = (!isArr && row && row.h) ? ' ht="' + row.h + '" customHeight="1"' : '';
      cells.forEach(function (cell, ci) {
        if (cell == null) return;
        var ref = colRef(ci) + r;
        var isNum = (cell.t === 'n') || (cell.t === undefined && typeof cell.v === 'number' && isFinite(cell.v));
        maxCol = Math.max(maxCol, ci + 1);
        if (cell.v === null || cell.v === undefined || cell.v === '') {
          // sel kosong bergaya: pertahankan fill/border baris total agar rapi
          if (cell.s == null) return;
          cellsXml += '<c r="' + ref + '" s="' + cell.s + '"/>';
          return;
        }
        if (isNum) {
          cellsXml += '<c r="' + ref + '" s="' + (cell.s != null ? cell.s : S.NUM2) + '"><v>' + cell.v + '</v></c>';
        } else {
          cellsXml += '<c r="' + ref + '" s="' + (cell.s != null ? cell.s : S.TEXT) + '" t="inlineStr"><is><t xml:space="preserve">' + esc(cell.v) + '</t></is></c>';
        }
      });
      rowsXml += '<row r="' + r + '"' + ht + '>' + cellsXml + '</row>';
    });
    var colsXml = '';
    if (sheet.widths) {
      colsXml = '<cols>';
      sheet.widths.forEach(function (w, i) {
        colsXml += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      });
      colsXml += '</cols>';
    }
    var freezeXml = sheet.freezeRow
      ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + sheet.freezeRow + '" topLeftCell="A' + (sheet.freezeRow + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
    /* Pengaturan cetak: muat 1 halaman lebar + margin rapi + orientasi */
    var landscape = !!sheet.landscape;
    var printXml =
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="' + (landscape ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      freezeXml + colsXml +
      '<sheetData>' + rowsXml + '</sheetData>' +
      printXml +
      '</worksheet>';
  }

  /* ---------- Workbook builder ---------- */
  /**
   * sheets: [{name, rows, widths, freezeRow}]
   */
  function buildWorkbook(sheets) {
    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    var wbSheets = '<sheets>';
    var definedNames = '';
    sheets.forEach(function (sh, i) {
      if (sh.printRows) {
        var parts = String(sh.printRows).split(':');
        var nm = sh.name.indexOf(' ') >= 0 ? "'" + sh.name + "'" : sh.name;
        definedNames += '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + nm + '!$' + parts[0] + ':$' + parts[1] + '</definedName>';
      }
    });
    if (definedNames) definedNames = '<definedNames>' + definedNames + '</definedNames>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    sheets.forEach(function (sh, i) {
      var n = i + 1;
      contentTypes += '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wbSheets += '<sheet name="' + esc(sh.name) + '" sheetId="' + n + '" r:id="rId' + n + '"/>';
      wbRels += '<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>';
    });
    var stylesId = 'rId' + (sheets.length + 1);
    wbRels += '<Relationship Id="' + stylesId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    wbRels += '</Relationships>';
    contentTypes += '</Types>';
    wbSheets += '</sheets>';
    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      wbSheets + definedNames + '</workbook>';

    var files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>' },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: STYLES_XML }
    ];
    sheets.forEach(function (sh, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(sh) });
    });
    return makeZip(files);
  }

  /* Helper pembuat sel */
  function C(v, s) { return { v: v, s: s }; }

  global.DietichenXLSX = { buildWorkbook: buildWorkbook, S: S, C: C };
})(window);
