/**
 * SimrsUatClient — Pustaka Browser Reusable untuk Portal Demo Uji Coba SIMRS (Static GitHub Pages)
 *
 * Menyediakan:
 * 1. Dekripsi dataset `.enc` (PBKDF2-SHA256 + AES-256-GCM + Gzip WebCrypto / pako fallback).
 * 2. Seamless handoff Kode Uji via `sessionStorage` dari portal utama (`simrs-uat-portal`).
 * 3. Utilitas DataTables (`attachDebouncedSearchHighlight` + sorotan `<mark>` DOM walker aman).
 * 4. Helper Kop Surat Resmi RSJD Format A (`<base href>` safe pop-up) & Ekspor Excel (`.xls` anti E+11).
 * 5. OOP `ReportExportModal` untuk dialog pilih jenis laporan/ekspor di semua modul.
 */
(function (global) {
    'use strict';

    var BULAN_NAMES = [
        '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    function pad2(n) {
        return (n < 10 ? '0' : '') + n;
    }

    function escapeHtml(s) {
        if (s === null || s === undefined) return '';
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatNum(v) {
        return Number(v || 0).toLocaleString('id-ID');
    }

    function formatPctId(num, denom) {
        if (!denom || denom <= 0) return '0,0%';
        return ((Number(num || 0) / Number(denom)) * 100).toFixed(1).replace('.', ',') + '%';
    }

    function formatDmy(ymd) {
        var p = String(ymd || '').split('-');
        return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(ymd || '');
    }

    function b64ToBytes(b64) {
        var bin = atob(b64);
        var len = bin.length;
        var out = new Uint8Array(len);
        for (var i = 0; i < len; i++) {
            out[i] = bin.charCodeAt(i);
        }
        return out;
    }

    function gunzipBytes(u8) {
        if (typeof global.DecompressionStream === 'function') {
            var ds = new global.DecompressionStream('gzip');
            var stream = new Blob([u8]).stream().pipeThrough(ds);
            return new Response(stream).arrayBuffer().then(function (buf) {
                return new TextDecoder('utf-8').decode(buf);
            });
        }
        if (global.pako && typeof global.pako.ungzip === 'function') {
            return Promise.resolve(global.pako.ungzip(u8, { to: 'string' }));
        }
        return Promise.reject(new Error('Browser tidak mendukung dekompresi GZIP.'));
    }

    function computeSessionCodeHash(kodeUji) {
        if (!global.crypto || !global.crypto.subtle) {
            return Promise.reject(new Error('Web Crypto API tidak tersedia.'));
        }
        var normKode = String(kodeUji || '').trim().toUpperCase();
        var bytes = new TextEncoder().encode('SIMRS-UAT-SES-V1|' + normKode);
        return global.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
            return Array.prototype.map.call(new Uint8Array(buf), function (x) {
                return ('00' + x.toString(16)).slice(-2);
            }).join('');
        });
    }

    function decryptWrappedBundle(bundleObj, sessionCode) {
        if (!global.crypto || !global.crypto.subtle) {
            return Promise.reject(new Error('Web Crypto API tidak tersedia.'));
        }
        if (!bundleObj || !bundleObj.salt || !bundleObj.iv || !bundleObj.ct) {
            return Promise.reject(new Error('Paket sesi UAT tidak lengkap.'));
        }
        var normKode = String(sessionCode || '').trim().toUpperCase();
        var saltBytes = b64ToBytes(bundleObj.salt);
        var ivBytes = b64ToBytes(bundleObj.iv);
        var ctBytes = b64ToBytes(bundleObj.ct);
        var iterations = Number(bundleObj.iter || 150000);
        return global.crypto.subtle.importKey('raw', new TextEncoder().encode(normKode), { name: 'PBKDF2' }, false, ['deriveKey'])
            .then(function (bk) {
                return global.crypto.subtle.deriveKey(
                    { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: 'SHA-256' },
                    bk,
                    { name: 'AES-GCM', length: 256 },
                    false,
                    ['decrypt']
                );
            })
            .then(function (aesKey) {
                return global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, aesKey, ctBytes);
            })
            .then(function (plainBuf) {
                return JSON.parse(new TextDecoder('utf-8').decode(plainBuf));
            });
    }

    function decryptEncFile(relPath, kodeUji) {
        if (!global.crypto || !global.crypto.subtle) {
            return Promise.reject(new Error('Web Crypto API tidak tersedia (pastikan membuka lewat HTTPS atau localhost).'));
        }
        var normKode = String(kodeUji || '').trim().toUpperCase();
        var sep = relPath.indexOf('?') === -1 ? '?v=' : '&v=';
        return fetch(relPath + sep + Date.now(), { cache: 'no-store' })
            .then(function (resp) {
                if (!resp.ok) throw new Error('Gagal mengunduh dataset terenkripsi (HTTP ' + resp.status + ').');
                return resp.json();
            })
            .then(function (env) {
                var enc = new TextEncoder();
                var saltBytes = b64ToBytes(env.salt);
                var ivBytes = b64ToBytes(env.iv);
                var ctBytes = b64ToBytes(env.ct);
                var iterations = Number(env.iter || 150000);
                return global.crypto.subtle.importKey('raw', enc.encode(normKode), { name: 'PBKDF2' }, false, ['deriveKey'])
                    .then(function (bk) {
                        return global.crypto.subtle.deriveKey(
                            { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: 'SHA-256' },
                            bk,
                            { name: 'AES-GCM', length: 256 },
                            false,
                            ['decrypt']
                        );
                    })
                    .then(function (aesKey) {
                        return global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, aesKey, ctBytes);
                    });
            })
            .then(function (buf) {
                return gunzipBytes(new Uint8Array(buf));
            })
            .then(function (jsonStr) {
                return JSON.parse(jsonStr);
            });
    }

    var LS_TESTER_ID_KEY = 'simrs_uat_last_tester_identity_v1';

    function readTesterIdentity() {
        var name = '';
        var unit = '';
        try {
            name = sessionStorage.getItem('simrs_uat_tester') || '';
            unit = sessionStorage.getItem('simrs_uat_tester_unit') || '';
        } catch (e) {}
        if (!name || !unit) {
            try {
                var raw = localStorage.getItem(LS_TESTER_ID_KEY);
                if (raw) {
                    var obj = JSON.parse(raw);
                    if (obj && typeof obj === 'object') {
                        if (!name && obj.name) name = String(obj.name);
                        if (!unit && obj.unit) unit = String(obj.unit);
                    }
                }
            } catch (e) {}
        }
        return { name: String(name || '').trim(), unit: String(unit || '').trim() };
    }

    function saveTesterIdentity(name, unit) {
        var n = String(name || '').trim().slice(0, 120);
        var u = String(unit || '').trim().slice(0, 150);
        try {
            if (n) sessionStorage.setItem('simrs_uat_tester', n);
            else sessionStorage.removeItem('simrs_uat_tester');
            if (u) sessionStorage.setItem('simrs_uat_tester_unit', u);
            else sessionStorage.removeItem('simrs_uat_tester_unit');
        } catch (e) {}
        try {
            if (n || u) {
                localStorage.setItem(LS_TESTER_ID_KEY, JSON.stringify({ name: n, unit: u }));
            }
        } catch (e) {}
        return { name: n, unit: u };
    }

    function readSessionHandoff() {
        var id = readTesterIdentity();
        try {
            return {
                kode: sessionStorage.getItem('simrs_uat_kode') || '',
                tester: id.name || '',
                unit: id.unit || '',
                portalUrl: sessionStorage.getItem('simrs_uat_portal_url') || ''
            };
        } catch (e) {
            return { kode: '', tester: id.name || '', unit: id.unit || '', portalUrl: '' };
        }
    }

    function saveSessionHandoff(kode, tester, unit) {
        try {
            sessionStorage.setItem('simrs_uat_kode', String(kode || '').toUpperCase());
        } catch (e) {}
        if (tester !== undefined || unit !== undefined) {
            var cur = readTesterIdentity();
            var nextName = tester !== undefined ? String(tester || '').trim() : cur.name;
            var nextUnit = unit !== undefined ? String(unit || '').trim() : cur.unit;
            if (nextName || nextUnit) {
                saveTesterIdentity(nextName, nextUnit);
            }
        }
    }

    function saveEvalTabHandoff(ctx) {
        try {
            var c = ctx || {};
            sessionStorage.setItem('simrs_uat_eval_handoff', JSON.stringify({
                targetPage: String(c.targetPage || 'uat_evaluation'),
                acctKey: String(c.acctKey || ''),
                roleName: String(c.roleName || ''),
                ts: Date.now()
            }));
        } catch (e) {}
    }

    function readEvalTabHandoff(consume) {
        try {
            var raw = sessionStorage.getItem('simrs_uat_eval_handoff');
            if (consume) sessionStorage.removeItem('simrs_uat_eval_handoff');
            if (!raw) return null;
            var obj = JSON.parse(raw);
            return (obj && typeof obj === 'object') ? obj : null;
        } catch (e) {
            return null;
        }
    }

    function clearSessionHandoffAndRedirect(onLocalLock) {
        var portalUrl = '';
        try {
            portalUrl = sessionStorage.getItem('simrs_uat_portal_url') || '';
            sessionStorage.removeItem('simrs_uat_kode');
            sessionStorage.removeItem('simrs_uat_tester');
            sessionStorage.removeItem('simrs_uat_tester_unit');
            sessionStorage.removeItem('simrs_uat_eval_handoff');
            sessionStorage.removeItem('simrs_uat_portal_url');
        } catch (e) {}
        if (portalUrl) {
            global.location.href = portalUrl;
            return;
        }
        if (typeof onLocalLock === 'function') onLocalLock();
    }

    function highlightTableMatches($tbody, query, maxHighlightColIdx) {
        if (!$tbody || !$tbody.length) return;
        $tbody.find('mark.lab-search-hl').each(function () {
            var p = this.parentNode;
            if (p) {
                p.replaceChild(document.createTextNode(this.textContent), this);
                p.normalize();
            }
        });
        var q = String(query || '').trim();
        if (!q) return;
        var tokens = q.split(/\s+/).filter(Boolean);
        var uniq = [];
        tokens.forEach(function (t) { if (uniq.indexOf(t) === -1) uniq.push(t); });
        if (!uniq.length) return;
        uniq.sort(function (a, b) { return b.length - a.length; });
        var regex = new RegExp('(' + uniq.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');

        function walk(node) {
            if (node.nodeType === 3) {
                var txt = node.nodeValue;
                if (!txt) return;
                regex.lastIndex = 0;
                if (!regex.test(txt)) return;
                regex.lastIndex = 0;
                var frag = document.createDocumentFragment(), last = 0, m;
                while ((m = regex.exec(txt)) !== null) {
                    if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
                    var mk = document.createElement('mark');
                    mk.className = 'lab-search-hl';
                    mk.textContent = m[0];
                    frag.appendChild(mk);
                    last = m.index + m[0].length;
                }
                if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
                if (node.parentNode) node.parentNode.replaceChild(frag, node);
            } else if (node.nodeType === 1 && node.tagName !== 'MARK' && node.tagName !== 'BUTTON' && node.tagName !== 'SCRIPT') {
                Array.prototype.slice.call(node.childNodes).forEach(walk);
            }
        }

        $tbody.find('tr').each(function () {
            var $tds = global.jQuery(this).children('td');
            var limit = (typeof maxHighlightColIdx === 'number') ? maxHighlightColIdx : ($tds.length - 1);
            for (var i = 1; i <= limit; i++) {
                if ($tds[i]) walk($tds[i]);
            }
        });
    }

    function attachDebouncedSearchHighlight(api, filterSelector, placeholder, hintText) {
        var $ = global.jQuery;
        var $fw = $(filterSelector);
        var $si = $fw.find('input[type="search"]');
        if (placeholder) {
            $si.attr('placeholder', placeholder).css({ width: '280px', maxWidth: '100%' });
        }
        if (hintText && !$fw.find('.lab-search-hint').length) {
            $fw.append('<span class="lab-search-hint"><i class="fa fa-info-circle"></i> ' + escapeHtml(hintText) + '</span>');
        }
        var timer = null;
        $si.off('.DT').on('input keyup', function (e) {
            var v = this.value;
            if (e.keyCode === 13) {
                clearTimeout(timer);
                api.search(v).draw();
                return;
            }
            clearTimeout(timer);
            timer = setTimeout(function () {
                if (api.search() !== v) api.search(v).draw();
            }, 350);
        });
    }

    function getAppBaseHref() {
        if (!global.location || !global.location.href) return '';
        return String(global.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '');
    }

    function renderReportDocStart(title, isExcel, orient) {
        orient = (orient === 'portrait') ? 'portrait' : 'landscape';
        var baseHref = getAppBaseHref();
        var out = [];
        if (isExcel) {
            out.push('<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">');
            out.push('<head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><title>' + escapeHtml(title) + '</title>');
            out.push('<style>body{font-family:Arial,sans-serif;font-size:11px;}table{border-collapse:collapse;width:100%;margin-bottom:14px;}th{background-color:#0f3a68;color:#fff;border:1px solid #000;padding:6px;text-align:center;font-weight:bold;}td{border:1px solid #000;padding:5px;vertical-align:middle;}.num{text-align:right;}.text-center{text-align:center;}.bold{font-weight:bold;}.sum-col{background-color:#fef3c7;font-weight:bold;}.total-row td{background-color:#fde68a;font-weight:bold;}.pct-row td{background-color:#f1f5f9;font-weight:bold;color:#334155;}.str{mso-number-format:"\\@";}.block-title{font-size:12px;font-weight:bold;margin:12px 0 4px 0;color:#0f172a;}</style></head><body>');
            return out.join('');
        }
        out.push('<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + escapeHtml(title) + '</title>');
        if (baseHref) out.push('<base href="' + escapeHtml(baseHref) + '">');
        out.push('<style id="dynPageOrientation">@page { size: A4 ' + orient + '; margin: 10mm 12mm; }</style>');
        out.push('<style>*{box-sizing:border-box;}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#0f172a;margin:0;padding:14px;background:#e2e8f0;}.sheet-page{max-width:1120px;margin:0 auto;background:#fff;padding:16px 20px;box-shadow:0 4px 18px rgba(15,23,42,.18);border-radius:4px;}.print-toolbar{background:#0f172a;color:#fff;padding:9px 14px;margin:0 auto 12px auto;max-width:1120px;display:flex;justify-content:space-between;align-items:center;border-radius:5px;flex-wrap:wrap;gap:8px;}.print-toolbar .btn-p{border:none;padding:6px 12px;border-radius:4px;font-size:12px;font-weight:bold;cursor:pointer;color:#fff;}.btn-cetak{background:#16a34a;}.btn-orient{background:#2563eb;}.btn-tutup{background:#475569;}.kop-table{width:100%;border-collapse:collapse;margin-bottom:4px;}.kop-table td{border:none!important;padding:2px 4px;vertical-align:middle;}.kop-divider{border-top:3px solid #000;border-bottom:1px solid #000;height:4px;margin:4px 0 10px 0;}.doc-title{text-align:center;font-size:13px;font-weight:bold;text-transform:uppercase;letter-spacing:.4px;margin:4px 0 8px 0;color:#0f172a;}.meta-box{width:100%;border-collapse:collapse;margin-bottom:12px;background:#f8fafc;}.meta-box td{border:1px solid #cbd5e1;padding:4px 8px;font-size:10px;}.block-section{margin-bottom:16px;page-break-inside:avoid;}.block-title{font-size:11px;font-weight:bold;padding:5px 8px;background:#f1f5f9;border-left:4px solid #1e3a8a;margin-bottom:5px;color:#0f172a;}.block-sub{font-weight:normal;font-size:10px;color:#475569;margin-left:6px;}table.tbl-resmi{width:100%;border-collapse:collapse;font-size:9.5px;margin-bottom:4px;}table.tbl-resmi th,table.tbl-resmi td{border:1px solid #334155;padding:4px 5px;}table.tbl-resmi th{text-align:center;font-weight:bold;color:#fff;}table.tbl-resmi td.num{text-align:right;font-variant-numeric:tabular-nums;}table.tbl-resmi td.text-center{text-align:center;}table.tbl-resmi td.bold{font-weight:bold;}table.tbl-resmi td.sum-col{background-color:#fef3c7;font-weight:bold;}table.tbl-resmi tr.total-row td{background-color:#fde68a;font-weight:bold;}table.tbl-resmi tr.pct-row td{background-color:#f8fafc;font-weight:bold;color:#334155;}.ttd-box{width:100%;border-collapse:collapse;margin-top:22px;page-break-inside:avoid;font-size:10.5px;}.ttd-box td{border:none!important;text-align:center;vertical-align:top;width:50%;padding:4px 10px;}@media print{body{background:#fff;padding:0;}.sheet-page{box-shadow:none;padding:0;max-width:100%;border-radius:0;}.no-print{display:none!important;}thead{display:table-header-group;}}</style>');
        out.push('<script>var _currOrient="' + orient + '";function switchPageOrient(){_currOrient=(_currOrient==="landscape")?"portrait":"landscape";var el=document.getElementById("dynPageOrientation");if(el)el.textContent="@page { size: A4 "+_currOrient+"; margin: 10mm 12mm; }";var btn=document.getElementById("btnOrientLabel");if(btn)btn.textContent=(_currOrient==="landscape")?"Mode: A4 Landscape (Ubah ke Portrait)":"Mode: A4 Portrait (Ubah ke Landscape)";}<\/script></head><body>');
        out.push('<div class="print-toolbar no-print"><span><strong>Pratinjau Cetak Resmi RSJD Provinsi Lampung (Portal Uji)</strong> &bull; ' + escapeHtml(title) + '</span>');
        out.push('<div style="display:flex;gap:6px;align-items:center;"><button type="button" class="btn-p btn-orient" onclick="switchPageOrient()" id="btnOrientLabel">Mode: A4 ' + (orient === 'landscape' ? 'Landscape (Ubah ke Portrait)' : 'Portrait (Ubah ke Landscape)') + '</button>');
        out.push('<button type="button" class="btn-p btn-cetak" onclick="window.print()">Cetak / Simpan PDF</button><button type="button" class="btn-p btn-tutup" onclick="window.close()">Tutup</button></div></div><div class="sheet-page">');
        return out.join('');
    }

    function renderKopResmi(isExcel, unitInstalasi, judulLaporan, metaPairs) {
        var now = new Date();
        var stamp = pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds()) + ' WIB';
        if (isExcel) {
            var metaStr = (metaPairs || []).map(function (p) { return escapeHtml(p[0]) + ': ' + escapeHtml(p[1]); }).join(' | ');
            return '<h3 style="margin:2px 0;">PEMERINTAH PROVINSI LAMPUNG - RUMAH SAKIT JIWA DAERAH</h3>' +
                '<h4 style="margin:2px 0;">' + escapeHtml(unitInstalasi) + ' &bull; ' + escapeHtml(judulLaporan) + ' (DATASET UJI)</h4>' +
                '<p style="margin:2px 0 10px 0;">' + metaStr + ' | Dicetak: ' + stamp + '</p>';
        }
        var baseHref = getAppBaseHref();
        var out = [];
        out.push('<table class="kop-table"><tr>');
        out.push('<td width="13%" align="center"><img src="' + escapeHtml(baseHref + 'assets/Lampung_logo.png') + '" width="58" alt="Logo Lampung" /></td>');
        out.push('<td width="74%" align="center" style="line-height:1.35;">');
        out.push('<div style="font-size:11.5px;font-weight:bold;text-transform:uppercase;">PEMERINTAH PROVINSI LAMPUNG</div>');
        out.push('<div style="font-size:15px;font-weight:bold;text-transform:uppercase;color:#004d40;">RUMAH SAKIT JIWA DAERAH</div>');
        out.push('<div style="font-size:11.5px;font-weight:bold;text-transform:uppercase;color:#1e293b;">' + escapeHtml(unitInstalasi) + '</div>');
        out.push('<div style="font-size:9.5px;color:#334155;">Jalan Raya Gedong Tataan Km. 13 Telp. (0721) 271170 / Fax. (0721) 271171 &mdash; Bandar Lampung</div>');
        out.push('</td><td width="13%" align="center"><img src="' + escapeHtml(baseHref + 'assets/logo_RSJ_Baru.png') + '" width="58" alt="Logo RSJD" /></td>');
        out.push('</tr></table><div class="kop-divider"></div>');
        out.push('<div class="doc-title">' + escapeHtml(judulLaporan) + '</div>');
        out.push('<table class="meta-box">');
        for (var i = 0; i < (metaPairs || []).length; i += 2) {
            out.push('<tr>');
            out.push('<td width="15%"><strong>' + escapeHtml(metaPairs[i][0]) + '</strong></td><td width="35%">: ' + escapeHtml(metaPairs[i][1]) + '</td>');
            if (i + 1 < metaPairs.length) {
                out.push('<td width="15%"><strong>' + escapeHtml(metaPairs[i + 1][0]) + '</strong></td><td width="35%">: ' + escapeHtml(metaPairs[i + 1][1]) + '</td>');
            } else {
                out.push('<td width="15%"><strong>Dicetak Pada</strong></td><td width="35%">: ' + stamp + '</td>');
            }
            out.push('</tr>');
        }
        if ((metaPairs || []).length % 2 === 0) {
            out.push('<tr><td><strong>Dicetak Pada</strong></td><td colspan="3">: ' + stamp + '</td></tr>');
        }
        out.push('</table>');
        return out.join('');
    }

    function renderTtdResmi(isExcel, kepalaJabatan, pelaporUnit) {
        var now = new Date();
        var tglIndo = pad2(now.getDate()) + ' ' + BULAN_NAMES[now.getMonth() + 1] + ' ' + now.getFullYear();
        var tblAttr = isExcel ? ' style="margin-top:20px;width:100%;border:none;"' : ' class="ttd-box"';
        var tdAttr = isExcel ? ' style="border:none;text-align:center;vertical-align:top;"' : '';
        return '<table' + tblAttr + '><tr>' +
            '<td' + tdAttr + '>Mengetahui,<br/><strong>' + escapeHtml(kepalaJabatan) + '<br/>RSJD Provinsi Lampung</strong><br/><br/><br/><br/>( ............................................................ )<br/>NIP. ..................................................</td>' +
            '<td' + tdAttr + '>Bandar Lampung, ' + escapeHtml(tglIndo) + '<br/>Petugas Pelapor,<br/><strong>' + escapeHtml(pelaporUnit) + '</strong><br/><br/><br/><br/>( ............................................................ )<br/>NIP. ..................................................</td>' +
            '</tr></table>';
    }

    function openPrintPreviewWindow(html) {
        var w = global.open('', '_blank');
        if (!w) {
            global.alert('Pop-up diblokir oleh browser. Mohon izinkan pop-up untuk membuka Pratinjau Cetak Resmi.');
            return false;
        }
        w.document.open();
        w.document.write(html);
        w.document.close();
        return true;
    }

    function downloadXlsBlob(filename, htmlContent) {
        var blob = new Blob(['\ufeff' + htmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }

    function ReportExportModal(modalSelector) {
        var $ = global.jQuery;
        this.$modal = $(modalSelector);
        this.currentConfig = null;
        this._bindEvents();
    }
    ReportExportModal.prototype._bindEvents = function () {
        var self = this;
        var $ = global.jQuery;
        this.$modal.find('[data-picker-action="check-all"], #btnPickerCheckAll').on('click', function () {
            self.$modal.find('input[name="uat_picker_sec"], input[name="lab_picker_sec"]').prop('checked', true);
            self.$modal.find('.picker-error, #labPickerError').hide();
        });
        this.$modal.find('[data-picker-action="uncheck-all"], #btnPickerUncheckAll').on('click', function () {
            self.$modal.find('input[name="uat_picker_sec"], input[name="lab_picker_sec"]').prop('checked', false);
        });
        this.$modal.find('[data-picker-action="submit"], #btnPickerSubmit').on('click', function () {
            var chosen = [];
            self.$modal.find('input[name="uat_picker_sec"]:checked, input[name="lab_picker_sec"]:checked').each(function () {
                chosen.push($(this).val());
            });
            if (!chosen.length) {
                self.$modal.find('.picker-error, #labPickerError').text('Pilih minimal 1 jenis laporan terlebih dahulu.').show();
                return;
            }
            self.$modal.find('.picker-error, #labPickerError').hide();
            self.$modal.modal('hide');
            if (self.currentConfig && typeof self.currentConfig.onSubmit === 'function') {
                self.currentConfig.onSubmit(chosen);
            }
        });
    };
    ReportExportModal.prototype.open = function (cfg) {
        this.currentConfig = cfg;
        var isPrint = (cfg.mode === 'print');
        this.$modal.find('.modal-title, #lblLabPickerTitle').html(
            (isPrint ? '<i class="fa fa-print"></i> Cetak Laporan Resmi RSJD (Format A) — ' : '<i class="fa fa-file-excel-o"></i> Ekspor Excel (.xls) — ') +
            escapeHtml(cfg.tabTitle || 'Laporan UAT')
        );
        this.$modal.find('.picker-filter-summary, #labPickerFilterSummary').html('<strong>Filter Aktif:</strong> ' + escapeHtml(cfg.filterSummary || '-'));
        var html = '';
        (cfg.options || []).forEach(function (opt) {
            html += '<label style="display:block; margin:4px 0; padding:7px 9px; background:#fff; border:1px solid #e2e8f0; border-radius:4px; cursor:pointer; font-weight:normal;">';
            html += '<div style="display:flex; align-items:flex-start; gap:8px;">';
            html += '<input type="checkbox" name="uat_picker_sec" value="' + escapeHtml(opt.value) + '" ' + (opt.checked ? 'checked' : '') + ' style="margin-top:2px;">';
            html += '<div><div style="font-weight:700; color:#0f172a; font-size:12.5px;">' + escapeHtml(opt.label) + '</div>';
            if (opt.desc) html += '<div style="font-size:11px; color:#64748b; margin-top:2px;">' + escapeHtml(opt.desc) + '</div>';
            html += '</div></div></label>';
        });
        this.$modal.find('.picker-options-list, #labPickerOptionsList').html(html);
        this.$modal.find('.picker-error, #labPickerError').hide();
        var $sub = this.$modal.find('[data-picker-action="submit"], #btnPickerSubmit');
        if (isPrint) {
            $sub.removeClass('btn-success').addClass('btn-warning').html('<i class="fa fa-print"></i> Buka Pratinjau Cetak Resmi');
        } else {
            $sub.removeClass('btn-warning').addClass('btn-success').html('<i class="fa fa-download"></i> Unduh File Excel (.xls)');
        }
        this.$modal.modal('show');
    };

    var OUTBOX_KEY = 'simrs_uat_cloud_outbox_v1';
    var _memOutbox = [];

    function makeEventUid(prefix) {
        var p = String(prefix || 'EVT').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'EVT';
        return p + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    }

    function _readOutbox() {
        try {
            var raw = global.localStorage.getItem(OUTBOX_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    _memOutbox = parsed;
                    return parsed;
                }
            }
        } catch (e) {}
        return Array.isArray(_memOutbox) ? _memOutbox.slice() : [];
    }

    function _writeOutbox(list) {
        var trimmed = Array.isArray(list) ? list.slice(-50) : [];
        _memOutbox = trimmed;
        try {
            global.localStorage.setItem(OUTBOX_KEY, JSON.stringify(trimmed));
        } catch (e) {}
    }

    function getUatCloudOutboxCount() {
        return _readOutbox().length;
    }

    function _enqueueOutbox(endpoint, bodyNoSecret) {
        var copy = JSON.parse(JSON.stringify(bodyNoSecret || {}));
        delete copy.ingest_token;
        delete copy.kode_uji;
        var list = _readOutbox();
        var uid = String(copy.client_event_uid || '');
        var exists = uid && list.some(function (it) { return it && it.body && it.body.client_event_uid === uid; });
        if (!exists) {
            list.push({
                endpoint: String(endpoint || ''),
                session_id: String(copy.session_id || ''),
                body: copy,
                queued_at: Date.now()
            });
            _writeOutbox(list);
        }
    }

    function _postJsonWithRetry(url, fullBody, opts) {
        var keep = Boolean(opts && opts.keepalive);
        var doOnce = function () {
            return fetch(url, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fullBody),
                keepalive: keep
            }).then(function (resp) {
                return resp.json().catch(function () { return {}; }).then(function (data) {
                    return { status: resp.status, ok: Boolean(resp.ok && data && data.ok), data: data };
                });
            });
        };
        return doOnce().then(function (res) {
            if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504) && !keep) {
                return new Promise(function (resolve) { setTimeout(resolve, 1500); }).then(doOnce);
            }
            return res;
        }).catch(function (err) {
            if (keep) return { status: 0, ok: false, data: { error: err && err.message ? err.message : 'Network error' } };
            return new Promise(function (resolve) { setTimeout(resolve, 1500); }).then(doOnce).catch(function (err2) {
                return { status: 0, ok: false, data: { error: err2 && err2.message ? err2.message : 'Network error' } };
            });
        });
    }

    function sendUatCloud(cloudApiUrl, ingestToken, payload, opts) {
        var endpoint = String(cloudApiUrl || '').trim();
        var tok = String(ingestToken || '').trim();
        if (!endpoint || !tok) {
            return Promise.resolve({ ok: false, skipped: true, error: 'Endpoint atau token cloud belum tersedia.' });
        }
        var cleanBody = Object.assign({}, payload || {});
        delete cleanBody.kode_uji;
        if (!cleanBody.client_event_uid) {
            cleanBody.client_event_uid = makeEventUid('EVT');
        }
        var fullBody = Object.assign({}, cleanBody, { ingest_token: tok });
        var skipQueue = Boolean(opts && opts.skipQueue);

        return _postJsonWithRetry(endpoint, fullBody, opts).then(function (res) {
            if (res.ok) {
                return Object.assign({ ok: true, cloudSaved: true }, res.data);
            }
            if (res.status === 403 || (res.data && res.data.auth_expired)) {
                return {
                    ok: false,
                    authExpired: true,
                    status: 403,
                    error: (res.data && res.data.error) || 'Sesi/Token UAT sudah diperbarui admin. Muat ulang halaman dengan Kode Uji terbaru.'
                };
            }
            if (!skipQueue && (res.status === 0 || res.status >= 500 || res.status === 429)) {
                _enqueueOutbox(endpoint, cleanBody);
                return { ok: false, queued: true, status: res.status, error: (res.data && res.data.error) || 'Antrean offline aktif.' };
            }
            return { ok: false, status: res.status, error: (res.data && res.data.error) || 'Gagal mengirim ke server cloud.' };
        });
    }

    function flushUatCloudOutbox(cloudApiUrl, ingestToken, currentSessionId) {
        var list = _readOutbox();
        if (!list.length) return Promise.resolve({ ok: true, sent: 0, remaining: 0 });
        var endpoint = String(cloudApiUrl || '').trim();
        var tok = String(ingestToken || '').trim();
        if (!endpoint || !tok) {
            return Promise.resolve({ ok: false, sent: 0, remaining: list.length });
        }
        var curSes = String(currentSessionId || '');
        var remaining = [];
        var sent = 0;
        var authExpired = false;
        var chain = Promise.resolve();
        list.forEach(function (item) {
            chain = chain.then(function () {
                var itemSes = String((item && (item.session_id || (item.body && item.body.session_id))) || '');
                if (itemSes !== curSes) {
                    // Jangan kirim item sesi lain dengan token sesi aktif saat ini (mencegah 403 salah sesi)
                    remaining.push(item);
                    return;
                }
                if (authExpired) {
                    remaining.push(item);
                    return;
                }
                var targetUrl = endpoint || (item && item.endpoint) || '';
                return sendUatCloud(targetUrl, tok, (item && item.body) || {}, { skipQueue: true }).then(function (res) {
                    if (res && res.ok) {
                        sent++;
                    } else if (res && res.authExpired) {
                        authExpired = true;
                        remaining.push(item);
                    } else {
                        remaining.push(item);
                    }
                });
            });
        });
        return chain.then(function () {
            _writeOutbox(remaining);
            return { ok: !authExpired, sent: sent, remaining: remaining.length, authExpired: authExpired };
        });
    }

    global.SimrsUatClient = {
        decryptEncFile: decryptEncFile,
        computeSessionCodeHash: computeSessionCodeHash,
        decryptWrappedBundle: decryptWrappedBundle,
        readTesterIdentity: readTesterIdentity,
        saveTesterIdentity: saveTesterIdentity,
        saveEvalTabHandoff: saveEvalTabHandoff,
        readEvalTabHandoff: readEvalTabHandoff,
        readSessionHandoff: readSessionHandoff,
        saveSessionHandoff: saveSessionHandoff,
        clearSessionHandoffAndRedirect: clearSessionHandoffAndRedirect,
        makeEventUid: makeEventUid,
        sendUatCloud: sendUatCloud,
        flushUatCloudOutbox: flushUatCloudOutbox,
        getUatCloudOutboxCount: getUatCloudOutboxCount,
        escapeHtml: escapeHtml,
        formatNum: formatNum,
        formatPctId: formatPctId,
        formatDmy: formatDmy,
        highlightTableMatches: highlightTableMatches,
        attachDebouncedSearchHighlight: attachDebouncedSearchHighlight,
        getAppBaseHref: getAppBaseHref,
        renderReportDocStart: renderReportDocStart,
        renderKopResmi: renderKopResmi,
        renderTtdResmi: renderTtdResmi,
        openPrintPreviewWindow: openPrintPreviewWindow,
        downloadXlsBlob: downloadXlsBlob,
        ReportExportModal: ReportExportModal
    };
})(window);
