/**
 * SimrsUatEvaluationForm — Formulir Terpadu Evaluasi UAT (Daftar Uji Fungsi Non-Teknis + Penilaian Skala 1-5 + Kelayakan)
 * Urutan Baku:
 *   1. Panel Cetak & Unduh Form (Kondisi Kosong vs Terisi -> PDF / Word .doc / Print Langsung)
 *   2. Bagian 1: Daftar Fungsi yang Dicoba (Arahan Pengerjaan Bahasa Awam + Indikator Berhasil + Indikator Gagal)
 *   3. Bagian 2: Penilaian Kemudahan & Kelayakan (Skala 1-5 + Skor Live)
 *   4. Bagian 3: Keputusan Kelayakan, Kolom Komentar, & Riwayat Tersimpan
 *
 * Komponen reusable di bawah ai_simrs/tools/templates/uat_demo_base/assets/
 */
(function (global) {
    'use strict';

    function esc(s) {
        if (global.SimrsUatClient && global.SimrsUatClient.escapeHtml) {
            return global.SimrsUatClient.escapeHtml(s);
        }
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function formatStepsHtml(txt) {
        return esc(txt || '').replace(/\r?\n/g, '<br>');
    }

    var INDICATORS = [
        { code: 'Q1', dim: 'A. Kesesuaian dengan Pekerjaan', text: 'Urutan kerja fitur ini sudah sesuai dengan tugas dan kebiasaan pelayanan sehari-hari di RSJD.' },
        { code: 'Q2', dim: 'A. Kesesuaian dengan Pekerjaan', text: 'Pengisian data, peringatan bila ada kolom lupa diisi, dan perubahan status berjalan tepat.' },
        { code: 'Q3', dim: 'B. Kemudahan Pemakaian', text: 'Letak menu, tulisan di layar, dan perpindahan antarhalaman mudah dipahami tanpa membuat bingung.' },
        { code: 'Q4', dim: 'B. Kemudahan Pemakaian', text: 'Nama tombol, kotak isian, dan pesan petunjuk di layar jelas dan gampang diikuti.' },
        { code: 'Q5', dim: 'C. Kelengkapan Data & Hasil Cetak', text: 'Data pasien, riwayat catatan, dan informasi penting lain tampil lengkap sesuai kebutuhan kerja.' },
        { code: 'Q6', dim: 'C. Kelengkapan Data & Hasil Cetak', text: 'Hasil pratinjau cetak dokumen atau berkas unduhan tampak rapi, terbaca jelas, dan siap dipakai.' },
        { code: 'Q7', dim: 'D. Kecepatan Sistem', text: 'Saat mencari pasien, membuka halaman, atau menekan tombol Simpan, prosesnya terasa cepat tanpa menunggu lama.' },
        { code: 'Q8', dim: 'E. Kelancaran & Kestabilan', text: 'Selama dicoba dari awal sampai akhir, aplikasi berjalan lancar tanpa macet, layar putih, atau data hilang.' },
        { code: 'Q9', dim: 'F. Kepuasan & Kesiapan Pakai', text: 'Secara keseluruhan saya puas dengan kemudahan dan manfaat fitur versi terbaru ini.' },
        { code: 'Q10', dim: 'F. Kepuasan & Kesiapan Pakai', text: 'Saya siap dan merasa nyaman menggunakan modul ini langsung dalam pekerjaan sehari-hari di RSJD.' }
    ];

    var LIKERT_LABELS = [
        { val: 1, short: '1 - STS', label: 'Sangat Tidak Setuju' },
        { val: 2, short: '2 - TS', label: 'Tidak Setuju' },
        { val: 3, short: '3 - N', label: 'Netral' },
        { val: 4, short: '4 - S', label: 'Setuju' },
        { val: 5, short: '5 - SS', label: 'Sangat Setuju' }
    ];

    var SIGNOFF_OPTIONS = [
        { val: 'APPROVED', label: 'Disetujui (Siap Produksi)', badge: 'label-success', desc: 'Seluruh alur utama sesuai kebutuhan pelayanan dan siap dirilis ke produksi.' },
        { val: 'APPROVED_WITH_NOTES', label: 'Disetujui dengan Catatan Minor', badge: 'label-warning', desc: 'Alur utama berjalan baik, ada masukan penyesuaian ringan yang tidak memblokir rilis.' },
        { val: 'REVISION_REQUIRED', label: 'Perlu Revisi (Belum Siap)', badge: 'label-danger', desc: 'Ditemukan ketidaksesuaian alur/bug kritis yang harus diperbaiki sebelum go-live.' }
    ];

    function interpretMean(mean) {
        if (mean >= 4.2) return { text: 'Sangat Baik (Layak Go-Live)', cls: 'label-success', bg: '#dcfce7', color: '#166534' };
        if (mean >= 3.4) return { text: 'Baik (Siap dengan Catatan)', cls: 'label-info', bg: '#dbeafe', color: '#1e40af' };
        if (mean >= 2.6) return { text: 'Cukup (Perlu Penyesuaian)', cls: 'label-warning', bg: '#fef3c7', color: '#92400e' };
        if (mean >= 1.8) return { text: 'Kurang (Perlu Revisi)', cls: 'label-danger', bg: '#fee2e2', color: '#991b1b' };
        return { text: 'Sangat Kurang (Revisi Mayor)', cls: 'label-danger', bg: '#fecaca', color: '#7f1d1d' };
    }

    function computeScores(ratingsObj) {
        var total = 0;
        var answered = 0;
        INDICATORS.forEach(function (ind) {
            var v = Number(ratingsObj[ind.code] || 0);
            if (v >= 1 && v <= 5) {
                total += v;
                answered++;
            }
        });
        var mean = answered > 0 ? (total / answered) : 0;
        var pct = answered > 0 ? Math.round((mean / 5) * 100) : 0;
        return {
            answered: answered,
            totalItems: INDICATORS.length,
            sum: total,
            mean: Number(mean.toFixed(2)),
            pct: pct,
            interp: answered > 0 ? interpretMean(mean) : { text: 'Belum Dinilai', cls: 'label-default', bg: '#f1f5f9', color: '#475569' }
        };
    }

    function getBaseHref() {
        var href = String(global.location.href || '');
        var qIdx = href.indexOf('?');
        if (qIdx !== -1) href = href.substring(0, qIdx);
        var hIdx = href.indexOf('#');
        if (hIdx !== -1) href = href.substring(0, hIdx);
        return href.replace(/[^/]*$/, '');
    }

    function buildSummaryText(rec) {
        var whoLabel = (rec.tester || '-') + (rec.tester_unit ? (' [' + rec.tester_unit + ']') : '');
        var lines = [
            '=== BERITA ACARA EVALUASI UAT SIMRS RSJD LAMPUNG ===',
            'Modul       : ' + (rec.modul || '-'),
            'Waktu       : ' + (rec.created_at || '-'),
            'Nama Penguji: ' + whoLabel,
            'Akun Uji    : ' + (rec.account_label || '-') + ' | Role: ' + (rec.role_name || '-') + ' [' + (rec.layout_mode || '-') + ']',
            'Skor Rata2  : ' + rec.mean_score + ' / 5.00 (' + rec.pct_score + '%) — ' + rec.readiness_label,
            'Sign-Off    : ' + rec.signoff_label,
            'Fokus       : ' + (rec.kategori_fokus || 'Umum'),
            '----------------------------------------------------',
            'Rincian Skor Likert (Q1-Q10): ' + INDICATORS.map(function (i) { return i.code + '=' + (rec.ratings[i.code] || '-'); }).join(', '),
            '1. Hal Sudah Baik : ' + (rec.komentar_baik || '-'),
            '2. Kendala / Bug  : ' + (rec.komentar_kendala || '-'),
            '3. Saran Perbaikan: ' + (rec.komentar_saran || '-'),
            '===================================================='
        ];
        return lines.join('\n');
    }

    var SimrsUatEvaluationForm = {
        _opts: {},
        _ratings: {},

        init: function (opts) {
            this._opts = opts || {};
        },

        _captureCurrentDraft: function () {
            var $ = global.jQuery;
            var cfg = this._opts || {};
            var savedList = (typeof cfg.getEvaluations === 'function') ? (cfg.getEvaluations() || []) : [];
            var latestSaved = savedList.length ? savedList[0] : null;
            var draftRatings = Object.keys(this._ratings || {}).length ? this._ratings : (latestSaved ? (latestSaved.ratings || {}) : {});
            var signVal = $('input[name="uatSignoffDecision"]:checked').val() || (latestSaved ? latestSaved.signoff_decision : '');
            var signMeta = SIGNOFF_OPTIONS.find(function (s) { return s.val === signVal; }) || null;
            return {
                tester: $.trim($('#evalNamaPengujiInput').val()) || (latestSaved ? (latestSaved.tester_name || latestSaved.tester) : ''),
                testerUnit: $.trim($('#evalUnitPengujiInput').val()) || (latestSaved ? (latestSaved.tester_unit || '') : ''),
                ratings: draftRatings,
                scores: computeScores(draftRatings),
                signVal: signVal,
                signLabel: signMeta ? signMeta.label : '',
                kategoriFokus: $('#evalKategoriFokus').val() || (latestSaved ? latestSaved.kategori_fokus : ''),
                baik: $.trim($('#evalKomentarBaik').val()) || (latestSaved ? (latestSaved.komentar_baik || '') : ''),
                kendala: $.trim($('#evalKomentarKendala').val()) || (latestSaved ? (latestSaved.komentar_kendala || '') : ''),
                saran: $.trim($('#evalKomentarSaran').val()) || (latestSaved ? (latestSaved.komentar_saran || '') : '')
            };
        },

        _buildPrintableDocumentHtml: function (fillMode, forWord) {
            var cfg = this._opts || {};
            var isBlank = (fillMode === 'kosong');
            var scenarios = (typeof cfg.getScenarios === 'function') ? (cfg.getScenarios() || []) : [];
            var chkMap = (typeof cfg.getChecklistMap === 'function') ? (cfg.getChecklistMap() || {}) : {};
            var tester = (typeof cfg.getTesterName === 'function') ? cfg.getTesterName() : '';
            var testerUnit = (typeof cfg.getTesterUnit === 'function') ? cfg.getTesterUnit() : '';
            var acctInfo = (typeof cfg.getAccountSummary === 'function') ? cfg.getAccountSummary() : {};
            var modulName = (typeof cfg.getModuleName === 'function') ? cfg.getModuleName() : 'SIMRS UAT';
            var draft = isBlank ? { tester: '', testerUnit: '', ratings: {}, scores: computeScores({}), signVal: '', signLabel: '', baik: '', kendala: '', saran: '' } : this._captureCurrentDraft();

            var baseHref = getBaseHref();
            var now = new Date();
            var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
            var stampStr = pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ' WIB';

            var chkRowsHtml = scenarios.map(function (sc, idx) {
                var rawRec = chkMap[sc.id];
                var rec = (rawRec && typeof rawRec === 'object') ? rawRec : { status: String(rawRec || 'belum'), note: '' };
                var st = isBlank ? 'belum' : (rec.status || 'belum');
                var passBox = (!isBlank && st === 'lulus') ? '&#9745;' : '&#9744;';
                var failBox = (!isBlank && st === 'kendala') ? '&#9745;' : '&#9744;';
                var noteCell = isBlank ? '<span style="color:#94a3b8;">........................................................</span>' : esc(rec.note || '-');
                var langkahHtml = sc.langkah
                    ? '<div style="margin-top:3px; color:#1e293b;"><strong>Cara Mencoba:</strong><br>' + formatStepsHtml(sc.langkah) + '</div>'
                    : (sc.target || sc.expected ? '<div style="margin-top:3px; color:#334155;">' + formatStepsHtml(sc.target || sc.expected) + '</div>' : '');
                var okIndHtml = sc.indikator_berhasil
                    ? '<div style="margin-top:3px; color:#166534; font-size:8pt;"><strong>&#10004; Tanda Berhasil:</strong> ' + esc(sc.indikator_berhasil) + '</div>'
                    : '';
                var failIndHtml = sc.indikator_gagal
                    ? '<div style="margin-top:2px; color:#991b1b; font-size:8pt;"><strong>&#10008; Tanda Gagal:</strong> ' + esc(sc.indikator_gagal) + '</div>'
                    : '';
                return '<tr>'
                    + '<td style="text-align:center;">' + (idx + 1) + '</td>'
                    + '<td><strong>' + esc(sc.id) + '</strong><br><span style="font-size:8pt; color:#475569;">' + esc(sc.kat || sc.group || '-') + '</span></td>'
                    + '<td><strong>' + esc(sc.judul || sc.title || '-') + '</strong>' + langkahHtml + okIndHtml + failIndHtml + '</td>'
                    + '<td style="white-space:nowrap;">' + passBox + ' Berhasil<br>' + failBox + ' Ada Kendala</td>'
                    + '<td>' + noteCell + '</td>'
                    + '</tr>';
            }).join('');

            var likertRowsHtml = INDICATORS.map(function (ind, idx) {
                var chosen = isBlank ? 0 : Number((draft.ratings || {})[ind.code] || 0);
                var boxes = [1, 2, 3, 4, 5].map(function (v) {
                    var sym = (chosen === v) ? '&#9745;' : '&#9744;';
                    return '<span style="margin-right:8px; white-space:nowrap;">' + sym + ' ' + v + '</span>';
                }).join('');
                return '<tr>'
                    + '<td style="text-align:center;">' + (idx + 1) + '</td>'
                    + '<td><div style="font-size:8pt; color:#475569; font-weight:bold;">' + esc(ind.dim) + '</div><div>' + esc(ind.text) + '</div></td>'
                    + '<td style="text-align:center; white-space:nowrap;">' + boxes + '</td>'
                    + '<td style="text-align:center; font-weight:bold;">' + (chosen > 0 ? chosen : '......') + '</td>'
                    + '</tr>';
            }).join('');

            var signLine = SIGNOFF_OPTIONS.map(function (opt) {
                var chk = (!isBlank && draft.signVal === opt.val) ? '&#9745;' : '&#9744;';
                return '<span style="margin-right:16px; display:inline-block;">' + chk + ' <strong>' + esc(opt.label) + '</strong></span>';
            }).join('');

            var blankRuled = '<div style="height:44px; border-bottom:1px dotted #94a3b8; margin-bottom:6px;"></div><div style="height:22px; border-bottom:1px dotted #94a3b8;"></div>';
            var doneChkCount = isBlank ? 0 : scenarios.filter(function (s) { return chkMap[s.id] && chkMap[s.id].status === 'lulus'; }).length;

            var logoLeft = '<img src="' + esc(baseHref + 'assets/Lampung_logo.png') + '" width="54" alt="Lampung">';
            var logoRight = '<img src="' + esc(baseHref + 'assets/logo_RSJ_Baru.png') + '" width="54" alt="RSJD">';

            var docTitle = 'Form Evaluasi UAT - ' + modulName + ' (' + (isBlank ? 'Blanko Kosong' : 'Terisi') + ')';
            var wordAttrs = forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"' : '';

            return '<!DOCTYPE html><html lang="id"' + wordAttrs + '><head><meta charset="utf-8">'
                + '<title>' + esc(docTitle) + '</title>'
                + '<base href="' + esc(baseHref) + '">'
                + '<style>'
                + '@page { size: A4 portrait; margin: 12mm; }'
                + '*{box-sizing:border-box;} body{font-family:Arial,Helvetica,sans-serif; font-size:9.5pt; line-height:1.3; color:#0f172a; margin:0; padding:' + (forWord ? '0' : '14px') + '; background:' + (forWord ? '#fff' : '#e2e8f0') + ';}'
                + '.sheet{max-width:920px; margin:0 auto; background:#fff; padding:18px 22px; border-radius:4px;}'
                + '.print-toolbar{background:#0f172a; color:#fff; padding:8px 14px; margin:0 auto 12px; max-width:920px; border-radius:5px; display:flex; justify-content:space-between; align-items:center;}'
                + '.print-toolbar button{border:none; padding:6px 12px; border-radius:4px; font-weight:bold; cursor:pointer; color:#fff; font-size:12px;}'
                + 'table.grid{width:100%; border-collapse:collapse; margin-top:6px; margin-bottom:14px;}'
                + 'table.grid th, table.grid td{border:1px solid #334155; padding:4px 6px; vertical-align:top; font-size:8.8pt;}'
                + 'table.grid th{background:#f1f5f9; font-weight:bold; text-align:left;}'
                + 'table.kop{width:100%; border-collapse:collapse; margin-bottom:8px;} table.kop td{border:none; vertical-align:middle;}'
                + '.kop-line{border-top:3px solid #000; border-bottom:1px solid #000; height:4px; margin:6px 0 10px;}'
                + '.sec-hdr{background:#0f172a; color:#fff; padding:5px 9px; font-weight:bold; font-size:10pt; margin:12px 0 6px;}'
                + '@media print{body{background:#fff; padding:0;} .sheet{padding:0; max-width:100%;} .no-print{display:none !important;}}'
                + '</style></head><body>'
                + (forWord ? '' : '<div class="print-toolbar no-print"><span><strong>' + esc(docTitle) + '</strong> &bull; ' + esc(stampStr) + '</span><div style="display:flex; gap:6px;"><button style="background:#16a34a;" onclick="window.print()">Cetak / Simpan PDF</button><button style="background:#475569;" onclick="window.close()">Tutup</button></div></div>')
                + '<div class="sheet" id="uatPrintableRoot">'
                + '  <table class="kop"><tr>'
                + '    <td width="12%" style="text-align:center;">' + logoLeft + '</td>'
                + '    <td width="76%" style="text-align:center;">'
                + '      <div style="font-size:11pt; font-weight:bold;">PEMERINTAH PROVINSI LAMPUNG</div>'
                + '      <div style="font-size:13pt; font-weight:bold;">RUMAH SAKIT JIWA DAERAH</div>'
                + '      <div style="font-size:9.5pt; font-weight:bold;">FORMULIR EVALUASI UAT (USER ACCEPTANCE TESTING)</div>'
                + '      <div style="font-size:8pt; color:#334155;">Jl. Raya Gedong Tataan Km. 13 Telp. (0721) 271170 &mdash; Bandar Lampung</div>'
                + '    </td>'
                + '    <td width="12%" style="text-align:center;">' + logoRight + '</td>'
                + '  </tr></table>'
                + '  <div class="kop-line"></div>'
                + '  <table class="grid">'
                + '    <tr><th width="20%">Modul Diuji</th><td width="30%"><strong>' + esc(modulName) + '</strong></td><th width="20%">Tanggal Uji</th><td width="30%">' + (isBlank ? '_____ / _____ / 20____' : esc(stampStr)) + '</td></tr>'
                + '    <tr><th>Nama Penguji</th><td>' + (isBlank ? '................................................' : esc((draft.tester || tester || '-') + ((draft.testerUnit || testerUnit) ? (' (' + (draft.testerUnit || testerUnit) + ')') : ''))) + '</td><th>Akun Simulasi Diuji</th><td>' + (isBlank ? '................................................' : esc(acctInfo.accountLabel || '-')) + '</td></tr>'
                + '    <tr><th>Peran &amp; Tampilan</th><td>' + (isBlank ? '................................................' : esc((acctInfo.roleName || '-') + ' [' + (acctInfo.layoutMode || '-') + ']')) + '</td><th>Jenis Formulir</th><td><strong>' + (isBlank ? 'FORM KOSONG (MANUAL)' : 'FORM TERISI (Berhasil: ' + doneChkCount + '/' + scenarios.length + ')') + '</strong></td></tr>'
                + '  </table>'

                + '  <div class="sec-hdr">BAGIAN 1. DAFTAR FUNGSI MODUL YANG DICOBA (' + scenarios.length + ' FUNGSI)</div>'
                + '  <table class="grid">'
                + '    <thead><tr><th width="4%">No</th><th width="16%">Kode &amp; Kelompok</th><th width="42%">Arahan Pengerjaan &amp; Tanda Berhasil / Gagal</th><th width="14%">Hasil Uji</th><th width="24%">Catatan / Temuan</th></tr></thead>'
                + '    <tbody>' + chkRowsHtml + '</tbody>'
                + '  </table>'

                + '  <div class="sec-hdr">BAGIAN 2. PENILAIAN KEMUDAHAN &amp; KELAYAKAN (SKALA 1–5)</div>'
                + '  <div style="font-size:8.5pt; margin-bottom:4px;">Skala: <strong>1 = STS</strong> (Sangat Tidak Setuju), <strong>2 = TS</strong> (Tidak Setuju), <strong>3 = N</strong> (Netral), <strong>4 = S</strong> (Setuju), <strong>5 = SS</strong> (Sangat Setuju).</div>'
                + '  <table class="grid">'
                + '    <thead><tr><th width="4%">No</th><th width="56%">Dimensi &amp; Pernyataan</th><th width="32%">Pilihan Skala (1–5)</th><th width="8%">Skor</th></tr></thead>'
                + '    <tbody>' + likertRowsHtml + '</tbody>'
                + '    <tfoot><tr><th colspan="2" style="text-align:right;">Skor Rata-rata &amp; Kategori Kelayakan</th><th colspan="2" style="text-align:center;">' + (isBlank ? '....... / 5.00' : esc(draft.scores.mean.toFixed(2) + ' / 5.00 (' + draft.scores.pct + '%) — ' + draft.scores.interp.text)) + '</th></tr></tfoot>'
                + '  </table>'

                + '  <div class="sec-hdr">BAGIAN 3. KEPUTUSAN SIGN-OFF &amp; MASUKAN / KOMENTAR PENGUJI</div>'
                + '  <table class="grid">'
                + '    <tr><th width="26%">Keputusan Sign-Off</th><td>' + signLine + '</td></tr>'
                + '    <tr><th>Hal yang Sudah Baik / Memudahkan</th><td>' + (isBlank ? blankRuled : esc(draft.baik || '-')) + '</td></tr>'
                + '    <tr><th>Kendala / Bug / Ketidaksesuaian</th><td>' + (isBlank ? blankRuled : esc(draft.kendala || '-')) + '</td></tr>'
                + '    <tr><th>Saran Perbaikan &amp; Komentar Tambahan</th><td>' + (isBlank ? blankRuled : esc(draft.saran || '-')) + '</td></tr>'
                + '  </table>'

                + '  <table style="width:100%; border-collapse:collapse; margin-top:16px;">'
                + '    <tr>'
                + '      <td width="50%" style="text-align:center; font-size:9pt;">Mengetahui,<br>Tim IT / Developer SIMRS RSJD<br><br><br><br><u><strong>( Rakhmat Dedi G / Tim IT )</strong></u></td>'
                + '      <td width="50%" style="text-align:center; font-size:9pt;">Bandar Lampung, ' + (isBlank ? '.................... 20....' : esc(stampStr.split(' ')[0])) + '<br>Penguji / User Ruangan<br><br><br><br><u><strong>( ' + (isBlank ? '........................................' : esc(draft.tester || tester)) + ' )</strong></u></td>'
                + '    </tr>'
                + '  </table>'
                + '</div></body></html>';
        },

        _openPrintOrFallback: function (html, title) {
            var $ = global.jQuery;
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
            if (!$) return false;
            var modal = document.getElementById('modalPrintPreviewFallback');
            if (!modal) {
                $('body').append(
                    '<div class="modal fade" id="modalPrintPreviewFallback" tabindex="-1" role="dialog" aria-hidden="true">'
                    + '<div class="modal-dialog modal-lg" style="width:96%; max-width:1100px;">'
                    + '  <div class="modal-content">'
                    + '    <div class="modal-header" style="background:#0f172a; color:#fff;">'
                    + '      <button type="button" class="close" data-dismiss="modal" style="color:#fff; opacity:1;"><span>&times;</span></button>'
                    + '      <h4 class="modal-title" id="modalPrintPreviewTitle"><i class="fa fa-print"></i> Pratinjau Cetak Form UAT</h4>'
                    + '    </div>'
                    + '    <div class="modal-body" style="padding:0; background:#cbd5e1;">'
                    + '      <iframe id="iframePrintPreviewFallback" title="Pratinjau Cetak" style="width:100%; height:76vh; border:none; display:block;"></iframe>'
                    + '    </div>'
                    + '    <div class="modal-footer" style="background:#f8fafc;">'
                    + '      <button type="button" class="btn btn-success" id="btnPrintFromModalFallback"><i class="fa fa-print"></i> Cetak / Simpan PDF</button>'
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
            $('#modalPrintPreviewTitle').html('<i class="fa fa-print"></i> ' + esc(title || 'Pratinjau Cetak'));
            var iframe = document.getElementById('iframePrintPreviewFallback');
            if (iframe) iframe.srcdoc = html;
            $('#modalPrintPreviewFallback').modal('show');
            return true;
        },

        renderPage: function ($container, opts) {
            var $ = global.jQuery;
            if (!$ || !$container || !$container.length) return;
            var cfg = opts || this._opts || {};
            this._opts = cfg;

            var rawTester = (typeof cfg.getTesterName === 'function') ? String(cfg.getTesterName() || '').trim() : '';
            var rawUnit = (typeof cfg.getTesterUnit === 'function') ? String(cfg.getTesterUnit() || '').trim() : '';
            var storedId = (global.SimrsUatClient && typeof global.SimrsUatClient.readTesterIdentity === 'function')
                ? global.SimrsUatClient.readTesterIdentity()
                : { name: '', unit: '' };
            var isGenericName = !rawTester || /^(Tim MPP|Penguji UAT|Penguji RSJ)$/i.test(rawTester);
            var effectiveTester = (!isGenericName ? rawTester : '') || storedId.name || '';
            var effectiveUnit = rawUnit || storedId.unit || '';
            var acctInfo = (typeof cfg.getAccountSummary === 'function') ? cfg.getAccountSummary() : {};
            var isOnlineMode = (typeof cfg.isOnlineMode === 'function') ? Boolean(cfg.isOnlineMode()) : !/^(localhost|127\.0\.0\.1)$/i.test(String(global.location.hostname || ''));
            var tester = effectiveTester || (acctInfo.accountLabel || 'Penguji UAT');
            var kodeUji = isOnlineMode ? '' : ((typeof cfg.getKodeUji === 'function') ? cfg.getKodeUji() : '-');
            var modulName = (typeof cfg.getModuleName === 'function') ? cfg.getModuleName() : 'SIMRS UAT';
            var savedList = (typeof cfg.getEvaluations === 'function') ? (cfg.getEvaluations() || []) : [];
            var scenarios = (typeof cfg.getScenarios === 'function') ? (cfg.getScenarios() || []) : [];
            var chkMap = (typeof cfg.getChecklistMap === 'function') ? (cfg.getChecklistMap() || {}) : {};
            var pendingOutbox = (global.SimrsUatClient && typeof global.SimrsUatClient.getUatCloudOutboxCount === 'function')
                ? global.SimrsUatClient.getUatCloudOutboxCount() : 0;

            this._ratings = {};
            var self = this;

            // --- BAGIAN 1: CHECKLIST SKENARIO UAT ---
            var chkDone = scenarios.filter(function (s) { return chkMap[s.id] && chkMap[s.id].status === 'lulus'; }).length;
            var chkPct = scenarios.length ? Math.round((chkDone / scenarios.length) * 100) : 0;
            var catList = [];
            scenarios.forEach(function (s) { if (catList.indexOf(s.kat) === -1) catList.push(s.kat); });

            var scenRowsHtml = scenarios.map(function (sc) {
                var rec = chkMap[sc.id] || { status: 'belum', note: '' };
                var langkahHtml = sc.langkah
                    ? '<div style="margin-top:4px; color:#1e293b; line-height:1.45;"><strong>Arahan Pengerjaan:</strong><br>' + formatStepsHtml(sc.langkah) + '</div>'
                    : (sc.target || sc.expected ? '<div style="margin-top:3px; color:#475569;">' + formatStepsHtml(sc.target || sc.expected) + '</div>' : '');
                var okIndHtml = sc.indikator_berhasil
                    ? '<div style="margin-top:5px; font-size:11.5px; color:#166534; background:#f0fdf4; border-left:3px solid #16a34a; padding:4px 8px; border-radius:3px;"><strong><i class="fa fa-check-circle"></i> Indikator Berhasil:</strong> ' + esc(sc.indikator_berhasil) + '</div>'
                    : '';
                var failIndHtml = sc.indikator_gagal
                    ? '<div style="margin-top:4px; font-size:11.5px; color:#991b1b; background:#fef2f2; border-left:3px solid #dc2626; padding:4px 8px; border-radius:3px;"><strong><i class="fa fa-times-circle"></i> Indikator Gagal:</strong> ' + esc(sc.indikator_gagal) + '</div>'
                    : '';
                return '<tr data-kat="' + esc(sc.kat || sc.group || '') + '">'
                    + '<td><strong>' + esc(sc.id) + '</strong><br><small class="text-muted">' + esc(sc.kat || sc.group || '-') + '</small></td>'
                    + '<td><div style="font-size:13px; font-weight:700; color:#0f172a;">' + esc(sc.judul || sc.title || '-') + '</div>' + langkahHtml + okIndHtml + failIndHtml + '</td>'
                    + '<td><select class="form-control input-sm js-uat-scen-status" data-id="' + esc(sc.id) + '">'
                    + '  <option value="belum" ' + (rec.status === 'belum' ? 'selected' : '') + '>Belum Dicoba</option>'
                    + '  <option value="lulus" ' + (rec.status === 'lulus' ? 'selected' : '') + '>Berhasil</option>'
                    + '  <option value="kendala" ' + (rec.status === 'kendala' ? 'selected' : '') + '>Ada Kendala</option>'
                    + '</select></td>'
                    + '<td><input type="text" class="form-control input-sm js-uat-scen-note" data-id="' + esc(sc.id) + '" value="' + esc(rec.note || '') + '" placeholder="Tulis kendala/catatan jika ada..."></td>'
                    + '</tr>';
            }).join('');

            // --- BAGIAN 2: KUESIONER PENILAIAN LIKERT 1-5 ---
            var matrixRows = INDICATORS.map(function (ind, idx) {
                var btnsHtml = LIKERT_LABELS.map(function (lk) {
                    return '<button type="button" class="btn btn-default btn-xs uat-likert-pill" data-code="' + ind.code + '" data-val="' + lk.val + '" title="' + esc(lk.label) + '">'
                        + esc(lk.short) + '</button>';
                }).join('');

                return '<tr>'
                    + '<td style="width:45px; text-align:center; font-weight:bold;">' + (idx + 1) + '</td>'
                    + '<td><div style="font-size:11px; color:#64748b; font-weight:700;">' + esc(ind.dim) + '</div>'
                    + '<div style="font-size:13px; color:#0f172a;">' + esc(ind.text) + '</div></td>'
                    + '<td style="width:340px; vertical-align:middle;"><div class="uat-likert-group">' + btnsHtml + '</div></td>'
                    + '</tr>';
            }).join('');

            var signoffHtml = SIGNOFF_OPTIONS.map(function (opt, idx) {
                return '<div class="col-md-4"><label class="uat-signoff-card ' + (idx === 0 ? 'selected' : '') + '">'
                    + '<input type="radio" name="uatSignoffDecision" value="' + esc(opt.val) + '" ' + (idx === 0 ? 'checked' : '') + ' style="margin-right:6px;">'
                    + '<strong>' + esc(opt.label) + '</strong>'
                    + '<div style="font-size:11.5px; color:#475569; margin-top:4px; font-weight:normal;">' + esc(opt.desc) + '</div>'
                    + '</label></div>';
            }).join('');

            var collectiveMean = 0;
            if (savedList.length > 0) {
                var sumMean = savedList.reduce(function (acc, r) { return acc + Number(r.mean_score || 0); }, 0);
                collectiveMean = Number((sumMean / savedList.length).toFixed(2));
            }
            var collInterp = savedList.length ? interpretMean(collectiveMean) : null;

            var histHtml = savedList.length ? savedList.map(function (rec, i) {
                var signMeta = SIGNOFF_OPTIONS.find(function (s) { return s.val === rec.signoff_decision; }) || SIGNOFF_OPTIONS[0];
                var rInterp = interpretMean(Number(rec.mean_score || 0));
                return '<div class="box box-solid" style="border:1px solid #cbd5e1; border-left:4px solid #0284c7; margin-bottom:12px;">'
                    + '<div class="box-header with-border" style="background:#f8fafc; padding:8px 14px;">'
                    + '  <span style="font-weight:700; color:#0f172a;">#' + (savedList.length - i) + ' &bull; ' + esc(rec.account_label || rec.tester) + '</span> '
                    + '  <span class="label ' + signMeta.badge + '" style="margin-left:6px;">' + esc(rec.signoff_label) + '</span> '
                    + '  <span class="label ' + rInterp.cls + '" style="margin-left:4px;">Skor: ' + esc(rec.mean_score) + ' / 5.00 (' + esc(rec.pct_score) + '%)</span>'
                    + '  <span class="pull-right text-muted" style="font-size:11.5px;"><i class="fa fa-clock-o"></i> ' + esc(rec.created_at) + '</span>'
                    + '</div>'
                    + '<div class="box-body" style="padding:10px 14px; font-size:12.5px;">'
                    + '  <div style="margin-bottom:6px; color:#475569;"><strong>Penguji:</strong> ' + esc((rec.tester_name || rec.tester || '-') + (rec.tester_unit ? (' (' + rec.tester_unit + ')') : '')) + ' &bull; <strong>Role/Layout:</strong> ' + esc(rec.role_name) + ' (<code>' + esc(rec.layout_mode) + '</code>) &bull; <strong>Fokus:</strong> ' + esc(rec.kategori_fokus || 'Umum') + '</div>'
                    + '  <div class="row">'
                    + '    <div class="col-md-4"><div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-thumbs-up text-green"></i> Yang Sudah Baik:</strong><br>' + esc(rec.komentar_baik || '-') + '</div></div>'
                    + '    <div class="col-md-4"><div style="background:#fef2f2; border:1px solid #fecaca; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-bug text-red"></i> Kendala / Bug:</strong><br>' + esc(rec.komentar_kendala || '-') + '</div></div>'
                    + '    <div class="col-md-4"><div style="background:#eff6ff; border:1px solid #bfdbfe; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-lightbulb-o text-blue"></i> Saran &amp; Komentar:</strong><br>' + esc(rec.komentar_saran || '-') + '</div></div>'
                    + '  </div>'
                    + '  <div style="margin-top:8px; text-align:right;">'
                    + '    <button type="button" class="btn btn-xs btn-default js-copy-eval-item" data-id="' + esc(rec.id_eval) + '"><i class="fa fa-copy"></i> Salin Berita Acara</button>'
                    + '  </div>'
                    + '</div></div>';
            }).join('') : '<div class="callout callout-info" style="margin-bottom:0;"><h4>Belum Ada Penilaian UAT Tersimpan</h4><p>Lengkapi Checklist di Bagian 1, lalu beri skor &amp; komentar pada Bagian 2–3.</p></div>';

            var html = '<div class="content-wrapper">'
                + '<section class="content-header">'
                + '  <h1>Evaluasi UAT <small>Pengujian Fitur &amp; Masukan Pengguna &mdash; ' + esc(modulName) + '</small></h1>'
                + '  <ol class="breadcrumb"><li><a href="#" class="js-nav-action" data-nav="' + esc(cfg.homeNav || 'mpp_dashboard') + '"><i class="fa fa-dashboard"></i> Home</a></li><li class="active">Evaluasi UAT</li></ol>'
                + '</section>'
                + '<section class="content">'

                + (pendingOutbox > 0
                    ? '<div class="alert alert-warning" id="uatOutboxBanner" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">'
                      + '<div><i class="fa fa-cloud-upload"></i> Terdapat <strong>' + pendingOutbox + ' data UAT</strong> di antrean lokal yang belum terkirim ke server cloud.</div>'
                      + '<button type="button" id="btnUatRetryOutbox" class="btn btn-warning btn-sm"><i class="fa fa-refresh"></i> Kirim Ulang ke Server</button>'
                      + '</div>'
                    : '')

                // Toolbar Unduh & Cetak Form (Kondisi Kosong vs Terisi -> PDF / Word / Print Langsung)
                + '<div class="box box-solid" style="border-top:3px solid #0f172a;">'
                + '  <div class="box-body" style="background:#f8fafc; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">'
                + '    <div>'
                + '      <strong><i class="fa fa-download text-primary"></i> Unduh / Cetak Formulir Evaluasi UAT:</strong><br>'
                + '      <label class="radio-inline" style="margin-top:4px;"><input type="radio" name="uatExportFillMode" value="terisi" checked> <strong>Kondisi Terisi</strong> (Memuat jawaban saat ini)</label>'
                + '      <label class="radio-inline" style="margin-top:4px;"><input type="radio" name="uatExportFillMode" value="kosong"> <strong>Kondisi Kosong</strong> (Blanko cetak untuk ditulis tangan)</label>'
                + '    </div>'
                + '    <div style="display:flex; gap:8px; flex-wrap:wrap;">'
                + '      <button type="button" id="btnUatExportPdf" class="btn btn-danger btn-sm"><i class="fa fa-file-pdf-o"></i> Unduh PDF</button>'
                + '      <button type="button" id="btnUatExportWord" class="btn btn-primary btn-sm"><i class="fa fa-file-word-o"></i> Unduh Word (.doc)</button>'
                + '      <button type="button" id="btnUatPrintDirect" class="btn btn-success btn-sm"><i class="fa fa-print"></i> Print Langsung</button>'
                + '      <button type="button" id="btnUatEvalNewTab" class="btn btn-info btn-sm" title="Buka halaman Evaluasi UAT di tab baru agar bisa diisi sambil mencoba simulasi"><i class="fa fa-external-link"></i> Buka di Tab Baru</button>'
                + '      <button type="button" id="btnUatEvalExitTop" class="btn btn-default btn-sm"><i class="fa fa-arrow-left"></i> Keluar / Kembali ke UAT</button>'
                + '    </div>'
                + '  </div>'
                + '</div>'

                // BAGIAN 1: DAFTAR FUNGSI MODUL YANG DICOBA
                + '<div class="box box-success" id="boxBagian1Checklist" style="border-top:3px solid #16a34a;">'
                + '  <div class="box-header with-border">'
                + '    <h3 class="box-title"><i class="fa fa-check-square-o"></i> Bagian 1. Daftar Fungsi yang Dicoba (' + scenarios.length + ' Fungsi)</h3>'
                + '    <div class="box-tools pull-right" style="display:flex; gap:8px; align-items:center;">'
                + '      <select id="fltScenKategori" class="form-control input-sm" style="width:auto; display:inline-block;">'
                + '        <option value="">Semua Kelompok (' + scenarios.length + ')</option>'
                +          catList.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('')
                + '      </select>'
                + '    </div>'
                + '  </div>'
                + '  <div class="box-body">'
                + '    <div style="margin-bottom:10px;">'
                + '      <div id="uatChecklistProgLabel" style="font-weight:700; margin-bottom:4px;">Progres Uji Fungsi: ' + chkDone + ' / ' + scenarios.length + ' Fungsi Berhasil (' + chkPct + '%)</div>'
                + '      <div class="progress progress-sm active" style="margin-bottom:0;"><div id="uatChecklistProgBar" class="progress-bar progress-bar-success progress-bar-striped" style="width:' + chkPct + '%"></div></div>'
                + '    </div>'
                + '    <div class="table-responsive"><table class="table table-bordered table-condensed table-striped" id="tableUnifiedChecklist" style="font-size:12.5px;">'
                + '      <thead><tr class="bg-gray"><th width="14%">Kelompok</th><th width="50%">Fungsi, Arahan Pengerjaan &amp; Tanda Berhasil / Gagal</th><th width="14%">Hasil Uji</th><th width="22%">Catatan Penguji</th></tr></thead>'
                + '      <tbody>' + (scenRowsHtml || '<tr><td colspan="4" class="text-center text-muted">Belum ada daftar fungsi uji.</td></tr>') + '</tbody>'
                + '    </table></div>'
                + '  </div>'
                + '</div>'

                // BAGIAN 2: PENILAIAN KEMUDAHAN & KELAYAKAN (SKALA 1-5)
                + '<div class="row">'
                + '  <div class="col-md-8">'
                + '    <div class="box box-primary" style="border-top:3px solid #2563eb;">'
                + '      <div class="box-header with-border">'
                + '        <h3 class="box-title"><i class="fa fa-star-half-o"></i> Bagian 2. Penilaian Kemudahan &amp; Kelayakan (Skala 1–5)</h3>'
                + '        <div class="box-tools pull-right"><button type="button" class="btn btn-xs btn-info js-fill-all-5" title="Isi cepat nilai 4-5 untuk simulasi">Isi Cepat (4-5)</button></div>'
                + '      </div>'
                + '      <div class="box-body">'
                + '        <div class="alert alert-info" style="padding:9px 12px; font-size:12.5px; margin-bottom:12px;">'
                + '          <i class="fa fa-user-circle"></i> <strong>Penguji Aktif:</strong> <strong>' + esc(effectiveTester || 'Belum diisi') + '</strong>' + (effectiveUnit ? (' (<strong>' + esc(effectiveUnit) + '</strong>)') : '') + ' &bull; Akun Simulasi Diuji: <strong>' + esc(acctInfo.accountLabel || '-') + '</strong> &bull; Role: <strong>' + esc(acctInfo.roleName || '-') + '</strong>'
                + '        </div>'
                + '        <p style="font-size:12px; color:#475569; margin-bottom:10px;"><strong>Skala Likert:</strong> <code>1 = STS</code>, <code>2 = TS</code>, <code>3 = N</code>, <code>4 = S</code>, <code>5 = SS</code>.</p>'
                + '        <div class="table-responsive"><table class="table table-bordered table-hover" id="tableLikertUat">'
                + '          <thead><tr style="background:#f8fafc;"><th>No</th><th>Dimensi &amp; Pernyataan Penilaian</th><th>Skor Pilihan (1–5)</th></tr></thead>'
                + '          <tbody>' + matrixRows + '</tbody>'
                + '        </table></div>'
                + '      </div>'
                + '    </div>'
                + '  </div>'
                + '  <div class="col-md-4">'
                + '    <div class="box box-success" style="border-top:3px solid #00a65a;">'
                + '      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-tachometer"></i> Ringkasan Skor Live</h3></div>'
                + '      <div class="box-body text-center">'
                + '        <div id="uatScoreGaugeBox" class="uat-score-gauge" style="background:#f1f5f9; color:#475569;">'
                + '          <div style="font-size:34px; font-weight:800; line-height:1.1;"><span id="uatScoreMeanVal">0.00</span> <small style="font-size:15px;">/ 5.00</small></div>'
                + '          <div id="uatScorePctVal" style="font-size:13px; font-weight:700; margin-top:4px;">Terjawab: 0 / 10 indikator</div>'
                + '          <div id="uatScoreReadiness" style="margin-top:8px;"><span class="label label-default">Belum Dinilai</span></div>'
                + '        </div>'
                + '        <div style="text-align:left; font-size:11.5px; color:#475569; margin-top:12px; border-top:1px dashed #cbd5e1; padding-top:8px;">'
                + '          <strong>Ambang Kelayakan (Mean Likert):</strong><br>'
                + '          &bull; <code>4.20 - 5.00</code>: Sangat Baik (Layak Go-Live)<br>'
                + '          &bull; <code>3.40 - 4.19</code>: Baik (Siap dengan Catatan)<br>'
                + '          &bull; <code>2.60 - 3.39</code>: Cukup (Perlu Penyesuaian)<br>'
                + '          &bull; <code>&lt; 2.60</code>: Perlu Revisi'
                + '        </div>'
                + '      </div>'
                + '    </div>'
                + '    <div class="box box-warning" style="border-top:3px solid #f59e0b;">'
                + '      <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-bar-chart"></i> Skor Kolektif Penguji (' + savedList.length + ')</h3></div>'
                + '      <div class="box-body">'
                + (savedList.length ? ('<div style="font-size:22px; font-weight:800; color:#0f172a;">' + collectiveMean.toFixed(2) + ' / 5.00 <span class="label ' + collInterp.cls + '" style="font-size:11px; vertical-align:middle;">' + esc(collInterp.text) + '</span></div><p class="text-muted" style="font-size:12px; margin:6px 0 0;">Dihitung otomatis dari ' + savedList.length + ' formulir evaluasi yang tersimpan.</p>') : '<p class="text-muted" style="font-size:12px; margin:0;">Belum ada data penilaian tersimpan.</p>')
                + '      </div>'
                + '    </div>'
                + '  </div>'
                + '</div>'

                // BAGIAN 3: KEPUTUSAN SIGN-OFF & KOLOM KOMENTAR
                + '<form id="formEvaluasiUatLengkap">'
                + '<div class="box box-warning" style="border-top:3px solid #d97706;">'
                + '  <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-pencil-square-o"></i> Bagian 3. Keputusan Sign-Off &amp; Kolom Input Kalimat Komentar</h3></div>'
                + '  <div class="box-body">'
                + '    <div class="form-group"><label>1. Keputusan Sign-Off / Kelayakan UAT <span class="text-danger">*</span></label>'
                + '      <div class="row">' + signoffHtml + '</div>'
                + '    </div>'
                + '    <div class="row">'
                + '      <div class="col-md-4 form-group"><label>2. Kategori Fokus Utama</label>'
                + '        <select id="evalKategoriFokus" class="form-control">'
                + ((Array.isArray(cfg.kategoriFokusOptions) && cfg.kategoriFokusOptions.length)
                    ? cfg.kategoriFokusOptions.map(function (optStr) {
                        return '<option value="' + esc(optStr) + '">' + esc(optStr) + '</option>';
                    }).join('')
                    : '          <option value="Keseluruhan Modul & Alur MPP">Keseluruhan Modul &amp; Alur MPP</option>'
                    + '          <option value="Login, Akun, Role & Menu (Topnav/Sidebar)">Login, Akun, Role &amp; Menu (Topnav/Sidebar)</option>'
                    + '          <option value="Form A (Hal 1 & Hal 2)">Form A (Hal 1 &amp; Hal 2)</option>'
                    + '          <option value="Form B (Pill Editor, Saran AI & Terminasi)">Form B (Pill Editor, Saran AI &amp; Terminasi)</option>'
                    + '          <option value="Operan Lintas Petugas / Ruangan">Operan Lintas Petugas / Ruangan</option>'
                    + '          <option value="Pratinjau Cetak RM. 11 a/b">Pratinjau Cetak RM. 11 a/b</option>'
                    + '          <option value="Bug / Ketidaksesuaian Teknis">Bug / Ketidaksesuaian Teknis</option>')
                + '        </select>'
                + '      </div>'
                + '      <div class="col-md-4 form-group"><label>3. Nama Penguji <span class="text-danger">*</span></label>'
                + '        <input type="text" id="evalNamaPengujiInput" class="form-control" value="' + esc(effectiveTester) + '" required maxlength="120" placeholder="Nama asli / panggilan / inisial Anda">'
                + '      </div>'
                + '      <div class="col-md-4 form-group"><label>4. Unit / Ruangan Kerja <span class="text-danger">*</span></label>'
                + '        <input type="text" id="evalUnitPengujiInput" class="form-control" value="' + esc(effectiveUnit) + '" required maxlength="150" placeholder="Contoh: R. Kutilang / IGD / Farmasi">'
                + '      </div>'
                + '    </div>'
                + '    <div style="font-size:11.5px; color:#475569; margin:-6px 0 12px;"><i class="fa fa-info-circle text-primary"></i> Nama &amp; Unit Penguji mencatat siapa yang memberi penilaian (terpisah dari akun simulasi <strong>' + esc(acctInfo.accountLabel || '-') + '</strong> yang sedang Anda coba).</div>'
                + '    <div class="row">'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-thumbs-up text-green"></i> Hal yang Sudah Baik / Memudahkan</label>'
                + '        <textarea id="evalKomentarBaik" class="form-control" rows="4" placeholder="Tuliskan fitur atau tampilan yang sudah sesuai..."></textarea>'
                + '      </div>'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-bug text-red"></i> Kendala / Bug / Ketidaksesuaian</label>'
                + '        <textarea id="evalKomentarKendala" class="form-control" rows="4" placeholder="Tuliskan bug, istilah kurang pas, atau hambatan..."></textarea>'
                + '      </div>'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-lightbulb-o text-blue"></i> Saran Perbaikan &amp; Komentar Tambahan <span class="text-danger">*</span></label>'
                + '        <textarea id="evalKomentarSaran" class="form-control" rows="4" placeholder="Tuliskan kalimat komentar sebelum implementasi final..."></textarea>'
                + '      </div>'
                + '    </div>'
                + '    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-top:8px; border-top:1px solid #e2e8f0;">'
                + '      <span class="text-muted" style="font-size:12px;"><i class="fa fa-shield"></i> Tersimpan lokal &amp; tercatat pada audit partisipasi UAT (terpisah dari Catatan User Helpdesk produksi).</span>'
                + '      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">'
                + '        <button type="button" id="btnUatEvalCancelBottom" class="btn btn-default btn-lg"><i class="fa fa-times"></i> Batal</button>'
                + '        <button type="submit" id="btnSubmitEvaluasiUat" class="btn btn-primary btn-lg"><i class="fa fa-paper-plane"></i> Simpan &amp; Kirim Penilaian UAT</button>'
                + '      </div>'
                + '    </div>'
                + '  </div>'
                + '</div>'
                + '</form>'

                + '<div class="box box-default">'
                + '  <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-history"></i> Riwayat Penilaian &amp; Komentar UAT Tersimpan (' + savedList.length + ')</h3></div>'
                + '  <div class="box-body">' + histHtml + '</div>'
                + '</div>'
                + '</section></div>';

            $container.html(html);

            $('#btnUatRetryOutbox').on('click', function () {
                var $rb = $(this);
                if (typeof cfg.onRetryOutbox !== 'function') return;
                $rb.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Mengirim...');
                Promise.resolve(cfg.onRetryOutbox()).then(function (r) {
                    $rb.prop('disabled', false).html('<i class="fa fa-refresh"></i> Kirim Ulang ke Server');
                    if (global.Swal) {
                        if (r && r.authExpired) {
                            global.Swal.fire('Token UAT Diperbarui', 'Muat ulang halaman dan masukkan Kode Uji terbaru agar antrean dapat dikirim.', 'warning');
                        } else {
                            global.Swal.fire('Sinkronisasi Antrean', 'Terkirim: ' + ((r && r.sent) || 0) + ' item, tersisa: ' + ((r && r.remaining) || 0) + ' item.', (r && r.remaining === 0) ? 'success' : 'info');
                        }
                    }
                    self.renderPage($container, cfg);
                });
            });

            // Checklist event bindings
            $('#fltScenKategori').on('change', function () {
                var k = $(this).val();
                $('#tableUnifiedChecklist tbody tr').each(function () {
                    var rowK = $(this).data('kat');
                    $(this).toggle(!k || rowK === k);
                });
            });
            $container.off('.uateval').on('change.uateval', '.js-uat-scen-status, .js-uat-scen-note', function () {
                var id = $(this).data('id');
                var st = $container.find('.js-uat-scen-status[data-id="' + id + '"]').val();
                var nt = $container.find('.js-uat-scen-note[data-id="' + id + '"]').val();
                if (typeof cfg.onChecklistChange === 'function') {
                    cfg.onChecklistChange(id, st, nt);
                }
                var curMap = (typeof cfg.getChecklistMap === 'function') ? (cfg.getChecklistMap() || {}) : {};
                var doneCnt = scenarios.filter(function (s) { return curMap[s.id] && curMap[s.id].status === 'lulus'; }).length;
                var pctVal = scenarios.length ? Math.round((doneCnt / scenarios.length) * 100) : 0;
                $('#uatChecklistProgLabel').text('Progres Uji Fungsi: ' + doneCnt + ' / ' + scenarios.length + ' Fungsi Berhasil (' + pctVal + '%)');
                $('#uatChecklistProgBar').css('width', pctVal + '%');
            });

            // Export & Print handlers (Kosong vs Terisi -> PDF / Word / Print Langsung)
            function selectedFillMode() {
                return $('input[name="uatExportFillMode"]:checked').val() || 'terisi';
            }
            var safeMod = String(modulName || 'UAT').replace(/[^a-zA-Z0-9]+/g, '_');

            $('#btnUatPrintDirect').on('click', function () {
                var fm = selectedFillMode();
                var printHtml = self._buildPrintableDocumentHtml(fm, false);
                self._openPrintOrFallback(printHtml, 'Print Form UAT ' + modulName + ' (' + (fm === 'kosong' ? 'Kosong' : 'Terisi') + ')');
            });

            $('#btnUatEvalNewTab').on('click', function () {
                if (typeof cfg.onOpenNewTab === 'function') {
                    cfg.onOpenNewTab();
                    return;
                }
                var u = new URL(global.location.href);
                u.searchParams.set('uat_page', 'uat_evaluation');
                global.open(u.toString(), '_blank');
            });

            $('#btnUatEvalExitTop, #btnUatEvalCancelBottom').on('click', function () {
                if (typeof cfg.onExit === 'function') {
                    cfg.onExit();
                    return;
                }
                var homeNav = cfg.homeNav || 'mpp_dashboard';
                var $navEl = $('.js-nav-action[data-nav="' + homeNav + '"]').first();
                if ($navEl.length) $navEl.trigger('click');
                $('html, body, .wrapper').scrollTop(0);
            });

            $('#btnUatExportWord').on('click', function () {
                var fm = selectedFillMode();
                var wordHtml = self._buildPrintableDocumentHtml(fm, true);
                var blob = new Blob(['\ufeff' + wordHtml], { type: 'application/msword;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = 'Form_UAT_' + safeMod + '_' + (fm === 'kosong' ? 'Kosong' : 'Terisi') + '.doc';
                document.body.appendChild(a);
                a.click();
                setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
            });

            $('#btnUatExportPdf').on('click', function () {
                var fm = selectedFillMode();
                var htmlDoc = self._buildPrintableDocumentHtml(fm, false);
                var filename = 'Form_UAT_' + safeMod + '_' + (fm === 'kosong' ? 'Kosong' : 'Terisi') + '.pdf';
                if (typeof global.html2pdf === 'function') {
                    try {
                        var parser = new DOMParser();
                        var parsed = parser.parseFromString(htmlDoc, 'text/html');
                        var sheetEl = parsed.getElementById('uatPrintableRoot');
                        if (sheetEl) {
                            var host = document.createElement('div');
                            host.style.cssText = 'position:fixed; left:-9999px; top:0; width:820px; background:#fff;';
                            host.appendChild(document.importNode(sheetEl, true));
                            document.body.appendChild(host);
                            global.html2pdf()
                                .set({ margin: 8, filename: filename, image: { type: 'jpeg', quality: 0.96 }, html2canvas: { scale: 1.6, useCORS: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } })
                                .from(host.firstChild)
                                .save()
                                .then(function () { if (host.parentNode) host.parentNode.removeChild(host); })
                                .catch(function () {
                                    if (host.parentNode) host.parentNode.removeChild(host);
                                    self._openPrintOrFallback(htmlDoc, 'Simpan PDF Form UAT (' + (fm === 'kosong' ? 'Kosong' : 'Terisi') + ')');
                                });
                            return;
                        }
                    } catch (e) {}
                }
                self._openPrintOrFallback(htmlDoc, 'Simpan PDF Form UAT (' + (fm === 'kosong' ? 'Kosong' : 'Terisi') + ')');
            });

            function updateScoreBox() {
                var sc = computeScores(self._ratings);
                $('#uatScoreMeanVal').text(sc.mean.toFixed(2));
                $('#uatScorePctVal').text('Terjawab: ' + sc.answered + ' / ' + sc.totalItems + ' indikator (' + sc.pct + '%)');
                $('#uatScoreReadiness').html('<span class="label ' + sc.interp.cls + '" style="font-size:12px; padding:4px 9px;">' + esc(sc.interp.text) + '</span>');
                $('#uatScoreGaugeBox').css({ background: sc.interp.bg, color: sc.interp.color });
            }

            $container.find('.uat-likert-pill').on('click', function () {
                var code = $(this).data('code');
                var val = Number($(this).data('val'));
                self._ratings[code] = val;
                var $grp = $(this).closest('.uat-likert-group');
                $grp.find('.uat-likert-pill').removeClass('btn-primary btn-success btn-warning btn-danger active').addClass('btn-default');
                var btnCls = val >= 4 ? 'btn-success' : (val === 3 ? 'btn-warning' : 'btn-danger');
                $(this).removeClass('btn-default').addClass(btnCls + ' active');
                updateScoreBox();
            });

            $container.find('.js-fill-all-5').on('click', function () {
                INDICATORS.forEach(function (ind, i) {
                    var v = (i % 3 === 0) ? 4 : 5;
                    self._ratings[ind.code] = v;
                    $container.find('.uat-likert-pill[data-code="' + ind.code + '"][data-val="' + v + '"]').trigger('click');
                });
            });

            $container.find('input[name="uatSignoffDecision"]').on('change', function () {
                $container.find('.uat-signoff-card').removeClass('selected');
                $(this).closest('.uat-signoff-card').addClass('selected');
            });

            $container.find('.js-copy-eval-item').on('click', function () {
                var idEval = String($(this).data('id'));
                var rec = savedList.find(function (r) { return String(r.id_eval) === idEval; });
                if (!rec) return;
                var txt = buildSummaryText(rec);
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(txt).then(function () {
                        if (global.Swal) global.Swal.fire({ icon: 'success', title: 'Disalin!', text: 'Berita acara UAT berhasil disalin ke clipboard.', timer: 1400, showConfirmButton: false });
                    });
                }
            });

            $('#formEvaluasiUatLengkap').on('submit', function (e) {
                e.preventDefault();
                var sc = computeScores(self._ratings);
                if (sc.answered < INDICATORS.length) {
                    if (global.Swal) {
                        global.Swal.fire('Skala Belum Lengkap', 'Baru ' + sc.answered + ' dari ' + INDICATORS.length + ' indikator yang diberi skor (1–5). Mohon lengkapi semua indikator.', 'warning');
                    }
                    return;
                }
                var testerNmVal = $.trim($('#evalNamaPengujiInput').val());
                var testerUnVal = $.trim($('#evalUnitPengujiInput').val());
                if (!testerNmVal || !testerUnVal) {
                    if (global.Swal) {
                        global.Swal.fire('Identitas Penguji Belum Lengkap', 'Mohon isi Nama Penguji dan Unit / Ruangan Kerja Anda agar Tim IT tahu dari unit mana masukan ini berasal.', 'warning');
                    }
                    if (!testerNmVal) $('#evalNamaPengujiInput').focus();
                    else $('#evalUnitPengujiInput').focus();
                    return;
                }
                if (global.SimrsUatClient && typeof global.SimrsUatClient.saveTesterIdentity === 'function') {
                    global.SimrsUatClient.saveTesterIdentity(testerNmVal, testerUnVal);
                }
                if (typeof cfg.onTesterIdentityChange === 'function') {
                    cfg.onTesterIdentityChange(testerNmVal, testerUnVal);
                }

                var kBaik = $.trim($('#evalKomentarBaik').val());
                var kKendala = $.trim($('#evalKomentarKendala').val());
                var kSaran = $.trim($('#evalKomentarSaran').val());
                if (!kBaik && !kKendala && !kSaran) {
                    if (global.Swal) {
                        global.Swal.fire('Komentar Masih Kosong', 'Mohon isi minimal satu kalimat komentar (Hal Baik / Kendala / Saran) agar masukan UAT tercatat jelas.', 'warning');
                    }
                    return;
                }

                var signVal = $('input[name="uatSignoffDecision"]:checked').val() || 'APPROVED';
                var signMeta = SIGNOFF_OPTIONS.find(function (s) { return s.val === signVal; }) || SIGNOFF_OPTIONS[0];
                var now = new Date();
                var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
                var stamp = pad2(now.getDate()) + '-' + pad2(now.getMonth() + 1) + '-' + now.getFullYear() + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());

                var record = {
                    id_eval: 'EVAL-' + Date.now(),
                    eval_uid: (global.SimrsUatClient && global.SimrsUatClient.makeEventUid) ? global.SimrsUatClient.makeEventUid('EVAL') : ('EVAL-' + Date.now()),
                    type: 'uat_evaluation',
                    created_at: stamp,
                    tester: testerNmVal,
                    tester_name: testerNmVal,
                    tester_unit: testerUnVal,
                    modul: modulName,
                    account_key: acctInfo.acctKey || '',
                    account_label: acctInfo.accountLabel || '-',
                    role_name: acctInfo.roleName || '-',
                    layout_mode: acctInfo.layoutMode || '-',
                    ratings: JSON.parse(JSON.stringify(self._ratings)),
                    mean_score: sc.mean,
                    pct_score: sc.pct,
                    readiness_label: sc.interp.text,
                    signoff_decision: signVal,
                    signoff_label: signMeta.label,
                    kategori_fokus: $('#evalKategoriFokus').val() || 'Umum',
                    komentar_baik: kBaik,
                    komentar_kendala: kKendala,
                    komentar_saran: kSaran,
                    checklist_snapshot: JSON.parse(JSON.stringify((typeof cfg.getChecklistMap === 'function') ? (cfg.getChecklistMap() || {}) : {}))
                };

                var $submitBtn = $('#btnSubmitEvaluasiUat');
                $submitBtn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Menyimpan &amp; Mengirim...');

                var saveResultPromise = (typeof cfg.onSave === 'function') ? Promise.resolve(cfg.onSave(record)) : Promise.resolve({ ok: true });

                // Fallback legacy Apps Script hanya jika cloudApiUrl tidak dikonfigurasi
                var fbCfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
                if (!fbCfg.cloudApiUrl && fbCfg.appsScriptUrl) {
                    fetch(fbCfg.appsScriptUrl, {
                        method: 'POST',
                        mode: 'no-cors',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify(record)
                    }).catch(function () {});
                }

                saveResultPromise.then(function (cloudRes) {
                    $submitBtn.prop('disabled', false).html('<i class="fa fa-paper-plane"></i> Simpan &amp; Kirim Penilaian UAT');
                    var titleMsg = 'Penilaian UAT Tersimpan!';
                    var iconType = 'success';
                    var extraLine = '';
                    if (cloudRes && cloudRes.cloudSaved) {
                        titleMsg = 'Tersimpan &amp; Terkirim ke Server Cloud!';
                        extraLine = '<br><span style="color:#15803d; font-size:12px;"><i class="fa fa-cloud-upload"></i> Data masuk ke server pusat Tim IT.</span>';
                    } else if (cloudRes && cloudRes.authExpired) {
                        iconType = 'warning';
                        titleMsg = 'Tersimpan Lokal (Sesi UAT Kadaluarsa)';
                        extraLine = '<br><span style="color:#b91c1c; font-size:12px;">Token/Kode Uji telah diperbarui admin. Muat ulang halaman dengan Kode Uji terbaru.</span>';
                    } else if (cloudRes && cloudRes.queued) {
                        iconType = 'info';
                        titleMsg = 'Tersimpan Lokal &amp; Masuk Antrean Kirim';
                        extraLine = '<br><span style="color:#b45309; font-size:12px;">Koneksi cloud sedang sibuk. Gunakan tombol Kirim Ulang saat online.</span>';
                    }
                    if (global.Swal) {
                        global.Swal.fire({
                            icon: iconType,
                            title: titleMsg,
                            html: 'Skor Rata-rata: <b>' + sc.mean.toFixed(2) + ' / 5.00</b> (' + esc(sc.interp.text) + ')<br>Keputusan: <b>' + esc(signMeta.label) + '</b>.' + extraLine,
                            confirmButtonText: 'OK'
                        }).then(function () {
                            self.renderPage($container, cfg);
                        });
                    } else {
                        self.renderPage($container, cfg);
                    }
                });
            });
        }
    };

    global.SimrsUatEvaluationForm = SimrsUatEvaluationForm;
})(window);
