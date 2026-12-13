/**
 * MppPrintEngine — Pratinjau Cetak Resmi Form A (MPP - RM. 11 a.) & Form B (MPP - RM. 11 b.)
 * Mengikuti struktur v_mpp_v2_1_cetak_riwayat.php + OPT-05 (<base href> & URL absolut logo) + Rule #31.
 */
(function (global) {
    'use strict';

    function esc(s) {
        return (global.SimrsUatClient && global.SimrsUatClient.escapeHtml)
            ? global.SimrsUatClient.escapeHtml(s)
            : String(s || '').replace(/[&<>"']/g, function (c) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
            });
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function fmtDmyHi(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        return pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function fmtDmySlash(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        return pad2(d.getDate()) + ' / ' + pad2(d.getMonth() + 1) + ' / ' + d.getFullYear();
    }

    function fmtIndoDate(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        var bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        return pad2(d.getDate()) + ' ' + bln[d.getMonth()] + ' ' + d.getFullYear();
    }

    function stripLinksForPrint(html) {
        if (!html) return '-';
        return String(html).replace(/<a\b[^>]*>(.*?)<\/a>/gi, '$1');
    }

    /**
     * Menghasilkan SVG QR deterministik berbasis teks untuk simulasi verifikasi TTD digital tanpa dependensi eksternal.
     */
    function buildSimQrSvg(seedText) {
        var hash = 2166136261;
        var s = String(seedText || 'MPP-UAT');
        for (var i = 0; i < s.length; i++) {
            hash ^= s.charCodeAt(i);
            hash = (hash * 16777619) >>> 0;
        }
        var size = 21;
        var cell = 3;
        var rects = [];
        function isFinder(r, c) {
            return (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
        }
        function drawFinder(ox, oy) {
            rects.push('<rect x="' + (ox * cell) + '" y="' + (oy * cell) + '" width="' + (7 * cell) + '" height="' + (7 * cell) + '" fill="#0f172a"/>');
            rects.push('<rect x="' + ((ox + 1) * cell) + '" y="' + ((oy + 1) * cell) + '" width="' + (5 * cell) + '" height="' + (5 * cell) + '" fill="#ffffff"/>');
            rects.push('<rect x="' + ((ox + 2) * cell) + '" y="' + ((oy + 2) * cell) + '" width="' + (3 * cell) + '" height="' + (3 * cell) + '" fill="#0f172a"/>');
        }
        drawFinder(0, 0);
        drawFinder(size - 7, 0);
        drawFinder(0, size - 7);
        var cur = hash;
        for (var r = 0; r < size; r++) {
            for (var c = 0; c < size; c++) {
                if (isFinder(r, c)) continue;
                cur = ((cur * 1664525 + 1013904223) >>> 0);
                if ((cur & 3) === 0 || ((r + c) % 5 === 0 && (cur & 1) === 1)) {
                    rects.push('<rect x="' + (c * cell) + '" y="' + (r * cell) + '" width="' + cell + '" height="' + cell + '" fill="#0f172a"/>');
                }
            }
        }
        var dim = size * cell;
        return '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 ' + dim + ' ' + dim + '" style="border:1px solid #cbd5e1; padding:3px; background:#fff;">' + rects.join('') + '</svg>';
    }

    var MppPrintEngine = {
        openPreview: function (cfg) {
            var pasien = cfg.pasien || {};
            var masterById = cfg.masterById || {};
            var hal1Items = cfg.hal1Items || [];
            var hal2Items = cfg.hal2Items || [];
            var formBItems = cfg.formBItems || [];
            var jenisForm = cfg.jenisForm || 'all';
            var baseHref = (global.SimrsUatClient && global.SimrsUatClient.getAppBaseHref)
                ? global.SimrsUatClient.getAppBaseHref()
                : String(global.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '');

            // Kelompokkan Hal 1 & Hal 2 terbaru per petugas (identik v_mpp_v2_1_cetak_riwayat.php L19-L49)
            var hal1PerPtg = {};
            hal1Items.slice().sort(function (a, b) {
                return new Date(a.created_at) - new Date(b.created_at);
            }).forEach(function (a1) {
                hal1PerPtg[a1.id_petugas] = a1;
            });

            var hal2PerPtg = {};
            hal2Items.slice().sort(function (a, b) {
                return new Date(a.tgl_pengkajian) - new Date(b.tgl_pengkajian);
            }).forEach(function (a2) {
                hal2PerPtg[a2.id_petugas] = a2;
            });

            var petugasIds = [];
            Object.keys(hal1PerPtg).forEach(function (p) { if (petugasIds.indexOf(p) === -1) petugasIds.push(p); });
            Object.keys(hal2PerPtg).forEach(function (p) { if (petugasIds.indexOf(p) === -1) petugasIds.push(p); });

            var sortedFormB = formBItems.slice().sort(function (a, b) {
                return new Date(a.tgl_implementasi) - new Date(b.tgl_implementasi);
            });

            function renderBox(id, kriteriaArr, ketObj, hasKet) {
                var idInt = Number(id);
                var checked = kriteriaArr.map(Number).indexOf(idInt) !== -1;
                var box = checked ? '&#9632;' : '&#9744;';
                var m = masterById[idInt];
                var label = m ? m.nama_opsi : ('Opsi #' + idInt);
                var val = '';
                if (hasKet && ketObj && (ketObj[idInt] || ketObj[String(idInt)])) {
                    var kt = ketObj[idInt] || ketObj[String(idInt)];
                    if (String(kt).trim() !== '') {
                        val = ' : <i style="color:#444;">' + esc(kt) + '</i>';
                    }
                }
                return '<span style="font-family:\'DejaVu Sans\',Arial,sans-serif; font-size:12px;">' + box + '</span> ' + esc(label) + val;
            }

            var kopHtml = '<table class="kop-table" style="width:100%; border-collapse:collapse; margin-bottom:4px;">'
                + '<tr>'
                + '<td width="13%" align="center" style="border:none;"><img src="' + esc(baseHref + 'assets/Lampung_logo.png') + '" width="56" alt="Logo Lampung"></td>'
                + '<td width="74%" align="center" style="border:none; line-height:1.3;">'
                + '  <div style="font-size:11px; font-weight:bold;">PEMERINTAH PROVINSI LAMPUNG</div>'
                + '  <div style="font-size:14.5px; font-weight:bold; color:#004d40;">RUMAH SAKIT JIWA DAERAH</div>'
                + '  <div style="font-size:10.5px; font-weight:bold;">MANAJEMEN PELAYANAN PASIEN (MPP) &bull; SIMULASI UAT (0% PII)</div>'
                + '  <div style="font-size:9px; color:#475569;">Jl. Raya Gedong Tataan Km. 13 Telp. (0721) 271170 &mdash; Bandar Lampung</div>'
                + '</td>'
                + '<td width="13%" align="center" style="border:none;"><img src="' + esc(baseHref + 'assets/logo_RSJ_Baru.png') + '" width="56" alt="Logo RSJD"></td>'
                + '</tr></table><div class="kop-divider"></div>';

            var bodyParts = [];
            var showFormA = (jenisForm === 'all' || jenisForm === 'form_a') && petugasIds.length > 0;
            var showFormB = (jenisForm === 'all' || jenisForm === 'form_b') && sortedFormB.length > 0;

            if (showFormA) {
                petugasIds.forEach(function (pid, idx) {
                    var a1 = hal1PerPtg[pid] || null;
                    var a2 = hal2PerPtg[pid] || null;
                    var kriteria = [];
                    var ket = {};
                    var namaPetugas = '-';
                    var tglKajian = new Date().toISOString();

                    if (a1) {
                        kriteria = (a1.kriteria_selected || []).slice();
                        ket = Object.assign({}, a1.keterangan_tambahan || {});
                        namaPetugas = a1.nama_petugas_mpp || '-';
                        tglKajian = a1.created_at || tglKajian;
                    }
                    if (a2) {
                        (a2.identifikasi_selected || []).forEach(function (x) { if (kriteria.indexOf(x) === -1) kriteria.push(x); });
                        (a2.perencanaan_selected || []).forEach(function (x) { if (kriteria.indexOf(x) === -1) kriteria.push(x); });
                        Object.assign(ket, a2.keterangan_identifikasi || {}, a2.keterangan_perencanaan || {});
                        if (namaPetugas === '-' && a2.nama_petugas_mpp) namaPetugas = a2.nama_petugas_mpp;
                        if (!a1 && a2.tgl_pengkajian) tglKajian = a2.tgl_pengkajian;
                    }

                    var pageBreak = (idx > 0) ? '<div class="page-break"></div>' : '';
                    var headerTop = pageBreak + kopHtml
                        + '<table width="100%" style="border:none; border-collapse:collapse; margin-top:4px;"><tr>'
                        + '<td width="33%" style="border:none;"><strong>FORM A : EVALUASI AWAL</strong></td>'
                        + '<td width="34%" align="center" style="border:none;"><strong>MANAJER PELAYANAN PASIEN</strong></td>'
                        + '<td width="33%" align="right" style="border:none;"><span style="border:1px solid #000; padding:3px 6px; font-weight:bold; font-size:9px;">MPP &ndash; RM. 11 a.</span></td>'
                        + '</tr></table>';

                    var pasienBox = '<table class="wrapper"><tr>'
                        + '<td width="50%" valign="top"><table class="no-border-table">'
                        + '<tr><td width="38%">Nama Pasien</td><td width="3%">:</td><td><strong>' + esc(pasien.nama_pasien || '-') + '</strong></td></tr>'
                        + '<tr><td>No. RM</td><td>:</td><td>' + esc(pasien.no_rm || '-') + '</td></tr>'
                        + '<tr><td>NIK</td><td>:</td><td><em>&mdash; (Disamarkan UAT)</em></td></tr>'
                        + '<tr><td>Tgl Lahir / Umur</td><td>:</td><td><em>&mdash; (UAT)</em> / ' + esc(pasien.usia || '-') + '</td></tr>'
                        + '<tr><td>Jenis Kelamin</td><td>:</td><td>' + esc(pasien.jenis_kelamin || '-') + '</td></tr>'
                        + '<tr><td>Telp Pj. Pasien</td><td>:</td><td>-</td></tr>'
                        + '</table></td>'
                        + '<td width="50%" valign="top"><table class="no-border-table">'
                        + '<tr><td width="40%">Tanggal Masuk</td><td width="3%">:</td><td>' + esc(fmtDmyHi(pasien.tgl_masuk)) + '</td></tr>'
                        + '<tr><td>Diagnosis Medis</td><td>:</td><td>' + esc(pasien.diagnosa || '-') + '</td></tr>'
                        + '<tr><td>Ruangan</td><td>:</td><td>' + esc(pasien.ruangan_terakhir || '-') + '</td></tr>'
                        + '<tr><td>Jaminan</td><td>:</td><td>' + esc(pasien.jaminan || '-') + '</td></tr>'
                        + '<tr><td>Manajer Pelayanan Pasien</td><td>:</td><td><strong>' + esc(namaPetugas) + '</strong></td></tr>'
                        + '<tr><td>DPJP</td><td>:</td><td>' + esc(pasien.dpjp || '-') + '</td></tr>'
                        + '</table></td></tr>';

                    var skriningHtml = '<tr><td colspan="2" class="text-center text-bold bg-gray">IDENTIFIKASI / SKRINING PASIEN</td></tr>'
                        + '<tr><td colspan="2" style="padding:0;"><table class="no-border-table">'
                        + '<tr><td width="4%">1</td><td colspan="2">Usia</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(1, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(2, kriteria, ket) + '</td></tr>'
                        + '<tr><td colspan="3" class="hairline"></td></tr>'
                        + '<tr><td>2</td><td colspan="2">Berisiko tinggi terhadap</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(3, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(4, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(5, kriteria, ket) + '</td></tr>'
                        + '<tr><td colspan="3" class="hairline"></td></tr>'
                        + '<tr><td>3</td><td colspan="2">Potensi Komplain Tinggi</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(6, kriteria, ket) + '</td></tr>'
                        + '<tr><td colspan="3" class="hairline"></td></tr>'
                        + '<tr><td>4</td><td colspan="2">Kasus Kompleks (penyakit kronis, katastropik, terminal)</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(7, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(8, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(9, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(10, kriteria, ket) + '</td></tr>'
                        + '<tr><td>5</td><td colspan="2">Status fungsional rendah, kebutuhan bantuan ADL yang tinggi</td></tr>'
                        + '<tr><td></td><td colspan="2" class="indent-1">' + renderBox(11, kriteria, ket) + '</td></tr>'
                        + '<tr><td>6</td><td colspan="2"><table width="100%" class="no-border-table"><tr>'
                        + '<td width="12%">Asuransi :</td><td width="14%">' + renderBox(12, kriteria, ket) + '</td><td width="14%">' + renderBox(13, kriteria, ket) + '</td><td width="60%">' + renderBox(14, kriteria, ket, true) + '</td>'
                        + '</tr></table></td></tr>'
                        + '<tr><td>7</td><td colspan="2">' + renderBox(15, kriteria, ket) + '</td></tr>'
                        + '<tr><td>8</td><td colspan="2">' + renderBox(16, kriteria, ket) + '</td></tr>'
                        + '<tr><td>9</td><td colspan="2">' + renderBox(17, kriteria, ket, true) + '</td></tr>'
                        + '<tr><td colspan="3" class="hairline"></td></tr>'
                        + '<tr><td>10</td><td colspan="2">' + renderBox(18, kriteria, ket) + '</td></tr>'
                        + '<tr><td>11</td><td colspan="2">' + renderBox(19, kriteria, ket, true) + '</td></tr>'
                        + '<tr><td>12</td><td colspan="2">' + renderBox(20, kriteria, ket) + '</td></tr>'
                        + '<tr><td>13</td><td colspan="2">' + renderBox(21, kriteria, ket) + '</td></tr>'
                        + '</table></td></tr>';

                    var asesmenHtml = '<tr><td colspan="2" class="text-center text-bold bg-gray">ASESMEN MANAJEMEN PELAYANAN PASIEN</td></tr>'
                        + '<tr><td colspan="2" style="padding:0;"><table class="no-border-table" style="table-layout:fixed;">'
                        + '<tr><td width="3%"></td><td width="24.25%"></td><td width="24.25%"></td><td width="24.25%"></td><td width="24.25%"></td></tr>'
                        + '<tr><td>1</td><td colspan="4">Fisik, fungsional, kognitif, kekuatan kemampuan dan kemandirian :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(22, kriteria, ket) + '</td><td>' + renderBox(23, kriteria, ket) + '</td><td>' + renderBox(24, kriteria, ket) + '</td><td>' + renderBox(28, kriteria, ket) + '</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(27, kriteria, ket) + '</td><td>' + renderBox(26, kriteria, ket) + '</td><td>' + renderBox(25, kriteria, ket) + '</td><td></td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>2</td><td colspan="4">Riwayat kesehatan :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(30, kriteria, ket) + '</td><td colspan="3">' + renderBox(29, kriteria, ket) + '</td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>3</td><td colspan="4">Perilaku psikososiospiritual :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(31, kriteria, ket) + '</td><td>' + renderBox(32, kriteria, ket) + '</td><td>' + renderBox(33, kriteria, ket) + '</td><td></td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(34, kriteria, ket) + '</td><td colspan="3">' + renderBox(35, kriteria, ket, true) + '</td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>4</td><td colspan="4">Kesehatan mental dan kognitif :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(36, kriteria, ket) + '</td><td>' + renderBox(38, kriteria, ket) + '</td><td>' + renderBox(40, kriteria, ket) + '</td><td></td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(37, kriteria, ket) + '</td><td>' + renderBox(39, kriteria, ket) + '</td><td></td><td></td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>5</td><td colspan="4">Lingkungan dan Tempat Tinggal :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(41, kriteria, ket) + '</td><td>' + renderBox(42, kriteria, ket) + '</td><td>' + renderBox(43, kriteria, ket) + '</td><td></td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>6</td><td colspan="4">Tersedianya dukungan keluarga, kemampuan merawat dari pemberi asuhan :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(44, kriteria, ket) + '</td><td>' + renderBox(45, kriteria, ket) + '</td><td>' + renderBox(46, kriteria, ket) + '</td><td>' + renderBox(47, kriteria, ket) + '</td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>7</td><td colspan="4">Riwayat trauma / kekerasan :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(73, kriteria, ket) + '</td><td>' + renderBox(74, kriteria, ket) + '</td><td></td><td></td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>8</td><td colspan="4">Harapan Terhadap Asuhan :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(48, kriteria, ket) + '</td><td>' + renderBox(49, kriteria, ket) + '</td><td></td><td></td></tr>'
                        + '<tr><td colspan="5" class="hairline"></td></tr>'
                        + '<tr><td>9</td><td colspan="4">Discharge Planning :</td></tr>'
                        + '<tr><td></td><td class="indent-1">' + renderBox(50, kriteria, ket) + '</td><td>' + renderBox(51, kriteria, ket) + '</td><td></td><td></td></tr>'
                        + '</table></td></tr>';

                    var idRows = [61, 53, 54, 55, 56, 57, 58, 59, 60, 52].map(function (id) {
                        return '<tr><td>' + renderBox(id, kriteria, ket, true) + '</td></tr>';
                    }).join('');
                    var renRows = [62, 63, 64, 65, 66, 67, 68, 69].map(function (id) {
                        return '<tr><td>' + renderBox(id, kriteria, ket, true) + '</td></tr>';
                    }).join('');

                    var hal2Sections = '<tr><td colspan="2" class="text-center text-bold bg-gray">IDENTIFIKASI MASALAH</td></tr>'
                        + '<tr><td colspan="2"><table class="no-border-table">' + idRows + '</table></td></tr>'
                        + '<tr><td colspan="2" class="text-center text-bold bg-gray">PERENCANAAN</td></tr>'
                        + '<tr><td colspan="2"><table class="no-border-table">' + renRows + '</table></td></tr>'
                        + '<tr><td colspan="2" class="text-center text-bold bg-gray">IDENTIFIKASI MASALAH BARU</td></tr>'
                        + '<tr><td colspan="2" style="min-height:60px; padding:6px;">' + (a2 && a2.masalah_baru ? esc(a2.masalah_baru).replace(/\n/g, '<br>') : '<span style="color:#94a3b8;">-</span>') + '</td></tr></table>';

                    var qrSvg = buildSimQrSvg(namaPetugas + '|' + tglKajian + '|' + (pasien.no_rm || ''));
                    var sigHtml = '<table style="width:100%; border:none; margin-top:14px;"><tr><td width="55%" style="border:none;"></td><td width="45%" align="center" style="border:none;">'
                        + 'Tanggal Pengkajian: ' + esc(fmtDmySlash(tglKajian)) + '<br>'
                        + '<div style="margin:5px 0;">' + qrSvg + '</div>'
                        + '<strong>' + esc(namaPetugas) + '</strong><br><small>Verifikasi Digital Simulasi UAT</small>'
                        + '</td></tr></table>';

                    bodyParts.push(headerTop + pasienBox + skriningHtml + asesmenHtml + hal2Sections + sigHtml);
                });
            }

            if (showFormB) {
                var fbBreak = showFormA ? '<div class="page-break"></div>' : '';
                var fbHead = fbBreak + kopHtml
                    + '<table width="100%" style="border:none; border-collapse:collapse; margin-top:4px;"><tr>'
                    + '<td width="50%" style="border:none;"><span style="border:1px solid #000; padding:3px 6px; font-weight:bold; font-size:9px;">Form B Pencatatan Implementasi MPP</span></td>'
                    + '<td width="50%" align="right" style="border:none;"><span style="border:1px solid #000; padding:3px 6px; font-weight:bold; font-size:9px;">MPP &ndash; RM. 11 b.</span></td>'
                    + '</tr></table>'
                    + '<table class="wrapper" style="margin-top:5px;"><tr>'
                    + '<td width="46%" align="center" valign="middle"><div style="font-family:\'Times New Roman\',serif; font-size:15pt; font-weight:bold;">CATATAN<br>IMPLEMENTASI<br>MANAJEMEN<br>PELAYANAN PASIEN</div></td>'
                    + '<td width="54%"><table class="no-border-table">'
                    + '<tr><td width="35%">Nama Pasien</td><td width="3%">:</td><td><strong>' + esc(pasien.nama_pasien || '-') + '</strong></td></tr>'
                    + '<tr><td>No. RM</td><td>:</td><td>' + esc(pasien.no_rm || '-') + '</td></tr>'
                    + '<tr><td>Tgl Lahir / Umur</td><td>:</td><td><em>&mdash; (UAT)</em> / ' + esc(pasien.usia || '-') + '</td></tr>'
                    + '<tr><td>Jenis Kelamin</td><td>:</td><td>' + esc(pasien.jenis_kelamin || '-') + '</td></tr>'
                    + '<tr><td>No. Registrasi</td><td>:</td><td>' + esc(pasien.no_reg || '-') + '</td></tr>'
                    + '<tr><td>Tanggal Masuk</td><td>:</td><td>' + esc(fmtIndoDate(pasien.tgl_masuk)) + '</td></tr>'
                    + '<tr><td>Ruang Rawat</td><td>:</td><td>' + esc(pasien.ruangan_terakhir || '-') + '</td></tr>'
                    + '<tr><td>Kelas Rawat</td><td>:</td><td>' + esc(pasien.kelas_rawat || '-') + '</td></tr>'
                    + '<tr><td>DPJP</td><td>:</td><td>' + esc(pasien.dpjp || '-') + '</td></tr>'
                    + '<tr><td>PPJA</td><td>:</td><td>' + esc(pasien.ppja || '-') + '</td></tr>'
                    + '</table></td></tr></table>'
                    + '<div style="text-align:center; font-family:\'Times New Roman\',serif; font-size:13pt; font-weight:bold; margin:6px 0;">Form B</div>';

                var fbRows = sortedFormB.map(function (fb, idx) {
                    var cat = {};
                    try { cat = typeof fb.catatan_implementasi === 'string' ? JSON.parse(fb.catatan_implementasi || '{}') : (fb.catatan_implementasi || {}); } catch (e) {}
                    var term = [];
                    try { term = typeof fb.json_terminasi === 'string' ? JSON.parse(fb.json_terminasi || '[]') : (fb.json_terminasi || []); } catch (e) {}
                    var dtParts = fmtDmyHi(fb.tgl_implementasi).split(' ');
                    var termHtml = '';
                    if (term && term.length > 0) {
                        termHtml = '<div style="margin-top:5px; border-top:1px dashed #cbd5e1; padding-top:4px;"><strong>Terminasi (Selesai):</strong><br>'
                            + term.map(function (tid) {
                                var m = masterById[Number(tid)];
                                return '<span style="font-size:9px;">&#10003; ' + esc(m ? m.nama_opsi : ('ID #' + tid)) + '</span><br>';
                            }).join('') + '</div>';
                    }
                    return '<tr>'
                        + '<td align="center" valign="top">' + (idx + 1) + '</td>'
                        + '<td align="center" valign="top">' + esc(dtParts[0] || '-') + '<br>' + esc(dtParts[1] || '') + '</td>'
                        + '<td valign="top" class="text-black-force" style="padding:5px;">'
                        + '  <div style="margin-bottom:4px;"><strong>Permasalahan:</strong><br>' + stripLinksForPrint(cat.masalah || '-') + '</div>'
                        + '  <div style="margin-bottom:4px;"><strong>Perencanaan:</strong><br>' + stripLinksForPrint(cat.perencanaan || '-') + '</div>'
                        + '  <div style="margin-bottom:4px;"><strong>Catatan Implementasi:</strong><br>' + stripLinksForPrint(cat.implementasi || '-') + '</div>'
                        +    termHtml
                        + '</td>'
                        + '<td align="center" valign="top">' + esc(fb.nama_petugas_mpp || '-') + '</td>'
                        + '</tr>';
                }).join('');

                var fbTable = '<table class="wrapper"><thead><tr>'
                    + '<th width="5%" class="text-center bg-gray">No</th>'
                    + '<th width="16%" class="text-center bg-gray">Tanggal / Jam</th>'
                    + '<th width="54%" class="text-center bg-gray">Catatan Implementasi</th>'
                    + '<th width="25%" class="text-center bg-gray">Nama</th>'
                    + '</tr></thead><tbody>' + fbRows + '</tbody></table>';

                bodyParts.push(fbHead + fbTable);
            }

            if (!bodyParts.length) {
                bodyParts.push(kopHtml + '<div style="border:1px solid #cbd5e1; padding:24px; text-align:center; margin-top:20px;"><strong>Tidak ada item Form A atau Form B yang dipilih untuk dicetak.</strong></div>');
            }

            var now = new Date();
            var stamp = pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ' WIB';
            var varianLbl = jenisForm === 'form_a' ? 'Form A (RM.11a)' : (jenisForm === 'form_b' ? 'Form B (RM.11b)' : 'Lengkap Form A + B');
            var docTitle = 'Riwayat MPP v2.1 - ' + (pasien.no_rm || 'UAT') + ' - ' + varianLbl + ' - v1.0';

            var html = '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + esc(docTitle) + '</title>'
                + '<base href="' + esc(baseHref) + '">'
                + '<style>'
                + '@page { size: A4 portrait; margin: 10mm 11mm 12mm 11mm; }'
                + '*{box-sizing:border-box;} body{font-family:Arial,Helvetica,sans-serif; font-size:9.5pt; line-height:1.25; color:#0f172a; margin:0; padding:14px; background:#e2e8f0;}'
                + '.sheet{max-width:900px; margin:0 auto; background:#fff; padding:16px 20px; box-shadow:0 4px 18px rgba(15,23,42,.2); border-radius:4px;}'
                + '.print-toolbar{background:#0f172a; color:#fff; padding:8px 14px; margin:0 auto 12px; max-width:900px; border-radius:5px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;}'
                + '.print-toolbar button{border:none; padding:6px 12px; border-radius:4px; font-weight:bold; cursor:pointer; color:#fff; font-size:12px;}'
                + '.kop-divider{border-top:3px solid #000; border-bottom:1px solid #000; height:4px; margin:4px 0 8px 0;}'
                + '.wrapper{width:100%; border:1px solid #000; border-collapse:collapse; margin-top:4px;}'
                + '.wrapper td, .wrapper th{border:1px solid #000; padding:3px 5px; vertical-align:top;}'
                + '.wrapper tr{page-break-inside:avoid;}'
                + '.no-border-table{width:100%; border-collapse:collapse;}'
                + '.no-border-table td{border:none !important; padding:1px 2px; vertical-align:top;}'
                + '.hairline{border-top:1px solid #000 !important; padding:1px 0 !important; height:1px;}'
                + '.indent-1{padding-left:18px !important;}'
                + '.bg-gray{background:#e8e8e8;} .text-center{text-align:center;} .text-bold{font-weight:bold;}'
                + '.text-black-force, .text-black-force *{color:#000 !important;}'
                + '.mpp-tag-pill{display:inline; padding:0 2px; font-weight:bold; background:none !important; color:#000 !important;}'
                + '.mpp-tag-remove{display:none !important;}'
                + '.page-break{page-break-before:always; break-before:page; border-top:2px dashed #cbd5e1; margin:22px 0; padding-top:16px;}'
                + '.doc-footer-meta{margin-top:16px; padding-top:6px; border-top:1px solid #cbd5e1; font-size:8pt; color:#475569; display:flex; justify-content:space-between;}'
                + '@media print{body{background:#fff; padding:0;} .sheet{box-shadow:none; padding:0; max-width:100%;} .no-print{display:none !important;} .page-break{border-top:none; margin:0; padding-top:0;}}'
                + '</style></head><body>'
                + '<div class="print-toolbar no-print">'
                + '  <span><strong>Pratinjau Cetak MPP v2.1 (RM. 11 a/b)</strong> &bull; Varian: ' + esc(varianLbl) + ' &bull; ' + esc(stamp) + '</span>'
                + '  <div style="display:flex; gap:6px;"><button type="button" style="background:#16a34a;" onclick="window.print()">Cetak / Simpan PDF</button><button type="button" style="background:#475569;" onclick="window.close()">Tutup</button></div>'
                + '</div>'
                + '<div class="sheet">' + bodyParts.join('')
                + '<div class="doc-footer-meta"><span>SIMRS Jasmine RSJD Provinsi Lampung &bull; Simulasi UAT MPP v2.1 (v1.0) &bull; Varian: ' + esc(varianLbl) + '</span><span>Dicetak: ' + esc(stamp) + '</span></div>'
                + '</div></body></html>';

            var win = null;
            try {
                win = global.open('', '_blank');
            } catch (e) {
                win = null;
            }
            if (win) {
                win.document.open();
                win.document.write(html);
                win.document.close();
                return true;
            }
            return MppPrintEngine._openModalFallback(html, docTitle);
        },

        _openModalFallback: function (html, docTitle) {
            var $ = global.jQuery;
            if (!$) return false;
            var modal = document.getElementById('modalPrintPreviewFallback');
            if (!modal) {
                $('body').append(
                    '<div class="modal fade" id="modalPrintPreviewFallback" tabindex="-1" role="dialog" aria-hidden="true">'
                    + '<div class="modal-dialog modal-lg" style="width:96%; max-width:1100px;">'
                    + '  <div class="modal-content">'
                    + '    <div class="modal-header" style="background:#0f172a; color:#fff;">'
                    + '      <button type="button" class="close" data-dismiss="modal" style="color:#fff; opacity:1;"><span>&times;</span></button>'
                    + '      <h4 class="modal-title" id="modalPrintPreviewTitle"><i class="fa fa-print"></i> Pratinjau Cetak RM. 11 a/b</h4>'
                    + '    </div>'
                    + '    <div class="modal-body" style="padding:0; background:#cbd5e1;">'
                    + '      <iframe id="iframePrintPreviewFallback" title="Pratinjau Cetak RM. 11 a/b" style="width:100%; height:76vh; border:none; display:block;"></iframe>'
                    + '    </div>'
                    + '    <div class="modal-footer" style="background:#f8fafc;">'
                    + '      <span class="pull-left text-muted" style="font-size:12px; margin-top:6px;"><i class="fa fa-info-circle"></i> Pop-up tab baru diblokir browser; menampilkan pratinjau tersemat (fallback).</span>'
                    + '      <button type="button" class="btn btn-success" id="btnPrintFromModalFallback"><i class="fa fa-print"></i> Cetak Dokumen</button>'
                    + '      <button type="button" class="btn btn-default" data-dismiss="modal">Tutup</button>'
                    + '    </div>'
                    + '  </div>'
                    + '</div></div>'
                );
                $(document).on('click', '#btnPrintFromModalFallback', function () {
                    var ifr = document.getElementById('iframePrintPreviewFallback');
                    if (ifr && ifr.contentWindow) ifr.contentWindow.print();
                });
            }
            $('#modalPrintPreviewTitle').html('<i class="fa fa-print"></i> ' + esc(docTitle || 'Pratinjau Cetak RM. 11 a/b'));
            var iframe = document.getElementById('iframePrintPreviewFallback');
            if (iframe) {
                iframe.srcdoc = html;
            }
            $('#modalPrintPreviewFallback').modal('show');
            return true;
        }
    };

    global.MppPrintEngine = MppPrintEngine;
})(window);
