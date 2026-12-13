/**
 * SimrsUatEvaluationForm — Formulir Penilaian & Feedback UAT Terstandar RSJD (ISO/IEC 25010 + EUCS + SUS)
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

    var INDICATORS = [
        { code: 'Q1', dim: 'A. Kesesuaian Fungsional (ISO 25010)', text: 'Fitur modul berjalan sesuai dengan alur kerja klinis dan SOP pelayanan di RSJD.' },
        { code: 'Q2', dim: 'A. Kesesuaian Fungsional (ISO 25010)', text: 'Validasi pengisian data, perubahan status pasien, dan aturan sistem bekerja akurat.' },
        { code: 'Q3', dim: 'B. Kegunaan & Navigasi (SUS)', text: 'Tata letak menu (Topnav Ungu / Sidebar Hijau) serta perpindahan halaman mudah dipahami.' },
        { code: 'Q4', dim: 'B. Kegunaan & Navigasi (SUS)', text: 'Label tombol, form input, dan pesan notifikasi jelas serta memudahkan pekerjaan harian.' },
        { code: 'Q5', dim: 'C. Kualitas Informasi & Cetak (EUCS)', text: 'Informasi pasien, riwayat dokumen, dan operan petugas tersaji lengkap dan tepat.' },
        { code: 'Q6', dim: 'C. Kualitas Informasi & Cetak (EUCS)', text: 'Format pratinjau cetak dokumen resmi rapi dan sesuai kebutuhan berkas RS.' },
        { code: 'Q7', dim: 'D. Kecepatan & Ketepatan Waktu (EUCS)', text: 'Pencarian data, penyimpanan form, dan perpindahan tampilan berlangsung cepat tanpa lambat.' },
        { code: 'Q8', dim: 'E. Keandalan & Stabilitas (ISO 25010)', text: 'Selama simulasi sistem berjalan stabil tanpa error, tampilan rusak, atau data hilang.' },
        { code: 'Q9', dim: 'F. Kepuasan & Kesiapan Adopsi (EUCS)', text: 'Secara keseluruhan saya puas dengan kemudahan penggunaan dan fungsionalitas versi ini.' },
        { code: 'Q10', dim: 'F. Kepuasan & Kesiapan Adopsi (EUCS)', text: 'Saya siap dan yakin menggunakan modul ini secara langsung di lingkungan kerja nyata RSJD.' }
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

    function buildSummaryText(rec) {
        var lines = [
            '=== BERITA ACARA EVALUASI UAT SIMRS RSJD LAMPUNG ===',
            'Modul       : ' + (rec.modul || '-'),
            'Waktu       : ' + (rec.created_at || '-'),
            'Nama Penguji: ' + (rec.tester || '-') + ' (' + (rec.account_label || '-') + ')',
            'Role/Layout : ' + (rec.role_name || '-') + ' [' + (rec.layout_mode || '-') + ']',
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

        renderPage: function ($container, opts) {
            var $ = global.jQuery;
            if (!$ || !$container || !$container.length) return;
            var cfg = opts || this._opts || {};
            this._opts = cfg;

            var tester = (typeof cfg.getTesterName === 'function') ? cfg.getTesterName() : 'Penguji UAT';
            var acctInfo = (typeof cfg.getAccountSummary === 'function') ? cfg.getAccountSummary() : {};
            var kodeUji = (typeof cfg.getKodeUji === 'function') ? cfg.getKodeUji() : '-';
            var modulName = (typeof cfg.getModuleName === 'function') ? cfg.getModuleName() : 'SIMRS UAT';
            var savedList = (typeof cfg.getEvaluations === 'function') ? (cfg.getEvaluations() || []) : [];

            this._ratings = {};
            var self = this;

            // Kelompokkan indikator berdasarkan dimensi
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

            // Hitung rata-rata kolektif jika sudah ada evaluasi tersimpan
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
                    + '  <div style="margin-bottom:6px; color:#475569;"><strong>Penguji:</strong> ' + esc(rec.tester) + ' &bull; <strong>Role/Layout:</strong> ' + esc(rec.role_name) + ' (<code>' + esc(rec.layout_mode) + '</code>) &bull; <strong>Fokus:</strong> ' + esc(rec.kategori_fokus || 'Umum') + '</div>'
                    + '  <div class="row">'
                    + '    <div class="col-md-4"><div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-thumbs-up text-green"></i> Yang Sudah Baik:</strong><br>' + esc(rec.komentar_baik || '-') + '</div></div>'
                    + '    <div class="col-md-4"><div style="background:#fef2f2; border:1px solid #fecaca; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-bug text-red"></i> Kendala / Bug:</strong><br>' + esc(rec.komentar_kendala || '-') + '</div></div>'
                    + '    <div class="col-md-4"><div style="background:#eff6ff; border:1px solid #bfdbfe; padding:7px 9px; border-radius:4px;"><strong><i class="fa fa-lightbulb-o text-blue"></i> Saran &amp; Komentar:</strong><br>' + esc(rec.komentar_saran || '-') + '</div></div>'
                    + '  </div>'
                    + '  <div style="margin-top:8px; text-align:right;">'
                    + '    <button type="button" class="btn btn-xs btn-default js-copy-eval-item" data-id="' + esc(rec.id_eval) + '"><i class="fa fa-copy"></i> Salin Berita Acara</button>'
                    + '  </div>'
                    + '</div></div>';
            }).join('') : '<div class="callout callout-info" style="margin-bottom:0;"><h4>Belum Ada Penilaian UAT Tersimpan</h4><p>Silakan lengkapi skala Likert 1–5 dan kalimat komentar pada formulir di atas setelah mencoba seluruh alur simulasi.</p></div>';

            var html = '<div class="content-wrapper">'
                + '<section class="content-header">'
                + '  <h1>Evaluasi &amp; Feedback UAT <small>Standar Penilaian ISO/IEC 25010 &bull; EUCS &bull; SUS (Skala Likert 1–5)</small></h1>'
                + '  <ol class="breadcrumb"><li><a href="#" class="js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-dashboard"></i> Home</a></li><li class="active">Evaluasi &amp; Feedback UAT</li></ol>'
                + '</section>'
                + '<section class="content">'
                + '<div class="row">'
                + '  <div class="col-md-8">'
                + '    <div class="box box-primary" style="border-top:3px solid #2563eb;">'
                + '      <div class="box-header with-border">'
                + '        <h3 class="box-title"><i class="fa fa-star-half-o"></i> Kuesioner Penilaian Kualitas &amp; Kepuasan Pengguna</h3>'
                + '        <div class="box-tools pull-right"><button type="button" class="btn btn-xs btn-info js-fill-all-5" title="Isi cepat nilai 5 untuk pengujian">Isi Cepat (4-5)</button></div>'
                + '      </div>'
                + '      <div class="box-body">'
                + '        <div class="alert alert-info" style="padding:9px 12px; font-size:12.5px; margin-bottom:14px;">'
                + '          <i class="fa fa-info-circle"></i> <strong>Identitas Penilai Aktif:</strong> Penguji <strong>' + esc(tester) + '</strong> &bull; Akun SIMRS: <strong>' + esc(acctInfo.accountLabel || '-') + '</strong> &bull; Role: <strong>' + esc(acctInfo.roleName || '-') + '</strong> (Layout: <code>' + esc(acctInfo.layoutMode || '-') + '</code>) &bull; Modul: <strong>' + esc(modulName) + '</strong>'
                + '        </div>'
                + '        <p style="font-size:12px; color:#475569; margin-bottom:10px;"><strong>Keterangan Skala Likert:</strong> <code>1 = STS</code> (Sangat Tidak Setuju), <code>2 = TS</code> (Tidak Setuju), <code>3 = N</code> (Netral), <code>4 = S</code> (Setuju), <code>5 = SS</code> (Sangat Setuju).</p>'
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
                + '<form id="formEvaluasiUatLengkap">'
                + '<div class="box box-warning" style="border-top:3px solid #d97706;">'
                + '  <div class="box-header with-border"><h3 class="box-title"><i class="fa fa-pencil-square-o"></i> Keputusan Sign-Off &amp; Komentar Kualitatif Penguji</h3></div>'
                + '  <div class="box-body">'
                + '    <div class="form-group"><label>1. Keputusan Sign-Off / Kelayakan UAT <span class="text-danger">*</span></label>'
                + '      <div class="row">' + signoffHtml + '</div>'
                + '    </div>'
                + '    <div class="row">'
                + '      <div class="col-md-4 form-group"><label>2. Kategori Fokus Utama</label>'
                + '        <select id="evalKategoriFokus" class="form-control">'
                + '          <option value="Keseluruhan Modul & Alur MPP">Keseluruhan Modul &amp; Alur MPP</option>'
                + '          <option value="Login, Akun, Role & Menu (Topnav/Sidebar)">Login, Akun, Role &amp; Menu (Topnav/Sidebar)</option>'
                + '          <option value="Form A (Hal 1 & Hal 2)">Form A (Hal 1 &amp; Hal 2)</option>'
                + '          <option value="Form B (Pill Editor, Saran AI & Terminasi)">Form B (Pill Editor, Saran AI &amp; Terminasi)</option>'
                + '          <option value="Operan Lintas Petugas / Ruangan">Operan Lintas Petugas / Ruangan</option>'
                + '          <option value="Pratinjau Cetak RM. 11 a/b">Pratinjau Cetak RM. 11 a/b</option>'
                + '          <option value="Bug / Ketidaksesuaian Teknis">Bug / Ketidaksesuaian Teknis</option>'
                + '        </select>'
                + '      </div>'
                + '      <div class="col-md-8 form-group"><label>Nama Penguji Tercatat</label>'
                + '        <input type="text" id="evalNamaPengujiInput" class="form-control" value="' + esc(tester) + '" required placeholder="Nama Anda / Unit / Profesi">'
                + '      </div>'
                + '    </div>'
                + '    <div class="row">'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-thumbs-up text-green"></i> Hal yang Sudah Baik / Memudahkan</label>'
                + '        <textarea id="evalKomentarBaik" class="form-control" rows="4" placeholder="Tuliskan fitur atau tampilan yang sudah sesuai dan membantu kerja..."></textarea>'
                + '      </div>'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-bug text-red"></i> Kendala / Bug / Ketidaksesuaian</label>'
                + '        <textarea id="evalKomentarKendala" class="form-control" rows="4" placeholder="Tuliskan bug, istilah kurang pas, atau hambatan yang ditemukan..."></textarea>'
                + '      </div>'
                + '      <div class="col-md-4 form-group">'
                + '        <label><i class="fa fa-lightbulb-o text-blue"></i> Saran Perbaikan &amp; Komentar Tambahan <span class="text-danger">*</span></label>'
                + '        <textarea id="evalKomentarSaran" class="form-control" rows="4" placeholder="Tuliskan masukan kalimat komentar sebelum implementasi final..."></textarea>'
                + '      </div>'
                + '    </div>'
                + '    <div id="evalSubmitStatusBox" class="alert" style="display:none;"></div>'
                + '    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-top:8px; border-top:1px solid #e2e8f0;">'
                + '      <span class="text-muted" style="font-size:12px;"><i class="fa fa-shield"></i> Tersimpan di browser lokal' + (((global.SIMRS_UAT_FEEDBACK_CFG && global.SIMRS_UAT_FEEDBACK_CFG.appsScriptUrl) || (global.SIMRS_UAT_FEEDBACK_CONFIG && global.SIMRS_UAT_FEEDBACK_CONFIG.appsScriptUrl)) ? ' &amp; dikirim ke Google Sheet Tim IT.' : ' (siap disalin / dikirim saat URL Google Apps Script terpasang).') + '</span>'
                + '      <button type="submit" id="btnSubmitEvaluasiUat" class="btn btn-primary btn-lg"><i class="fa fa-paper-plane"></i> Simpan &amp; Kirim Penilaian UAT</button>'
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
                    var $btn = $container.find('.uat-likert-pill[data-code="' + ind.code + '"][data-val="' + v + '"]');
                    $btn.trigger('click');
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
                    type: 'uat_evaluation',
                    created_at: stamp,
                    tester: $.trim($('#evalNamaPengujiInput').val()) || tester,
                    kode_uji: kodeUji,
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
                    komentar_saran: kSaran
                };

                if (typeof cfg.onSave === 'function') {
                    cfg.onSave(record);
                }

                var fbCfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
                if (fbCfg.appsScriptUrl) {
                    fetch(fbCfg.appsScriptUrl, {
                        method: 'POST',
                        mode: 'no-cors',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify(Object.assign({ user_agent: navigator.userAgent }, record))
                    }).catch(function () {});
                }

                if (global.Swal) {
                    global.Swal.fire({
                        icon: 'success',
                        title: 'Penilaian UAT Tersimpan!',
                        html: 'Skor Rata-rata: <b>' + sc.mean.toFixed(2) + ' / 5.00</b> (' + esc(sc.interp.text) + ')<br>Keputusan: <b>' + esc(signMeta.label) + '</b>.',
                        confirmButtonText: 'OK'
                    }).then(function () {
                        self.renderPage($container, cfg);
                    });
                } else {
                    self.renderPage($container, cfg);
                }
            });
        }
    };

    global.SimrsUatEvaluationForm = SimrsUatEvaluationForm;
})(window);
