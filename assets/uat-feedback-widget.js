/**
 * SimrsUatFeedbackWidget — Komponen Reusable Catatan / Tanggapan Penguji 1-Klik
 * Membaca `window.SIMRS_UAT_FEEDBACK_CFG` di masing-masing repo demo modul.
 */
(function (global) {
    'use strict';

    function init(opts) {
        var $ = global.jQuery;
        if (!$) return;
        opts = opts || {};

        $(document).on('click', opts.openTriggerSelector || '.js-open-feedback', function () {
            var tester = (typeof opts.getTesterName === 'function') ? String(opts.getTesterName() || '').trim() : '';
            var unit = (typeof opts.getTesterUnit === 'function') ? String(opts.getTesterUnit() || '').trim() : '';
            if ((!tester || !unit) && global.SimrsUatClient && typeof global.SimrsUatClient.readTesterIdentity === 'function') {
                var id = global.SimrsUatClient.readTesterIdentity();
                if (!tester) tester = id.name || '';
                if (!unit) unit = id.unit || '';
            }
            var kode = (typeof opts.getKodeUji === 'function') ? opts.getKodeUji() : '';
            var tabLbl = (typeof opts.getActiveTabLabel === 'function') ? opts.getActiveTabLabel() : '-';
            var periodLbl = (typeof opts.getPeriodLabel === 'function') ? opts.getPeriodLabel() : '-';

            $('#fbTesterName').val(tester + (unit ? (' (' + unit + ')') : ''));
            $('#fbKodeUji').val(kode || '-');
            $('#fbKonteks').val(tabLbl + ' | ' + periodLbl);
            $('#fbResultBox').hide().removeClass('alert-success alert-info alert-warning alert-danger');
            $('#modalFeedbackUat').modal('show');
        });

        $('#formFeedbackUat').on('submit', function (e) {
            e.preventDefault();
            var cfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
            var isOnline = (typeof opts.isOnlineMode === 'function') ? Boolean(opts.isOnlineMode()) : !/^(localhost|127\.0\.0\.1)$/i.test(String(global.location.hostname || ''));
            var acctKey = (typeof opts.getAcctKey === 'function') ? opts.getAcctKey() : '';
            var dispLbl = (typeof opts.getDisplayLabel === 'function') ? opts.getDisplayLabel() : '';
            var ingestTok = (typeof opts.getIngestToken === 'function') ? opts.getIngestToken() : '';
            var testerName = (typeof opts.getTesterName === 'function') ? String(opts.getTesterName() || '').trim() : '';
            var testerUnit = (typeof opts.getTesterUnit === 'function') ? String(opts.getTesterUnit() || '').trim() : '';
            if ((!testerName || !testerUnit) && global.SimrsUatClient && typeof global.SimrsUatClient.readTesterIdentity === 'function') {
                var idCur = global.SimrsUatClient.readTesterIdentity();
                if (!testerName) testerName = idCur.name || '';
                if (!testerUnit) testerUnit = idCur.unit || '';
            }

            var payload = {
                tester: (testerName ? (testerName + (testerUnit ? (' (' + testerUnit + ')') : '')) : '') || $.trim($('#fbTesterName').val()) || dispLbl || 'Penguji RSJ',
                tester_name: testerName,
                tester_unit: testerUnit,
                modul: cfg.modul || 'simrs-uat-demo',
                tab_aktif: (typeof opts.getActiveTabLabel === 'function') ? opts.getActiveTabLabel() : '-',
                periode: (typeof opts.getPeriodLabel === 'function') ? opts.getPeriodLabel() : '-',
                kategori: $('#fbKategori').val(),
                catatan: $.trim($('#fbCatatan').val())
            };
            if (!payload.catatan) return;

            var summaryText = '[CATATAN UJI SIMRS]\n'
                + 'Penguji  : ' + payload.tester + '\n'
                + 'Modul    : ' + payload.modul + '\n'
                + 'Konteks  : ' + payload.tab_aktif + ' (' + payload.periode + ')\n'
                + 'Kategori : ' + payload.kategori + '\n'
                + 'Catatan  :\n' + payload.catatan;

            try {
                var hist = JSON.parse(localStorage.getItem('simrs_uat_feedback_history') || '[]');
                hist.unshift($.extend({ sent_at: new Date().toISOString() }, payload));
                localStorage.setItem('simrs_uat_feedback_history', JSON.stringify(hist.slice(0, 30)));
            } catch (err) {}

            var $btn = $('#btnSubmitFeedback');
            var $box = $('#fbResultBox');

            if (isOnline && cfg.cloudApiUrl && ingestTok && acctKey && global.SimrsUatClient && global.SimrsUatClient.sendUatCloud) {
                $btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Mengirim...');
                global.SimrsUatClient.sendUatCloud(cfg.cloudApiUrl, ingestTok, {
                    action: 'quick_note',
                    event_type: 'quick_note',
                    module_id: (typeof opts.getModuleId === 'function' ? opts.getModuleId() : '') || cfg.moduleId || 'mpp-v2-1',
                    session_id: (typeof opts.getSessionId === 'function' ? opts.getSessionId() : '') || '',
                    acct_key: acctKey,
                    display_label_uat: dispLbl || payload.tester,
                    tester_name: testerName,
                    tester_unit: testerUnit,
                    kategori_fokus: payload.kategori,
                    komentar_saran: '[' + payload.tab_aktif + '] ' + payload.catatan,
                    source_env: 'online'
                }).then(function (res) {
                    $btn.prop('disabled', false).html('<i class="fa fa-paper-plane"></i> Kirim Catatan (1 Klik)');
                    if (res && res.ok) {
                        $('#fbCatatan').val('');
                        $box.removeClass('alert-warning alert-danger alert-info').addClass('alert-success').html('<i class="fa fa-check-circle"></i> <strong>Terima kasih!</strong> Catatan uji Anda sudah tersimpan ke Server Cloud Tim IT.').show();
                    } else if (res && res.authExpired) {
                        var errEsc = (global.SimrsUatClient && global.SimrsUatClient.escapeHtml) ? global.SimrsUatClient.escapeHtml(res.error || 'Token UAT diperbarui admin; muat ulang halaman.') : 'Token UAT diperbarui admin; muat ulang halaman.';
                        $box.removeClass('alert-success alert-info').addClass('alert-danger').html('<i class="fa fa-lock"></i> ' + errEsc).show();
                    } else {
                        $('#fbCatatan').val('');
                        $box.removeClass('alert-success alert-danger').addClass('alert-warning').html('<i class="fa fa-clock-o"></i> Koneksi cloud sibuk. Catatan masuk antrean kirim ulang &amp; tersimpan lokal.').show();
                    }
                });
                return;
            }

            if (cfg.appsScriptUrl) {
                $btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Mengirim...');
                fetch(cfg.appsScriptUrl, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(payload)
                }).then(function () {
                    $btn.prop('disabled', false).html('<i class="fa fa-paper-plane"></i> Kirim Catatan (1 Klik)');
                    $('#fbCatatan').val('');
                    $box.addClass('alert-success').html('<i class="fa fa-check-circle"></i> <strong>Terima kasih!</strong> Catatan uji Anda sudah terkirim otomatis ke Tim IT.').show();
                }).catch(function () {
                    $btn.prop('disabled', false).html('<i class="fa fa-paper-plane"></i> Kirim Catatan (1 Klik)');
                    $box.addClass('alert-warning').html('<i class="fa fa-exclamation-circle"></i> Gagal mengirim online. Catatan tersimpan lokal; silakan cek koneksi.').show();
                });
                return;
            }

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(summaryText).catch(function () {});
            }
            $('#fbCatatan').val('');
            if (cfg.whatsappNumber) {
                var waUrl = 'https://wa.me/' + String(cfg.whatsappNumber).replace(/\D/g, '') + '?text=' + encodeURIComponent(summaryText);
                global.open(waUrl, '_blank');
                $box.addClass('alert-success').html('<i class="fa fa-whatsapp"></i> Membuka WhatsApp ke Tim IT dengan catatan uji terformat rapi.').show();
            } else {
                $box.addClass('alert-info').html('<i class="fa fa-check"></i> <strong>Catatan siap dikirim!</strong> Teks catatan sudah otomatis disalin ke clipboard Anda.').show();
            }
        });
    }

    global.SimrsUatFeedbackWidget = { init: init };
})(window);
