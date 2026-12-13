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
            var tester = (typeof opts.getTesterName === 'function') ? opts.getTesterName() : '';
            var kode = (typeof opts.getKodeUji === 'function') ? opts.getKodeUji() : '';
            var tabLbl = (typeof opts.getActiveTabLabel === 'function') ? opts.getActiveTabLabel() : '-';
            var periodLbl = (typeof opts.getPeriodLabel === 'function') ? opts.getPeriodLabel() : '-';

            $('#fbTesterName').val(tester);
            $('#fbKodeUji').val(kode || '-');
            $('#fbKonteks').val(tabLbl + ' | ' + periodLbl);
            $('#fbResultBox').hide().removeClass('alert-success alert-info alert-warning alert-danger');
            $('#modalFeedbackUat').modal('show');
        });

        $('#formFeedbackUat').on('submit', function (e) {
            e.preventDefault();
            var cfg = global.SIMRS_UAT_FEEDBACK_CFG || {};
            var payload = {
                tester: $.trim($('#fbTesterName').val()) || 'Penguji RSJ',
                kode_uji: $.trim($('#fbKodeUji').val()) || '-',
                modul: cfg.modul || 'simrs-uat-demo',
                tab_aktif: (typeof opts.getActiveTabLabel === 'function') ? opts.getActiveTabLabel() : '-',
                periode: (typeof opts.getPeriodLabel === 'function') ? opts.getPeriodLabel() : '-',
                kategori: $('#fbKategori').val(),
                catatan: $.trim($('#fbCatatan').val()),
                user_agent: navigator.userAgent
            };
            if (!payload.catatan) return;

            var summaryText = '[CATATAN UJI SIMRS]\n'
                + 'Penguji  : ' + payload.tester + '\n'
                + 'Kode Uji : ' + payload.kode_uji + '\n'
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
