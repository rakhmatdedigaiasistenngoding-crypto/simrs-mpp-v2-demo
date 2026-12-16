/**
 * MppUatApp — Engine Simulasi Interaktif Penuh Modul MPP v2.1 (0% PII, Client-Side Persisted)
 * Mewarisi SimrsUatClient, SimrsUatFeedbackWidget, SimrsRichPillEditor, MppAccountsEngine, & MppPrintEngine.
 */
(function (global) {
    'use strict';

    var $ = global.jQuery;
    var STORAGE_KEY = 'simrs_mpp_v2_uat_state_v2';

    function esc(s) {
        return global.SimrsUatClient.escapeHtml(s);
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function normIdList(arr) {
        return (arr || []).map(function (v) { return String(v).trim(); })
            .filter(function (v) { return /^\d+$/.test(v); })
            .map(Number)
            .filter(function (v, i, a) { return a.indexOf(v) === i; })
            .sort(function (a, b) { return a - b; });
    }

    function fmtDmy(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        return pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear();
    }

    function fmtDmyHi(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        return pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function fmtSlashHi(dtStr) {
        if (!dtStr) return '-';
        var d = new Date(String(dtStr).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(dtStr);
        return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function simpleHash(str) {
        var h = 0;
        for (var i = 0; i < str.length; i++) {
            h = ((h << 5) - h) + str.charCodeAt(i);
            h |= 0;
        }
        return 'rg_' + Math.abs(h).toString(36);
    }

    var MppUatApp = {
        seedPayload: null,
        state: null,
        _memState: null,
        masterById: {},
        kodeUji: '',
        ingestToken: '',
        _sessionIngestToken: '',
        activeSessionId: '',
        activeSessionTitle: '',
        activeSessionMeta: null,
        allowedAcctKeys: null,
        allowedAccountsMeta: null,
        isLocalOpenMode: false,
        testerName: '',
        testerUnit: '',
        route: { page: 'dashboard', no_reg: '', tab: 'form_a', sub_label: '' },
        charts: { bulan: null, tahun: null, masalah: null },
        dtMpp: null,
        dtCalon: null,
        editorMasalahB: null,
        editorPerencanaanB: null,
        editorImplementasiB: null,
        _terminasiPopupShown: false,
        _skipHal2ResetOnOpen: false,
        isLoggedInSession: false,
        _checklistSyncTimer: null,
        _pendingChecklistSend: null,

        boot: function () {
            var self = this;
            var handoff = global.SimrsUatClient.readSessionHandoff();
            this._bindGlobalEvents();
            global.addEventListener('pagehide', function () {
                self._flushPendingChecklist(true);
            });

            var storedId = (global.SimrsUatClient && global.SimrsUatClient.readTesterIdentity)
                ? global.SimrsUatClient.readTesterIdentity()
                : { name: '', unit: '' };
            this.testerName = (handoff && handoff.tester) || storedId.name || '';
            this.testerUnit = (handoff && handoff.unit) || storedId.unit || '';

            var wantEvalTab = false;
            try {
                wantEvalTab = new URLSearchParams(global.location.search).get('uat_page') === 'uat_evaluation';
            } catch (e) {}
            this._bootTargetEvalTab = wantEvalTab;
            this._bootEvalHandoff = (wantEvalTab && global.SimrsUatClient && global.SimrsUatClient.readEvalTabHandoff)
                ? global.SimrsUatClient.readEvalTabHandoff(true)
                : null;

            if (handoff && handoff.kode) {
                this.unlockWithKode(handoff.kode, this.testerName, true);
                return;
            }

            // Coba mode lokal tanpa Kode Uji terlebih dahulu (hanya tersedia di XAMPP lokal)
            fetch('data/mpp_demo.local.json', { cache: 'no-store' })
                .then(function (resp) {
                    if (!resp.ok) throw new Error('NO_LOCAL_OPEN_JSON');
                    return resp.json();
                })
                .then(function (payload) {
                    self.isLocalOpenMode = true;
                    self.kodeUji = 'LOCAL-UAT';
                    self._initFromPayload(payload);
                    if (self._bootTargetEvalTab) {
                        self._bootTargetEvalTab = false;
                        self._enterEvalTabDirectly();
                        return;
                    }
                    // Selalu mulai dari halaman login dropdown saat halaman baru dibuka/refresh
                    self.isLoggedInSession = false;
                    $('#appShellWrap').hide();
                    $('#loginScreen').show();
                    self.renderLoginScreen();
                })
                .catch(function () {
                    $('#appShellWrap').hide();
                    $('#loginScreen').show();
                    $('#gateSecurityNote').show();
                    $('#loginAccountWrap').hide();
                    $('#loginTesterName, #loginTesterUnit').prop('required', false);
                    $('#gateKodeWrap').show();
                    $('#gateKodeInput').prop('required', true);
                    $('#btnSimLogin').html('<i class="fa fa-unlock-alt"></i> Buka Sesi UAT');
                });
        },

        _getStorageKey: function () {
            return this.activeSessionId ? (STORAGE_KEY + '_' + this.activeSessionId) : STORAGE_KEY;
        },

        _clearSessionContext: function () {
            this.activeSessionId = '';
            this.activeSessionTitle = '';
            this.activeSessionMeta = null;
            this.allowedAcctKeys = null;
            this.allowedAccountsMeta = null;
            this._sessionIngestToken = '';
        },

        _synthesizeAccountFromCatalogMeta: function (meta, roleCatalog) {
            var ak = String((meta && meta.acct_key) || '');
            var mNum = ak.match(/(\d+)$/);
            var simPegId = mNum ? (5000 + Number(mNum[1])) : 5999;
            var isDok = Boolean(meta && meta.is_dokter);
            var isDev = Boolean(meta && meta.is_developer);
            var mppCatalogRole = (roleCatalog || []).find(function (r) {
                return String(r.nama_role || '').toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
            });
            var mppMenus = mppCatalogRole && Array.isArray(mppCatalogRole.menus) ? JSON.parse(JSON.stringify(mppCatalogRole.menus)) : [];
            var roles = [{
                id_role: mppCatalogRole ? Number(mppCatalogRole.id_role || 99) : 99,
                nama_role: mppCatalogRole ? mppCatalogRole.nama_role : 'MANAJEMEN PELAYANAN PASIEN V2.1',
                layout_type: isDok ? 'topnav' : 'sidebar',
                dashboard_url: isDok ? 'dokter_dashboard' : 'dashboard',
                menus: mppMenus
            }];
            if (isDok && meta && meta.role_utama && String(meta.role_utama).toUpperCase().indexOf('MANAJEMEN PELAYANAN') === -1) {
                roles.unshift({
                    id_role: 88,
                    nama_role: meta.role_utama,
                    layout_type: 'topnav',
                    dashboard_url: 'dokter_dashboard',
                    menus: []
                });
            }
            var defRole = isDok ? (meta.role_utama || 'Dokter IGD [Jiwa]') : roles[0].nama_role;
            var disp = (meta && meta.display_label_uat) || ak;
            var initStr = (meta && meta.initials_label) || disp.split('—')[0].trim() || ak;
            return {
                acct_key: ak,
                id_pegawai_sim: simPegId,
                demo_username: 'uat_' + ak,
                initials: initStr,
                display_name: disp,
                nick_name: initStr,
                profesi: (meta && meta.profesi) || '-',
                profesi_badge: (meta && meta.profesi) || 'Penguji UAT',
                unit_tugas_label: (meta && meta.unit_summary) || '-',
                jabatan: (meta && meta.jabatan) || '-',
                jk: 'L',
                is_dokter: isDok ? 1 : 0,
                is_developer: isDev ? 1 : 0,
                is_permanent: true,
                is_multi_role: roles.length > 1,
                role_utama: (meta && meta.role_utama) || '',
                default_active_role: defRole,
                default_layout_mode: isDok ? 'topnav' : 'sidebar',
                default_skin: isDok ? 'skin-purple' : 'skin-green',
                default_landing_page: isDok ? 'dokter_dashboard' : 'dashboard',
                avatar: isDok ? 'assets/dokter.jpg' : 'assets/admin.jpg',
                dokter_units: isDok ? [{ id_unit: 3, nama_unit: 'IGD', id_ruangan: 0, nama_ruangan: 'IGD' }] : [],
                roles: roles,
                is_custom: false,
                is_catalog_synthesized: true
            };
        },

        _applySessionAccountsFilter: function (baseAccounts, roleCatalog) {
            if (!Array.isArray(this.allowedAcctKeys) || !this.allowedAcctKeys.length) {
                return baseAccounts;
            }
            var baseMap = {};
            (baseAccounts || []).forEach(function (a) {
                if (a && a.acct_key) baseMap[a.acct_key] = a;
            });
            var metaMap = this.allowedAccountsMeta || {};
            var out = [];
            for (var i = 0; i < this.allowedAcctKeys.length; i++) {
                var ak = this.allowedAcctKeys[i];
                if (baseMap[ak]) {
                    out.push(baseMap[ak]);
                } else if (metaMap[ak]) {
                    out.push(this._synthesizeAccountFromCatalogMeta(metaMap[ak], roleCatalog));
                }
            }
            return out.length ? out : baseAccounts;
        },

        unlockWithKode: function (kode, tester, isAutoSso) {
            var self = this;
            var normKode = String(kode || '').trim().toUpperCase();
            var $btn = $('#btnSimLogin');
            var $err = $('#gateError');
            $err.hide();
            if (!normKode) return;

            var fbCfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
            var cloudUrl = String(fbCfg.cloudApiUrl || '').trim();
            var moduleId = String(fbCfg.moduleId || 'mpp-v2-1').trim();

            $btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Membuka Simulasi...');

            var resolveDatasetPromise;
            if (cloudUrl) {
                resolveDatasetPromise = fetch(cloudUrl, {
                    method: 'POST',
                    mode: 'cors',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'unlock_session',
                        module_id: moduleId,
                        session_code: normKode
                    })
                }).then(function (resp) {
                    return resp.json().catch(function () { return {}; }).then(function (data) {
                        return { status: resp.status, ok: Boolean(resp.ok && data && data.ok), data: data };
                    });
                }).then(function (res) {
                    if (res.ok && res.data && res.data.wrapped_bundle) {
                        return global.SimrsUatClient.decryptWrappedBundle(res.data.wrapped_bundle, normKode).then(function (bundle) {
                            self.activeSessionId = String(bundle.session_id || res.data.session_id || '');
                            self.activeSessionTitle = String(bundle.title || res.data.title || '');
                            self.activeSessionMeta = {
                                schedule_start_wib: res.data.schedule_start_wib || bundle.schedule_start_wib || '',
                                schedule_end_wib: res.data.schedule_end_wib || bundle.schedule_end_wib || ''
                            };
                            self.allowedAcctKeys = Array.isArray(bundle.allowed_acct_keys) ? bundle.allowed_acct_keys : null;
                            self.allowedAccountsMeta = (bundle.allowed_accounts_meta && typeof bundle.allowed_accounts_meta === 'object') ? bundle.allowed_accounts_meta : null;
                            self._sessionIngestToken = String(bundle.ingest_token || '');
                            var masterKey = String(bundle.dataset_key || '').trim();
                            if (!masterKey) throw new Error('Kunci dataset pada paket sesi kosong.');
                            return global.SimrsUatClient.decryptEncFile('data/mpp_demo.enc', masterKey);
                        });
                    }
                    if (res.status === 403 || res.status === 429) {
                        // STOP-GATE: Jadwal belum mulai / sudah lewat / dicabut / rate-limited -> JANGAN fallback ke offline
                        var strictErr = new Error((res.data && res.data.error) || 'Akses Kode Uji ditolak oleh server (HTTP ' + res.status + ').');
                        strictErr.noFallback = true;
                        throw strictErr;
                    }
                    self._clearSessionContext();
                    return global.SimrsUatClient.decryptEncFile('data/mpp_demo.enc', normKode);
                }, function () {
                    // Network error (offline): fallback ke dekripsi kode master offline
                    self._clearSessionContext();
                    return global.SimrsUatClient.decryptEncFile('data/mpp_demo.enc', normKode);
                });
            } else {
                self._clearSessionContext();
                resolveDatasetPromise = global.SimrsUatClient.decryptEncFile('data/mpp_demo.enc', normKode);
            }

            resolveDatasetPromise
                .then(function (payload) {
                    self.isLocalOpenMode = false;
                    self.kodeUji = normKode;
                    var cleanTester = $.trim(tester);
                    if (cleanTester && !/^(Tim MPP|Penguji UAT|Penguji RSJ)$/i.test(cleanTester)) {
                        self.testerName = cleanTester;
                    }
                    global.SimrsUatClient.saveSessionHandoff(normKode, self.testerName || undefined, self.testerUnit || undefined);
                    self._initFromPayload(payload);
                    $btn.prop('disabled', false).html('<i class="fa fa-sign-in"></i> Buka Sesi UAT');
                    if (isAutoSso && self._bootTargetEvalTab) {
                        self._bootTargetEvalTab = false;
                        self._enterEvalTabDirectly();
                        return;
                    }
                    self.isLoggedInSession = false;
                    $('#appShellWrap').hide();
                    $('#loginScreen').show();
                    self.renderLoginScreen();
                })
                .catch(function (err) {
                    $btn.prop('disabled', false).html('<i class="fa fa-unlock-alt"></i> Buka Sesi UAT');
                    if (isAutoSso) {
                        $('#gateSuccessBox').hide().empty();
                        $('#gateSecurityNote').show();
                        $('#appShellWrap').hide();
                        $('#loginScreen').show();
                        $('#loginAccountWrap').hide();
                        $('#loginTesterName, #loginTesterUnit').prop('required', false);
                        $('#gateKodeWrap').show();
                        $('#gateKodeInput').prop('required', true);
                    }
                    $err.text((err && err.message) ? err.message : 'Kode Uji tidak valid atau gagal mendekripsi dataset.').show();
                });
        },

        _initFromPayload: function (payload) {
            this.seedPayload = payload;
            this.ingestToken = this._sessionIngestToken || String((payload && payload.meta && payload.meta.api_ingest_token) || '');
            this.masterById = {};
            (payload.master_raw || []).forEach(function (m) {
                this.masterById[Number(m.id_mpp_master)] = m;
            }, this);

            var storageKey = this._getStorageKey();
            var saved = null;
            try {
                var raw = global.localStorage.getItem(storageKey);
                if (raw) saved = JSON.parse(raw);
            } catch (e) {
                saved = this._memState;
            }

            if (saved && saved.seed_stamp === (payload.meta && payload.meta.generated_at)) {
                this.state = saved;
                if (this.state.accounts_config) {
                    this.state.accounts_config.accounts = this._applySessionAccountsFilter(
                        payload.accounts || this.state.accounts_config.accounts || [],
                        this.state.accounts_config.role_catalog || payload.role_menu_catalog || []
                    );
                }
            } else {
                this.state = this._buildFreshState(payload);
                this._saveState();
            }

            var self = this;
            global.MppAccountsEngine.init({
                accounts: this.state.accounts_config.accounts,
                roleCatalog: this.state.accounts_config.role_catalog,
                activeAcctKey: this.state.accounts_config.active_acct_key,
                activeRoleName: this.state.accounts_config.active_role_name,
                onChange: function (evt) {
                    if (evt.reason === 'reset_accounts_baseline') {
                        var freshAccts = JSON.parse(JSON.stringify(self.seedPayload.accounts || []));
                        var freshCat = JSON.parse(JSON.stringify(self.seedPayload.role_menu_catalog || []));
                        var defAcct = freshAccts[0] || null;
                        self.state.accounts_config = {
                            accounts: freshAccts,
                            role_catalog: freshCat,
                            active_acct_key: defAcct ? defAcct.acct_key : '',
                            active_role_name: defAcct ? (defAcct.default_active_role || 'MANAJEMEN PELAYANAN PASIEN V2.1') : 'MANAJEMEN PELAYANAN PASIEN V2.1'
                        };
                        global.MppAccountsEngine.init({
                            accounts: self.state.accounts_config.accounts,
                            roleCatalog: self.state.accounts_config.role_catalog,
                            activeAcctKey: self.state.accounts_config.active_acct_key,
                            activeRoleName: self.state.accounts_config.active_role_name,
                            onChange: global.MppAccountsEngine.onChangeCallback
                        });
                    } else {
                        self.state.accounts_config.accounts = evt.accounts;
                        self.state.accounts_config.role_catalog = evt.roleCatalog;
                        self.state.accounts_config.active_acct_key = evt.acctKey;
                        self.state.accounts_config.active_role_name = evt.roleName;
                    }
                    self._saveState();
                    var activeA = global.MppAccountsEngine.getActiveAccount();
                    if (evt.reason === 'switch_account') {
                        self.route = {
                            page: (activeA && (activeA.is_dokter || activeA.default_landing_page === 'dokter_dashboard')) ? 'dokter_dashboard' : 'dashboard',
                            no_reg: '',
                            tab: 'form_a',
                            sub_label: ''
                        };
                    } else if (evt.reason === 'switch_role') {
                        if (global.MppAccountsEngine.isMppRoleActive()) {
                            self.route = { page: 'dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                        } else if (activeA && activeA.is_dokter && String(evt.roleName).toUpperCase().indexOf('DOKTER') !== -1) {
                            self.route = { page: 'dokter_dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                        } else {
                            self.route = { page: 'role_context', no_reg: '', tab: 'form_a', sub_label: '' };
                        }
                    }
                    self.renderAll();
                }
            });

            // Init Feedback Widget
            if (global.SimrsUatFeedbackWidget) {
                global.SimrsUatFeedbackWidget.init({
                    openTriggerSelector: '.js-open-feedback',
                    getTesterName: function () { return self.testerName; },
                    getTesterUnit: function () { return self.testerUnit; },
                    getKodeUji: function () { return self.isLocalOpenMode ? self.kodeUji : '-'; },
                    getModuleId: function () { return 'mpp-v2-1'; },
                    getSessionId: function () { return self.activeSessionId || ''; },
                    getAcctKey: function () {
                        var acct = global.MppAccountsEngine ? global.MppAccountsEngine.getActiveAccount() : null;
                        return acct ? acct.acct_key : '';
                    },
                    getDisplayLabel: function () {
                        var acct = global.MppAccountsEngine ? global.MppAccountsEngine.getActiveAccount() : null;
                        return acct ? acct.display_name : self.testerName;
                    },
                    getIngestToken: function () { return self.ingestToken || ''; },
                    isOnlineMode: function () { return !self.isLocalOpenMode; },
                    getActiveTabLabel: function () {
                        var acct = global.MppAccountsEngine.getActiveAccount();
                        return self.route.page + (self.route.tab ? '/' + self.route.tab : '') + ' [' + (acct ? acct.profesi : '-') + ']';
                    },
                    getPeriodLabel: function () { return 'SimDayOffset: +' + (self.state.sim_date_offset_days || 0) + 'd'; }
                });
            }
        },

        _buildFreshState: function (payload) {
            var roleCat = JSON.parse(JSON.stringify(payload.role_menu_catalog || []));
            var baseAccts = JSON.parse(JSON.stringify(payload.accounts || []));
            var accts = this._applySessionAccountsFilter(baseAccts, roleCat);
            var firstA = accts[0] || null;
            return {
                seed_stamp: (payload.meta && payload.meta.generated_at) || String(Date.now()),
                patients_mpp: JSON.parse(JSON.stringify(payload.patients_mpp || [])),
                calon_mpp: JSON.parse(JSON.stringify(payload.calon_mpp || [])),
                hal1_list: JSON.parse(JSON.stringify(payload.hal1_list || [])),
                hal2_list: JSON.parse(JSON.stringify(payload.hal2_list || [])),
                form_b_list: JSON.parse(JSON.stringify(payload.form_b_list || [])),
                operan_list: JSON.parse(JSON.stringify(payload.operan_list || [])),
                ai_patterns: JSON.parse(JSON.stringify(payload.ai_patterns || [])),
                accounts_config: {
                    accounts: accts,
                    role_catalog: roleCat,
                    active_acct_key: firstA ? firstA.acct_key : '',
                    active_role_name: firstA ? (firstA.default_active_role || 'MANAJEMEN PELAYANAN PASIEN V2.1') : 'MANAJEMEN PELAYANAN PASIEN V2.1'
                },
                session_logged_in: false,
                uat_evaluations: [],
                uat_checklist: {},
                sim_date_offset_days: 0
            };
        },

        _saveState: function () {
            this._memState = this.state;
            try {
                global.localStorage.setItem(this._getStorageKey(), JSON.stringify(this.state));
            } catch (e) {}
        },

        resetAllSimulation: function () {
            var self = this;
            global.Swal.fire({
                title: 'Reset Seluruh Simulasi?',
                text: 'Semua entri uji Form A, Form B, Operan, status pasien, dan pengaturan akun akan dikembalikan ke baseline awal.',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#d33',
                confirmButtonText: 'Ya, Reset Simulasi',
                cancelButtonText: 'Batal'
            }).then(function (r) {
                if (!r.isConfirmed) return;
                self.state = self._buildFreshState(self.seedPayload);
                self.state.session_logged_in = true;
                self._saveState();
                var freshA = self.state.accounts_config.accounts[0] || null;
                global.MppAccountsEngine.init({
                    accounts: self.state.accounts_config.accounts,
                    roleCatalog: self.state.accounts_config.role_catalog,
                    activeAcctKey: self.state.accounts_config.active_acct_key,
                    activeRoleName: self.state.accounts_config.active_role_name,
                    onChange: global.MppAccountsEngine.onChangeCallback
                });
                self.route = {
                    page: (freshA && (freshA.is_dokter || freshA.default_landing_page === 'dokter_dashboard')) ? 'dokter_dashboard' : 'dashboard',
                    no_reg: '',
                    tab: 'form_a',
                    sub_label: ''
                };
                self.renderAll();
                global.Swal.fire({ icon: 'success', title: 'Simulasi Direset', timer: 1200, showConfirmButton: false });
            });
        },

        // =========================================================================
        // MEKANISME LOGIN PETUGAS MPP (DROPDOWN INISIAL & LAYOUT PERMANEN)
        // =========================================================================
        renderLoginScreen: function () {
            var accts = (this.state && this.state.accounts_config && this.state.accounts_config.accounts) || [];
            var $sel = $('#loginAccountSelect');
            if (!$sel.length) return;

            $('#gateKodeWrap').hide();
            $('#gateKodeInput').prop('required', false);
            $('#gateError').hide();
            if (!this.isLocalOpenMode) {
                $('#gateSecurityNote').hide();
                var sesTxt = this.activeSessionTitle ? ('Sesi aktif: <strong>' + esc(this.activeSessionTitle) + '</strong>.<br>') : '';
                $('#gateSuccessBox').html(
                    '<i class="fa fa-check-circle"></i> <strong>Kode Uji Berhasil Diverifikasi!</strong><br>' + sesTxt
                    + '<div style="margin-top:4px; line-height:1.45;"><strong>Langkah berikutnya:</strong><br>'
                    + '1. Isi <strong>Nama</strong> (boleh asli/lengkap/panggilan/inisial) &amp; <strong>Unit/Ruangan Kerja</strong> Anda.<br>'
                    + '2. Pilih <strong>Akun Simulasi MPP / Profesi</strong> yang ingin dicoba (bebas dipilih &amp; bisa ganti-ganti lewat tombol <em>Ganti Akun</em>).<br>'
                    + '3. Klik tombol biru di bawah untuk masuk ke simulasi. Setelah mencoba, klik <strong>Evaluasi UAT</strong> di pita paling atas.</div>'
                ).show();
            } else {
                $('#gateSecurityNote').show();
                $('#gateSuccessBox').hide().empty();
            }
            var storedId = (global.SimrsUatClient && global.SimrsUatClient.readTesterIdentity)
                ? global.SimrsUatClient.readTesterIdentity()
                : { name: '', unit: '' };
            $('#loginTesterName').val(this.testerName || storedId.name || '').prop('required', !this.isLocalOpenMode);
            $('#loginTesterUnit').val(this.testerUnit || storedId.unit || '').prop('required', !this.isLocalOpenMode);
            $('#btnSimLogin').html('<i class="fa fa-sign-in"></i> Masuk Simulasi UAT MPP v2.1');
            $('#loginAccountWrap').show();

            var dokterOpts = [];
            var nonDokterOpts = [];
            var customOpts = [];
            accts.forEach(function (a) {
                var opt = '<option value="' + esc(a.acct_key) + '">' + esc(a.display_name) + '</option>';
                if (a.is_custom) customOpts.push(opt);
                else if (a.is_dokter) dokterOpts.push(opt);
                else nonDokterOpts.push(opt);
            });

            var optsHtml = '';
            if (dokterOpts.length) optsHtml += '<optgroup label="Profesi Dokter (Topnav Ungu -> Dashboard Dokter)">' + dokterOpts.join('') + '</optgroup>';
            if (nonDokterOpts.length) optsHtml += '<optgroup label="Apoteker &amp; Perawat (Sidebar Hijau -> Dashboard MPP)">' + nonDokterOpts.join('') + '</optgroup>';
            if (customOpts.length) optsHtml += '<optgroup label="Akun Simulasi Tambahan">' + customOpts.join('') + '</optgroup>';

            $sel.html(optsHtml);
            var activeKey = this.state.accounts_config.active_acct_key;
            if (activeKey && $sel.find('option[value="' + activeKey + '"]').length) {
                $sel.val(activeKey);
            }
        },

        isAdminMode: function () {
            var qs = String(global.location.search || '');
            if (qs.indexOf('mode=tester') !== -1) return false;
            var host = String(global.location.hostname || '');
            return /^(localhost|127\.0\.0\.1)$/i.test(host);
        },

        _flushPendingChecklist: function (useKeepalive) {
            if (this._checklistSyncTimer) {
                clearTimeout(this._checklistSyncTimer);
                this._checklistSyncTimer = null;
            }
            if (typeof this._pendingChecklistSend === 'function') {
                var fn = this._pendingChecklistSend;
                this._pendingChecklistSend = null;
                return fn(Boolean(useKeepalive));
            }
            return Promise.resolve({ ok: true, skipped: true });
        },

        _trackUatEvent: function (eventType, extra, opts) {
            try {
                var self = this;
                var fbCfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
                var acct = global.MppAccountsEngine ? global.MppAccountsEngine.getActiveAccount() : null;
                var roleObj = global.MppAccountsEngine ? global.MppAccountsEngine.getActiveRoleObj() : null;
                var layoutMode = global.MppAccountsEngine ? global.MppAccountsEngine.getEffectiveLayoutMode() : '';
                var totalScen = (this.seedPayload && this.seedPayload.uat_scenarios) ? this.seedPayload.uat_scenarios.length : 0;
                var passedScen = 0;
                var checklistMap = (this.state && this.state.uat_checklist) || {};
                Object.keys(checklistMap).forEach(function (k) {
                    if (checklistMap[k] && checklistMap[k].status === 'lulus') passedScen++;
                });
                var evals = (this.state && this.state.uat_evaluations) || [];
                var avgScore = null;
                if (extra && extra.mean_score !== undefined) {
                    avgScore = Number(extra.mean_score);
                } else if (extra && extra.avg_score !== undefined) {
                    avgScore = Number(extra.avg_score);
                } else if (evals.length && evals[0].mean_score !== undefined) {
                    avgScore = Number(evals[0].mean_score);
                } else if (evals.length && evals[0].avg_score !== undefined) {
                    avgScore = Number(evals[0].avg_score);
                }
                var officialDisp = (acct && acct.display_name) || this.testerName || '';
                var clientEventUid = (global.SimrsUatClient && global.SimrsUatClient.makeEventUid)
                    ? global.SimrsUatClient.makeEventUid('EVT')
                    : ('EVT_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));

                var payload = {
                    client_event_uid: clientEventUid,
                    module_id: fbCfg.moduleId || 'mpp-v2-1',
                    session_id: this.activeSessionId || '',
                    acct_key: (acct && acct.acct_key) || (this.state && this.state.accounts_config && this.state.accounts_config.active_acct_key) || '',
                    display_label_uat: officialDisp,
                    display_alias: officialDisp,
                    tester_name: this.testerName || '',
                    tester_unit: this.testerUnit || '',
                    role_name: (roleObj && roleObj.nama_role) || '',
                    layout_mode: layoutMode === 'topnav' ? 'Topnav Ungu' : 'Sidebar Hijau',
                    event_type: String(eventType || 'login'),
                    checklist_done: passedScen,
                    checklist_total: totalScen,
                    eval_count: evals.length,
                    mean_score: avgScore,
                    signoff_label: (extra && extra.signoff_label) || (evals.length ? evals[0].signoff_label || '' : ''),
                    kategori_fokus: (extra && extra.kategori_fokus) || '',
                    komentar_baik: (extra && extra.komentar_baik) || '',
                    komentar_kendala: (extra && extra.komentar_kendala) || '',
                    komentar_saran: (extra && extra.komentar_saran) || '',
                    source_env: this.isLocalOpenMode ? 'localhost' : 'online',
                    meta: {
                        scenario_id: (extra && extra.scenario_id) || '',
                        status: (extra && extra.status) || ''
                    }
                };
                if (payload.event_type === 'eval_submit' && extra) {
                    payload.eval_uid = extra.eval_uid || ((global.SimrsUatClient && global.SimrsUatClient.makeEventUid) ? global.SimrsUatClient.makeEventUid('EVAL') : ('EVAL-' + Date.now()));
                    payload.ratings = extra.ratings || {};
                    payload.pct_score = extra.pct_score || 0;
                    payload.readiness_label = extra.readiness_label || '';
                    payload.signoff_decision = extra.signoff_decision || 'APPROVED';
                    payload.checklist_snapshot = extra.checklist_snapshot || checklistMap || {};
                }
                if (!payload.acct_key) return Promise.resolve({ ok: false, skipped: true });

                var host = String(global.location.hostname || '');
                if (/^(localhost|127\.0\.0\.1)$/i.test(host)) {
                    fetch('http://localhost/simrs-uat-admin/api.php?action=track_event', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        keepalive: true
                    }).catch(function () {});
                }

                if (!this.isLocalOpenMode && fbCfg.cloudApiUrl && this.ingestToken && global.SimrsUatClient && global.SimrsUatClient.sendUatCloud) {
                    var sendCloudNow = function (useKeep) {
                        var act = payload.event_type === 'eval_submit' ? 'eval_submit' : 'track_event';
                        return global.SimrsUatClient.sendUatCloud(
                            fbCfg.cloudApiUrl,
                            self.ingestToken,
                            Object.assign({ action: act }, payload),
                            { keepalive: Boolean(useKeep) }
                        );
                    };
                    if (payload.event_type === 'checklist_update' && !(opts && opts.immediate)) {
                        if (this._checklistSyncTimer) clearTimeout(this._checklistSyncTimer);
                        this._pendingChecklistSend = sendCloudNow;
                        this._checklistSyncTimer = setTimeout(function () {
                            self._flushPendingChecklist(false);
                        }, 1200);
                        return Promise.resolve({ ok: true, debounced: true });
                    }
                    if (payload.event_type === 'eval_submit') {
                        return this._flushPendingChecklist(false).then(function () {
                            return sendCloudNow(false);
                        });
                    }
                    return sendCloudNow(Boolean(opts && opts.keepalive));
                }

                if (!this.isLocalOpenMode && !fbCfg.cloudApiUrl && fbCfg.appsScriptUrl) {
                    fetch(fbCfg.appsScriptUrl, {
                        method: 'POST',
                        mode: 'no-cors',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify(Object.assign({ type: 'uat_participation' }, payload))
                    }).catch(function () {});
                }
                return Promise.resolve({ ok: true, localOnly: true });
            } catch (e) {
                return Promise.resolve({ ok: false, error: e && e.message ? e.message : 'Track error' });
            }
        },

        _enterEvalTabDirectly: function () {
            var eh = this._bootEvalHandoff || {};
            this._bootEvalHandoff = null;
            var accts = (this.state && this.state.accounts_config && this.state.accounts_config.accounts) || [];
            var pickedKey = (eh.acctKey && accts.some(function (a) { return a.acct_key === eh.acctKey; }))
                ? eh.acctKey
                : ((this.state && this.state.accounts_config && this.state.accounts_config.active_acct_key) || (accts[0] ? accts[0].acct_key : ''));
            if (!pickedKey) {
                this.isLoggedInSession = false;
                $('#appShellWrap').hide();
                $('#loginScreen').show();
                this.renderLoginScreen();
                return;
            }
            global.MppAccountsEngine.selectAccount(pickedKey, eh.roleName || undefined);
            this.isLoggedInSession = true;
            this.state.session_logged_in = true;
            this.route = { page: 'uat_evaluation', no_reg: '', tab: 'form_a', sub_label: '' };
            $('#loginScreen').hide();
            $('#appShellWrap').show();
            this.renderAll();
            global.scrollTo(0, 0);
        },

        loginAsAccount: function (acctKey) {
            this.isLoggedInSession = true;
            this.state.session_logged_in = true;
            global.MppAccountsEngine.selectAccount(acctKey);
            this._trackUatEvent('login', { acct_key: acctKey });
            var fbCfg = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
            if (!this.isLocalOpenMode && fbCfg.cloudApiUrl && this.ingestToken && global.SimrsUatClient && global.SimrsUatClient.flushUatCloudOutbox) {
                global.SimrsUatClient.flushUatCloudOutbox(fbCfg.cloudApiUrl, this.ingestToken, this.activeSessionId || '');
            }
            $('#loginScreen').hide();
            $('#appShellWrap').show();
            global.scrollTo(0, 0);
        },

        logoutToLoginScreen: function () {
            this.isLoggedInSession = false;
            this.state.session_logged_in = false;
            this._saveState();
            $('#appShellWrap').hide();
            $('#loginScreen').show();
            this.renderLoginScreen();
            global.scrollTo(0, 0);
        },

        _getUnreadOperanForAccountKey: function (acctKey) {
            if (!this.state || !acctKey) return [];
            var list = this.state.operan_list || [];
            return list.filter(function (op) {
                var sender = String(op.pengirim_acct_key || '');
                var target = String(op.penerima_acct_key || '');
                var readArr = Array.isArray(op.dibaca_oleh) ? op.dibaca_oleh : [];
                if (sender && sender === acctKey) return false;
                if (readArr.indexOf(acctKey) !== -1) return false;
                if (target && target !== acctKey) return false;
                return true;
            });
        },

        _buildUnreadOperanBanner: function () {
            var acct = global.MppAccountsEngine.getActiveAccount();
            if (!acct) return '';
            var unread = this._getUnreadOperanForAccountKey(acct.acct_key);
            if (!unread.length) return '';
            var self = this;
            var itemsHtml = unread.slice(0, 4).map(function (op) {
                var p = (self.state.patients_mpp || []).find(function (x) { return x.no_reg === op.no_reg; });
                var pName = p ? p.nama_pasien : op.no_rm;
                return '<li style="margin-bottom:4px;">'
                    + '<strong>' + esc(pName) + '</strong> (<code>' + esc(op.no_reg) + '</code>) '
                    + '<span class="label label-default">' + esc((op.ruangan_asal || op.nama_ruangan || '-') + ' \u2192 ' + (op.ruangan_tujuan || '-')) + '</span> '
                    + 'dari <strong>' + esc(op.nama_pegawai) + '</strong>: <em>"' + esc(String(op.catatan_handover || '').substring(0, 90)) + (String(op.catatan_handover || '').length > 90 ? '...' : '') + '"</em> '
                    + '<button type="button" class="btn btn-xs btn-primary js-open-form" data-noreg="' + esc(op.no_reg) + '" data-tab="form_a"><i class="fa fa-folder-open"></i> Buka &amp; Terima Operan</button>'
                    + '</li>';
            }).join('');
            return '<div class="alert alert-warning alert-dismissible" style="border-left:5px solid #d97706; background:#fffbeb !important; color:#78350f !important;">'
                + '<button type="button" class="close" data-dismiss="alert">&times;</button>'
                + '<h4 style="margin-top:0; color:#92400e;"><i class="icon fa fa-exchange"></i> OPERAN PASIEN MASUK (' + unread.length + ' Catatan Belum Dibaca oleh ' + esc(acct.nick_name) + ')</h4>'
                + '<ul style="margin:6px 0 0 16px; padding-left:4px;">' + itemsHtml + '</ul>'
                + '</div>';
        },

        getSimDateObj: function () {
            var d = new Date();
            d.setDate(d.getDate() + (Number(this.state && this.state.sim_date_offset_days) || 0));
            return d;
        },

        getSimTodayYmd: function () {
            var d = this.getSimDateObj();
            return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
        },

        getSimNowStr: function () {
            var d = this.getSimDateObj();
            return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':00';
        },

        renderAll: function () {
            var self = this;
            var acct = global.MppAccountsEngine.getActiveAccount();
            var roleObj = global.MppAccountsEngine.getActiveRoleObj();
            var mode = global.MppAccountsEngine.getEffectiveLayoutMode();
            var evalList = this.state.uat_evaluations || [];
            var totalScen = (this.seedPayload && this.seedPayload.uat_scenarios) ? this.seedPayload.uat_scenarios.length : 0;
            var passedScen = 0;
            Object.keys(this.state.uat_checklist || {}).forEach(function (k) {
                if (this.state.uat_checklist[k] && this.state.uat_checklist[k].status === 'lulus') passedScen++;
            }, this);
            var checklistBadge = passedScen + '/' + totalScen;
            var isAdmin = this.isAdminMode();

            this._renderSimBar();
            global.MppAccountsEngine.renderHeaderAndSidebar($('#simrsHeaderMount'), $('#simrsSidebarMount'), this.route, {
                evalCount: evalList.length,
                checklistBadge: checklistBadge,
                isAdminAllowed: isAdmin
            });

            if (this.route.page === 'uat_evaluation') {
                if (global.SimrsUatEvaluationForm) {
                    var fbCfgRef = global.SIMRS_UAT_FEEDBACK_CFG || global.SIMRS_UAT_FEEDBACK_CONFIG || {};
                    global.SimrsUatEvaluationForm.renderPage($('#simrsMainContent'), {
                        homeNav: 'mpp_dashboard',
                        onOpenNewTab: function () {
                            if (!self.isLocalOpenMode && global.SimrsUatClient && global.SimrsUatClient.saveSessionHandoff) {
                                global.SimrsUatClient.saveSessionHandoff(self.kodeUji, self.testerName || undefined, self.testerUnit || undefined);
                            }
                            if (global.SimrsUatClient && global.SimrsUatClient.saveEvalTabHandoff) {
                                global.SimrsUatClient.saveEvalTabHandoff({
                                    targetPage: 'uat_evaluation',
                                    acctKey: acct ? acct.acct_key : '',
                                    roleName: roleObj ? roleObj.nama_role : ''
                                });
                            }
                            var u = new URL(global.location.href);
                            u.searchParams.set('uat_page', 'uat_evaluation');
                            global.open(u.toString(), '_blank');
                        },
                        onExit: function () {
                            var a = global.MppAccountsEngine.getActiveAccount();
                            self.route = {
                                page: (a && (a.is_dokter || a.default_landing_page === 'dokter_dashboard')) ? 'dokter_dashboard' : 'dashboard',
                                no_reg: '',
                                tab: 'form_a',
                                sub_label: ''
                            };
                            self.renderAll();
                            $('html, body, .wrapper').scrollTop(0);
                        },
                        getTesterName: function () { return self.testerName; },
                        getTesterUnit: function () { return self.testerUnit; },
                        onTesterIdentityChange: function (nm, un) {
                            self.testerName = nm;
                            self.testerUnit = un;
                            self._renderSimBar();
                        },
                        getKodeUji: function () { return self.isLocalOpenMode ? self.kodeUji : '-'; },
                        getModuleName: function () { return 'SIMRS Modul MPP v2.1'; },
                        isOnlineMode: function () { return !self.isLocalOpenMode; },
                        onRetryOutbox: function () {
                            if (global.SimrsUatClient && global.SimrsUatClient.flushUatCloudOutbox) {
                                return global.SimrsUatClient.flushUatCloudOutbox(fbCfgRef.cloudApiUrl, self.ingestToken, self.activeSessionId || '');
                            }
                            return Promise.resolve({ ok: false, sent: 0, remaining: 0 });
                        },
                        getAccountSummary: function () {
                            return {
                                acctKey: acct ? acct.acct_key : '',
                                accountLabel: acct ? acct.display_name : '-',
                                roleName: roleObj ? roleObj.nama_role : '-',
                                layoutMode: mode === 'topnav' ? 'Topnav Ungu' : 'Sidebar Hijau'
                            };
                        },
                        getScenarios: function () { return (self.seedPayload && self.seedPayload.uat_scenarios) || []; },
                        getChecklistMap: function () { return self.state.uat_checklist || {}; },
                        onChecklistChange: function (id, status, note) {
                            self.state.uat_checklist = self.state.uat_checklist || {};
                            self.state.uat_checklist[id] = {
                                status: status,
                                note: note,
                                updated_at: self.getSimNowStr()
                            };
                            self._saveState();
                            self._renderSimBar();
                            var pNow = 0;
                            Object.keys(self.state.uat_checklist).forEach(function (k) {
                                if (self.state.uat_checklist[k] && self.state.uat_checklist[k].status === 'lulus') pNow++;
                            });
                            global.MppAccountsEngine.renderHeaderAndSidebar($('#simrsHeaderMount'), $('#simrsSidebarMount'), self.route, {
                                evalCount: (self.state.uat_evaluations || []).length,
                                checklistBadge: pNow + '/' + totalScen,
                                isAdminAllowed: isAdmin
                            });
                            self._refreshTooltips();
                            self._trackUatEvent('checklist_update', { scenario_id: id, status: status });
                        },
                        getEvaluations: function () { return self.state.uat_evaluations || []; },
                        onSave: function (rec) {
                            self.state.uat_evaluations = self.state.uat_evaluations || [];
                            self.state.uat_evaluations.unshift(rec);
                            self._saveState();
                            self._renderSimBar();
                            var pNow = 0;
                            Object.keys(self.state.uat_checklist || {}).forEach(function (k) {
                                if (self.state.uat_checklist[k] && self.state.uat_checklist[k].status === 'lulus') pNow++;
                            });
                            global.MppAccountsEngine.renderHeaderAndSidebar($('#simrsHeaderMount'), $('#simrsSidebarMount'), self.route, {
                                evalCount: self.state.uat_evaluations.length,
                                checklistBadge: pNow + '/' + totalScen,
                                isAdminAllowed: isAdmin
                            });
                            self._refreshTooltips();
                            return self._trackUatEvent('eval_submit', rec);
                        }
                    });
                }
                this._refreshTooltips();
                global.scrollTo(0, 0);
                return;
            }

            if (this.route.page === 'dokter_dashboard') {
                var aktifCnt = (this.state.patients_mpp || []).filter(function (p) { return p.status_mpp === 'Aktif'; }).length;
                $('#simrsMainContent').html(global.MppAccountsEngine.renderDokterDashboardPage({
                    mppAktifCount: aktifCnt,
                    unreadOperanBanner: this._buildUnreadOperanBanner()
                }));
                this._refreshTooltips();
                global.scrollTo(0, 0);
                return;
            }

            if (this.route.page === 'role_context') {
                $('#simrsMainContent').html(global.MppAccountsEngine.renderRoleContextPage(this.route.sub_label));
                this._refreshTooltips();
                return;
            }

            if (!global.MppAccountsEngine.hasMppAccess()) {
                $('#simrsMainContent').html(global.MppAccountsEngine.renderForbidden403Page());
                this._refreshTooltips();
                return;
            }

            if (this.route.page === 'form' && this.route.no_reg) {
                this.renderFormTerpadu(this.route.no_reg, this.route.tab || 'form_a');
            } else {
                this.renderDashboard();
            }
            this._refreshTooltips();
            global.scrollTo(0, 0);
        },

        _refreshTooltips: function () {
            try {
                $('.tooltip').remove();
                var $tips = $('[data-toggle="tooltip"]');
                if ($tips.length && typeof $tips.tooltip === 'function') {
                    $tips.tooltip('destroy').tooltip({ container: 'body', trigger: 'hover' });
                }
            } catch (e) {}
        },

        _renderSimBar: function () {
            var acct = global.MppAccountsEngine.getActiveAccount();
            var roleObj = global.MppAccountsEngine.getActiveRoleObj();
            var mode = global.MppAccountsEngine.getEffectiveLayoutMode();
            var offset = Number(this.state.sim_date_offset_days || 0);
            var isAdmin = this.isAdminMode();
            var $bar = $('#uatSimBar');

            var modeText = mode === 'topnav' ? 'Topnav Ungu' : 'Sidebar Hijau';
            var dateCenterLabel = fmtDmy(this.getSimTodayYmd()) + (offset === 0 ? '' : (' (' + (offset > 0 ? '+' : '') + offset + 'h)'));
            var dayBtnCls = offset !== 0 ? 'btn-warning' : 'btn-default';
            var dateStepperHtml = '<div class="btn-group btn-group-xs uat-sim-date-stepper" role="group" aria-label="Navigasi Tanggal Simulasi">'
                + '<button type="button" class="btn btn-xs ' + dayBtnCls + ' js-sim-day-prev" title="Mundur 1 hari tanggal simulasi"><i class="fa fa-chevron-left"></i></button>'
                + '<button type="button" class="btn btn-xs ' + dayBtnCls + ' js-sim-day-reset" title="Tanggal Simulasi aktif (klik untuk kembali ke Hari Ini)"><i class="fa fa-calendar"></i> ' + esc(dateCenterLabel) + '</button>'
                + '<button type="button" class="btn btn-xs ' + dayBtnCls + ' js-sim-day-next" title="Maju 1 hari tanggal simulasi (uji beda hari)"><i class="fa fa-chevron-right"></i></button>'
                + '</div>';
            var totalScen = (this.seedPayload && this.seedPayload.uat_scenarios) ? this.seedPayload.uat_scenarios.length : 0;
            var passedScen = 0;
            Object.keys(this.state.uat_checklist || {}).forEach(function (k) {
                if (this.state.uat_checklist[k] && this.state.uat_checklist[k].status === 'lulus') passedScen++;
            }, this);
            var isEvalActive = (this.route && this.route.page === 'uat_evaluation');
            var evalBtnHtml = '<button type="button" class="btn btn-xs ' + (isEvalActive ? 'btn-success' : 'btn-warning') + ' js-nav-action js-uat-only-tip" data-nav="uat_evaluation" data-toggle="tooltip" data-container="body" data-placement="bottom" title="Khusus Pengujian UAT: Hanya tampil saat masa uji coba dan tidak muncul di SIMRS asli.">'
                + '<i class="fa fa-check-square-o"></i> <span>Evaluasi UAT</span> <span class="badge" style="background:rgba(0,0,0,0.22); margin-left:3px;">' + esc(passedScen + '/' + totalScen) + '</span></button>';

            if (!isAdmin) {
                $bar.addClass('uat-sim-bar-compact').html(
                    '<div class="uat-sim-left">'
                    + '<span class="uat-pill" style="background:#7c3aed; border-color:#a78bfa; font-weight:700;"><i class="fa fa-flask"></i> MODE SIMULASI UAT</span>'
                    + (this.testerName ? ('<span class="uat-pill"><i class="fa fa-user"></i> ' + esc(this.testerName) + (this.testerUnit ? (' &bull; ' + esc(this.testerUnit)) : '') + '</span>') : '')
                    + '<span class="uat-pill"><i class="fa fa-id-badge"></i> ' + esc(acct ? acct.display_name : '-') + '</span>'
                    + '</div>'
                    + '<div class="uat-sim-right">'
                    + evalBtnHtml
                    + '<button type="button" class="btn btn-xs btn-info js-open-acct-picker"><i class="fa fa-users"></i> Ganti Akun</button>'
                    + dateStepperHtml
                    + '<button type="button" class="btn btn-xs btn-danger js-reset-sim"><i class="fa fa-refresh"></i> Reset Data Uji</button>'
                    + (this.isLocalOpenMode ? '' : '<button type="button" class="btn btn-xs btn-default js-exit-portal"><i class="fa fa-key"></i> Keluar</button>')
                    + '</div>'
                );
            } else {
                $bar.removeClass('uat-sim-bar-compact').html(
                    '<div class="uat-sim-left">'
                    + '<span class="uat-pill" style="background:#7c3aed; border-color:#a78bfa; font-weight:700;"><i class="fa fa-flask"></i> ADMIN UAT LOKAL (0% PII)</span>'
                    + '<span class="uat-pill"><i class="fa fa-user-md"></i> <strong>' + esc(acct ? acct.display_name : this.testerName) + '</strong> &bull; ' + esc(roleObj ? roleObj.nama_role : '-') + ' (' + esc(modeText) + ')</span>'
                    + dateStepperHtml
                    + '</div>'
                    + '<div class="uat-sim-right">'
                    + evalBtnHtml
                    + '<button type="button" class="btn btn-xs btn-info js-open-acct-settings"><i class="fa fa-cogs"></i> Pengaturan Akun &amp; Menu</button>'
                    + '<a href="http://localhost/simrs-uat-admin/" target="_blank" class="btn btn-xs btn-default" title="Buka Portal Admin Vault & Tracking UAT Universal"><i class="fa fa-shield text-blue"></i> Admin Vault UAT</a>'
                    + '<button type="button" class="btn btn-xs btn-danger js-reset-sim"><i class="fa fa-refresh"></i> Reset Data Uji</button>'
                    + (this.isLocalOpenMode ? '' : '<button type="button" class="btn btn-xs btn-default js-exit-portal"><i class="fa fa-key"></i> Keluar</button>')
                    + '</div>'
                );
            }
            this._refreshTooltips();
        },

        // =========================================================================
        // VIEW 1: DASHBOARD MPP V2.1
        // =========================================================================
        renderDashboard: function () {
            var self = this;
            var aktif = this.state.patients_mpp.filter(function (p) { return p.status_mpp === 'Aktif'; });
            var ruangCounts = {};
            aktif.forEach(function (p) {
                var rg = p.ruangan_terakhir || 'Lainnya / Poli';
                ruangCounts[rg] = (ruangCounts[rg] || 0) + 1;
            });
            var topRooms = Object.keys(ruangCounts).map(function (k) { return { nama: k, jml: ruangCounts[k] }; })
                .sort(function (a, b) { return b.jml - a.jml; }).slice(0, 4);

            var colors = ['text-green', 'text-yellow', 'text-blue', 'text-red'];
            var topRoomsHtml = topRooms.length ? topRooms.map(function (rm, i) {
                var isLast = (i === topRooms.length - 1);
                return '<div class="col-sm-3 col-xs-6"><div class="description-block ' + (!isLast ? 'border-right' : '') + '">'
                    + '<h5 class="description-header ' + (colors[i] || '') + '">' + rm.jml + '</h5>'
                    + '<span class="description-text">' + esc(rm.nama.toUpperCase()) + '</span></div></div>';
            }).join('') : '<div class="col-sm-12 text-center text-muted"><p><i>Belum ada data pasien aktif</i></p></div>';

            var transferCount = aktif.filter(function (p) { return !!p.is_transfer_alert; }).length;
            var transferBanner = transferCount > 0
                ? '<div class="alert alert-danger alert-dismissible" style="border-left:5px solid #c9302c;">'
                  + '<button type="button" class="close" data-dismiss="alert">&times;</button>'
                  + '<h4><i class="icon fa fa-bell"></i> NOTIFIKASI TRANSFER PASIEN</h4>'
                  + '<p>Terdapat <strong>' + transferCount + ' pasien baru</strong> yang dilimpahkan ke ruangan Anda. Harap segera meninjau catatan MPP sebelumnya.</p></div>'
                : '';

            var rowsMpp = this.state.patients_mpp.map(function (row, idx) {
                var isAktif = row.status_mpp === 'Aktif';
                var rowStyle = isAktif ? 'style="background-color:#fff9db; border-left:4px solid #f39c12;"' : '';
                var tglAktifHtml = fmtDmyHi(row.tgl_aktif_mpp);
                if (!isAktif) {
                    tglAktifHtml = '<span class="text-muted" title="Tgl Daftar">' + fmtDmyHi(row.tgl_aktif_mpp) + '</span><br><b>' + fmtDmyHi(row.tgl_status) + '</b>';
                }
                var ruangPrevHtml = (row.ruangan_sebelumnya && row.ruangan_sebelumnya !== '-' && row.ruangan_sebelumnya !== row.ruangan_terakhir)
                    ? '<br><small class="text-muted"><i class="fa fa-exchange"></i> dr. ' + esc(row.ruangan_sebelumnya) + '</small>'
                    : '';

                var aksiHtml = '';
                if (row.status_mpp === 'Aktif') {
                    aksiHtml = '<button type="button" class="btn btn-xs btn-primary js-open-form" data-noreg="' + esc(row.no_reg) + '" data-tab="form_a" title="Form A"><i class="fa fa-file-text-o"></i> A</button> '
                        + '<button type="button" class="btn btn-xs btn-success js-open-form" data-noreg="' + esc(row.no_reg) + '" data-tab="form_b" title="Form B"><i class="fa fa-pencil"></i> B</button> '
                        + '<button type="button" class="btn btn-xs btn-default js-open-form" data-noreg="' + esc(row.no_reg) + '" data-tab="cetak" title="Cetak"><i class="fa fa-print"></i></button> '
                        + '<button type="button" class="btn btn-xs btn-info js-selesai-mpp" data-noreg="' + esc(row.no_reg) + '" title="Tandai Selesai MPP"><i class="fa fa-check"></i></button> '
                        + '<button type="button" class="btn btn-xs btn-danger js-batal-mpp" data-noreg="' + esc(row.no_reg) + '" title="Batal"><i class="fa fa-times"></i></button>';
                } else if (row.status_mpp === 'Selesai') {
                    aksiHtml = '<button type="button" class="btn btn-sm btn-default btn-block js-open-form" data-noreg="' + esc(row.no_reg) + '" data-tab="cetak"><i class="fa fa-print"></i> Cetak Riwayat</button>';
                } else if (row.status_mpp === 'Batal') {
                    aksiHtml = '<button type="button" class="btn btn-sm btn-danger btn-block js-info-batal" data-alasan="' + esc(row.alasan_batal || '-') + '"><i class="fa fa-info-circle"></i> Alasan Batal</button>';
                }

                return '<tr ' + rowStyle + '>'
                    + '<td>' + (idx + 1) + '</td>'
                    + '<td>' + esc(row.no_reg) + '</td>'
                    + '<td>' + esc(fmtDmy(row.tgl_masuk)) + '</td>'
                    + '<td>' + esc(row.no_rm) + '</td>'
                    + '<td><strong>' + esc(row.nama_pasien) + '</strong></td>'
                    + '<td>' + esc(row.umur_short || row.usia || '-') + '</td>'
                    + '<td>' + esc(row.jk || '-') + '</td>'
                    + '<td><small>' + esc(row.diagnosa || '-') + '</small></td>'
                    + '<td>' + esc(row.dpjp || '-') + '</td>'
                    + '<td>' + tglAktifHtml + '</td>'
                    + '<td>' + esc(row.ruangan_terakhir || '-') + ruangPrevHtml + '</td>'
                    + '<td style="display:none;">' + esc(row.status_mpp) + '</td>'
                    + '<td style="white-space:nowrap;">' + aksiHtml + '</td>'
                    + '</tr>';
            }).join('');

            var rowsCalon = this.state.calon_mpp.map(function (c, idx) {
                return '<tr>'
                    + '<td>' + (idx + 1) + '</td>'
                    + '<td>' + esc(c.no_reg) + '</td>'
                    + '<td>' + esc(fmtDmyHi(c.tgl_masuk)) + '</td>'
                    + '<td>' + esc(c.no_rm) + '</td>'
                    + '<td><strong>' + esc(c.nama_pasien) + '</strong></td>'
                    + '<td>' + esc(c.umur || c.usia || '-') + '</td>'
                    + '<td>' + esc(c.jk === 'L' ? 'Laki-laki' : (c.jk === 'P' ? 'Perempuan' : '-')) + '</td>'
                    + '<td><small>' + esc(c.diagnosa || '-') + '</small></td>'
                    + '<td>' + esc(c.dpjp || '-') + '</td>'
                    + '<td>' + esc(c.nama_ruangan || '-') + '</td>'
                    + '<td><button type="button" class="btn btn-xs btn-success js-jadikan-mpp" data-noreg="' + esc(c.no_reg) + '"><i class="fa fa-plus"></i> Jadikan Pasien MPP</button></td>'
                    + '</tr>';
            }).join('');

            var bangsalOpts = ['Ruang Anggrek', 'Ruang Garuda', 'Ruang Gelatik', 'Ruang Kutilang', 'Ruang Melati', 'Ruang Murai', 'Ruang Napza', 'Ruang Nuri'];
            function buildRoomDropdown(clsName, allId, wrapId, menuId) {
                var lis = '<li><label style="font-weight:bold; display:block; margin-bottom:5px; border-bottom:1px solid #ddd; padding-bottom:5px;"><input type="checkbox" id="' + allId + '" value="Semua"> Pilih Semua Ruangan</label></li>';
                bangsalOpts.forEach(function (nm) {
                    lis += '<li><label style="font-weight:normal; display:block; margin-bottom:4px;"><input type="checkbox" class="' + clsName + '" value="' + esc(nm) + '"> ' + esc(nm.replace('Ruang ', '')) + '</label></li>';
                });
                return '<div id="' + wrapId + '" class="dropdown" style="display:none; margin-left:10px;">'
                    + '<button class="btn btn-default btn-sm dropdown-toggle" type="button" data-toggle="dropdown">Pilih Ruangan <span class="caret"></span></button>'
                    + '<ul class="dropdown-menu" id="' + menuId + '" style="padding:10px; max-height:250px; overflow-y:auto;">' + lis + '</ul></div>';
            }

            var simNow = this.getSimDateObj();
            var curMonth = simNow.getMonth() + 1;
            var curYear = simNow.getFullYear();
            var blnOpts = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
                .map(function (b, i) { return '<option value="' + (i + 1) + '" ' + ((i + 1) === curMonth ? 'selected' : '') + '>' + b + '</option>'; }).join('');

            var unreadOperanBanner = this._buildUnreadOperanBanner();
            var html = '<div class="content-wrapper">'
                + '<section class="content-header"><h1>Dashboard MPP V2.1 <small>Pusat Informasi Pelayanan Pasien Terintegrasi (Simulasi UAT)</small></h1>'
                + '<ol class="breadcrumb"><li><a href="#" onclick="return false;"><i class="fa fa-dashboard"></i> Home</a></li><li class="active">MPP V2.1</li></ol></section>'
                + '<section class="content">'
                + unreadOperanBanner
                + '<div class="row">'
                + '  <div class="col-md-3 col-sm-6 col-xs-12">'
                + '    <div class="info-box bg-aqua"><span class="info-box-icon"><i class="fa fa-users"></i></span>'
                + '      <div class="info-box-content"><span class="info-box-text">Total Pasien Aktif</span>'
                + '      <span class="info-box-number">' + aktif.length + ' <small>Orang</small></span>'
                + '      <div class="progress"><div class="progress-bar" style="width:100%"></div></div>'
                + '      <span class="progress-description">Tersebar di seluruh unit/ruangan</span></div>'
                + '    </div>'
                + '  </div>'
                + '  <div class="col-md-9 col-sm-6 col-xs-12">'
                + '    <div class="box box-solid"><div class="box-header with-border"><h3 class="box-title">Rincian Total Pasien MPP Per Ruangan</h3></div>'
                + '      <div class="box-body"><div class="row">' + topRoomsHtml + '</div></div></div>'
                + '  </div>'
                + '</div>'
                + '<div class="row"><div class="col-md-12"><div class="nav-tabs-custom">'
                + '  <ul class="nav nav-tabs">'
                + '    <li class="active"><a href="#tab_mpp" data-toggle="tab"><i class="fa fa-users"></i> PASIEN MPP (' + this.state.patients_mpp.length + ')</a></li>'
                + '    <li><a href="#tab_non_mpp" data-toggle="tab"><i class="fa fa-user-plus"></i> PASIEN BUKAN MPP (SKRINING) (' + this.state.calon_mpp.length + ')</a></li>'
                + '  </ul>'
                + '  <div class="tab-content">'
                + '    <div class="tab-pane active" id="tab_mpp">'
                + '      <div class="filter-status-container" style="display:flex; flex-wrap:wrap; gap:20px; align-items:center;">'
                + '        <div><strong>Filter Status: </strong><div class="btn-group" style="margin-left:5px;">'
                + '          <button type="button" class="btn btn-sm btn-primary btn-filter-status" data-status="Aktif">Aktif</button>'
                + '          <button type="button" class="btn btn-sm btn-default btn-filter-status" data-status="Selesai">Selesai</button>'
                + '          <button type="button" class="btn btn-sm btn-default btn-filter-status" data-status="Batal">Batal</button>'
                + '        </div></div>'
                + '        <div><strong>Filter Unit: </strong><div style="display:inline-block; margin-left:5px;">'
                + '          <label class="checkbox-inline"><input type="checkbox" id="filterUnitMppAll" checked> Semua</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-mpp" value="IGD" checked> IGD</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-mpp" value="Poliklinik" checked> Rawat Jalan</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-mpp" value="Rawat Inap" checked> Rawat Inap</label>'
                + '        </div>' + buildRoomDropdown('chk-ruang-mpp', 'chkAllRuangMpp', 'containerRuanganMpp', 'dropdownRuanganMpp') + '</div>'
                + '      </div>'
                +        transferBanner
                + '      <h4 id="judulStatusMpp" style="margin:12px 0; color:#3c8dbc; font-weight:bold;"><i class="fa fa-list-alt"></i> Menampilkan Daftar: Pasien Aktif MPP</h4>'
                + '      <div class="table-responsive"><table id="tablePasienMpp" class="table table-bordered table-striped table-hover">'
                + '        <thead><tr><th>No.</th><th>No. Reg</th><th>Tgl Masuk</th><th>No. RM</th><th>Nama Pasien</th><th>Umur</th><th>JK</th><th>Diagnosa</th><th>DPJP</th><th>Tgl Aktif MPP</th><th>Ruangan Saat Ini</th><th style="display:none;">StatusFilter</th><th style="width:155px;">Aksi</th></tr></thead>'
                + '        <tbody>' + rowsMpp + '</tbody></table></div>'
                + '      <div class="row" id="dashboardChartsRow" style="margin-top:18px;">'
                + '        <div class="col-md-6"><div class="box box-info"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-bar-chart"></i> Statistik Pasien MPP Baru</h3></div>'
                + '          <div class="box-body" style="padding:0;"><div class="nav-tabs-custom" style="box-shadow:none; margin-bottom:0;">'
                + '            <ul class="nav nav-tabs pull-right"><li class="active"><a href="#grafik_per_bulan" data-toggle="tab">Per Bulan</a></li><li><a href="#grafik_per_tahun" data-toggle="tab">Per Tahun</a></li></ul>'
                + '            <div class="tab-content no-padding">'
                + '              <div class="chart tab-pane active" id="grafik_per_bulan" style="padding:15px;">'
                + '                <div style="margin-bottom:12px; text-align:center;">'
                + '                  <select id="chartBulanSelect" class="form-control input-sm" style="width:auto; display:inline-block;">' + blnOpts + '</select> '
                + '                  <select id="chartBulanTahun" class="form-control input-sm" style="width:auto; display:inline-block;"><option value="2025">2025</option><option value="2026" ' + (curYear === 2026 ? 'selected' : '') + '>2026</option></select> '
                + '                  <button type="button" class="btn btn-sm btn-primary js-refresh-chart-bulan"><i class="fa fa-search"></i> Tampilkan</button>'
                + '                </div>'
                + '                <div style="position:relative; height:250px;"><canvas id="barChartBulan"></canvas></div>'
                + '              </div>'
                + '              <div class="chart tab-pane" id="grafik_per_tahun" style="padding:15px;">'
                + '                <div style="margin-bottom:12px; text-align:center;">'
                + '                  <select id="chartTahunSelect" class="form-control input-sm" style="width:auto; display:inline-block;"><option value="2025">2025</option><option value="2026" ' + (curYear === 2026 ? 'selected' : '') + '>2026</option></select> '
                + '                  <button type="button" class="btn btn-sm btn-primary js-refresh-chart-tahun"><i class="fa fa-search"></i> Tampilkan</button>'
                + '                </div>'
                + '                <div style="position:relative; height:250px;"><canvas id="barChartTahun"></canvas></div>'
                + '              </div>'
                + '            </div>'
                + '          </div></div>'
                + '        </div></div>'
                + '        <div class="col-md-6"><div class="box box-danger"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-line-chart"></i> Tren Top 5 Permasalahan (6 Bln Terakhir)</h3></div>'
                + '          <div class="box-body"><div style="position:relative; height:320px;"><canvas id="lineChartMasalah"></canvas></div></div>'
                + '        </div></div>'
                + '      </div>'
                + '    </div>'
                + '    <div class="tab-pane" id="tab_non_mpp">'
                + '      <div class="alert alert-info" style="margin-bottom:10px;"><i class="fa fa-info-circle"></i> Menampilkan daftar pasien rawat inap/jalan yang <strong>belum</strong> masuk ke dalam program MPP.</div>'
                + '      <div class="filter-status-container" style="display:flex; flex-wrap:wrap; align-items:center;">'
                + '        <strong>Filter Unit: </strong><div style="display:inline-block; margin-left:5px;">'
                + '          <label class="checkbox-inline"><input type="checkbox" id="filterUnitCalonAll" checked> Semua</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-calon" value="IGD" checked> IGD</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-calon" value="Poliklinik" checked> Rawat Jalan</label>'
                + '          <label class="checkbox-inline"><input type="checkbox" class="filter-unit-calon" value="Rawat Inap" checked> Rawat Inap</label>'
                + '        </div>' + buildRoomDropdown('chk-ruang-calon', 'chkAllRuangCalon', 'containerRuanganCalon', 'dropdownRuanganCalon') + '</div>'
                + '      <div class="table-responsive"><table id="tableCalonMpp" class="table table-bordered table-striped table-hover">'
                + '        <thead class="bg-aqua-active"><tr><th>No</th><th>No. Reg</th><th>Tgl Masuk</th><th>No. RM</th><th>Nama Pasien</th><th>Umur</th><th>JK</th><th>Diagnosis Awal</th><th>DPJP</th><th>Ruangan</th><th style="width:140px;">Aksi</th></tr></thead>'
                + '        <tbody>' + rowsCalon + '</tbody></table></div>'
                + '    </div>'
                + '  </div>'
                + '</div></div></div>'
                + '</section></div>';

            $('#simrsMainContent').html(html);
            this._initDashboardTables();
            this._initDashboardCharts();
        },

        _initDashboardTables: function () {
            var self = this;
            if (!$.fn.DataTable) return;
            var dtLang = {
                search: 'Cari Pasien / RM:',
                lengthMenu: 'Tampilkan _MENU_ baris',
                info: 'Menampilkan _START_ sampai _END_ dari total _TOTAL_ pasien',
                infoEmpty: 'Tidak ada data pasien',
                infoFiltered: '(disaring dari _MAX_ total pasien)',
                paginate: { first: 'Pertama', last: 'Terakhir', next: 'Lanjut', previous: 'Sebelum' }
            };

            this.dtMpp = $('#tablePasienMpp').DataTable({
                paging: true, lengthChange: true, searching: true, searchDelay: 350, ordering: true, info: true, autoWidth: false,
                language: dtLang,
                columnDefs: [{ targets: [11], visible: false }, { targets: [12], searchable: false, orderable: false }]
            });
            this.dtCalon = $('#tableCalonMpp').DataTable({
                paging: true, lengthChange: true, searching: true, searchDelay: 350, ordering: true, info: true, autoWidth: false,
                language: dtLang,
                columnDefs: [{ targets: [10], searchable: false, orderable: false }]
            });

            global.SimrsUatClient.attachDebouncedSearchHighlight(this.dtMpp, '#tablePasienMpp_filter', 'Cari No.Reg / RM / Nama / Ruangan...', '');
            global.SimrsUatClient.attachDebouncedSearchHighlight(this.dtCalon, '#tableCalonMpp_filter', 'Cari Calon Pasien / RM / Ruangan...', '');

            this.dtMpp.on('draw.dt', function () {
                global.SimrsUatClient.highlightTableMatches($('#tablePasienMpp tbody'), self.dtMpp.search(), 10);
            });
            this.dtCalon.on('draw.dt', function () {
                global.SimrsUatClient.highlightTableMatches($('#tableCalonMpp tbody'), self.dtCalon.search(), 9);
            });

            this.dtMpp.column(11).search('Aktif', false, false).draw();

            $('a[data-toggle="tab"]').on('shown.bs.tab', function () {
                $($.fn.dataTable.tables(true)).DataTable().columns.adjust();
            });
            $('#dropdownRuanganMpp, #dropdownRuanganCalon').on('click', function (e) { e.stopPropagation(); });

            function applyRoomFilter(tableObj, colIdx, allUnitSel, unitSel, wrapSel, allRoomSel, roomSel) {
                var checkedUnits = [];
                $(unitSel + ':checked').each(function () { checkedUnits.push($(this).val()); });
                if (!checkedUnits.length) {
                    tableObj.column(colIdx).search('^$', true, false).draw();
                    $(wrapSel).hide();
                    return;
                }
                var isRanap = checkedUnits.indexOf('Rawat Inap') !== -1;
                var terms = [];
                if (checkedUnits.indexOf('IGD') !== -1) terms.push('IGD');
                if (checkedUnits.indexOf('Poliklinik') !== -1) terms.push('Poliklinik');

                var checkedRooms = [];
                if (isRanap) {
                    $(wrapSel).css('display', 'inline-block');
                    $(roomSel + ':checked').each(function () { checkedRooms.push($(this).val()); });
                    $(allRoomSel).prop('checked', checkedRooms.length === $(roomSel).length && checkedRooms.length > 0);
                    terms.push(checkedRooms.length ? checkedRooms.join('|') : 'Ruang ');
                } else {
                    $(wrapSel).hide();
                    $(allRoomSel).prop('checked', false);
                    $(roomSel).prop('checked', false);
                }

                var allU = $(allUnitSel).is(':checked');
                var allR = (checkedRooms.length === 0 || checkedRooms.length === $(roomSel).length);
                if (allU && allR) tableObj.column(colIdx).search('', false, false).draw();
                else if (terms.length) tableObj.column(colIdx).search(terms.join('|'), true, false).draw();
                else tableObj.column(colIdx).search('^$', true, false).draw();
            }

            $('#filterUnitMppAll').on('change', function () {
                $('.filter-unit-mpp').prop('checked', $(this).is(':checked'));
                applyRoomFilter(self.dtMpp, 10, '#filterUnitMppAll', '.filter-unit-mpp', '#containerRuanganMpp', '#chkAllRuangMpp', '.chk-ruang-mpp');
            });
            $('.filter-unit-mpp').on('change', function () {
                $('#filterUnitMppAll').prop('checked', $('.filter-unit-mpp:not(:checked)').length === 0);
                applyRoomFilter(self.dtMpp, 10, '#filterUnitMppAll', '.filter-unit-mpp', '#containerRuanganMpp', '#chkAllRuangMpp', '.chk-ruang-mpp');
            });
            $('#chkAllRuangMpp').on('change', function () {
                $('.chk-ruang-mpp').prop('checked', $(this).is(':checked'));
                applyRoomFilter(self.dtMpp, 10, '#filterUnitMppAll', '.filter-unit-mpp', '#containerRuanganMpp', '#chkAllRuangMpp', '.chk-ruang-mpp');
            });
            $('.chk-ruang-mpp').on('change', function () {
                applyRoomFilter(self.dtMpp, 10, '#filterUnitMppAll', '.filter-unit-mpp', '#containerRuanganMpp', '#chkAllRuangMpp', '.chk-ruang-mpp');
            });

            $('#filterUnitCalonAll').on('change', function () {
                $('.filter-unit-calon').prop('checked', $(this).is(':checked'));
                applyRoomFilter(self.dtCalon, 9, '#filterUnitCalonAll', '.filter-unit-calon', '#containerRuanganCalon', '#chkAllRuangCalon', '.chk-ruang-calon');
            });
            $('.filter-unit-calon').on('change', function () {
                $('#filterUnitCalonAll').prop('checked', $('.filter-unit-calon:not(:checked)').length === 0);
                applyRoomFilter(self.dtCalon, 9, '#filterUnitCalonAll', '.filter-unit-calon', '#containerRuanganCalon', '#chkAllRuangCalon', '.chk-ruang-calon');
            });
            $('#chkAllRuangCalon').on('change', function () {
                $('.chk-ruang-calon').prop('checked', $(this).is(':checked'));
                applyRoomFilter(self.dtCalon, 9, '#filterUnitCalonAll', '.filter-unit-calon', '#containerRuanganCalon', '#chkAllRuangCalon', '.chk-ruang-calon');
            });
            $('.chk-ruang-calon').on('change', function () {
                applyRoomFilter(self.dtCalon, 9, '#filterUnitCalonAll', '.filter-unit-calon', '#containerRuanganCalon', '#chkAllRuangCalon', '.chk-ruang-calon');
            });

            $('.btn-filter-status').on('click', function () {
                var st = $(this).data('status');
                $('.btn-filter-status').removeClass('btn-primary').addClass('btn-default');
                $(this).removeClass('btn-default').addClass('btn-primary');
                if (st === 'Aktif') $('#judulStatusMpp').html('<i class="fa fa-list-alt"></i> Menampilkan Daftar: Pasien Aktif MPP');
                else if (st === 'Selesai') $('#judulStatusMpp').html('<i class="fa fa-check-circle text-success"></i> Menampilkan Daftar: Pasien Selesai MPP');
                else $('#judulStatusMpp').html('<i class="fa fa-times-circle text-danger"></i> Menampilkan Daftar: Pasien Batal MPP');
                self.dtMpp.column(11).search(st, false, false).draw();
            });
        },

        _computeChartData: function (bulanNum, tahunNum) {
            var seed = this.seedPayload.chart_history_seed || {};
            var baruBulan = new Array(31).fill(0);
            var baruTahun = (tahunNum === 2025)
                ? (seed.baru_tahun_2025 || new Array(12).fill(0)).slice()
                : (seed.baru_tahun_2026 || new Array(12).fill(0)).slice();

            this.state.patients_mpp.forEach(function (p) {
                var d = new Date(String(p.tgl_aktif_mpp || '').replace(' ', 'T'));
                if (isNaN(d.getTime())) return;
                if (d.getFullYear() === tahunNum) {
                    baruTahun[d.getMonth()] = (baruTahun[d.getMonth()] || 0) + 1;
                    if ((d.getMonth() + 1) === bulanNum) {
                        baruBulan[d.getDate() - 1] = (baruBulan[d.getDate() - 1] || 0) + 1;
                    }
                }
            });

            var keys = seed.masalah_keys || [];
            var keyToIdx = {};
            keys.forEach(function (k, i) { keyToIdx[k] = i; });
            var base = seed.masalah_baseline || {};
            var masalah = {
                biaya: (base.biaya || [0, 0, 0, 0, 0, 0]).slice(),
                patuh: (base.patuh || [0, 0, 0, 0, 0, 0]).slice(),
                medis: (base.medis || [0, 0, 0, 0, 0, 0]).slice(),
                keluarga: (base.keluarga || [0, 0, 0, 0, 0, 0]).slice(),
                transportasi: (base.transportasi || [0, 0, 0, 0, 0, 0]).slice(),
                lainnya: (base.lainnya || [0, 0, 0, 0, 0, 0]).slice()
            };

            this.state.hal2_list.forEach(function (h2) {
                var ym = String(h2.tgl_pengkajian || '').substring(0, 7);
                if (typeof keyToIdx[ym] === 'undefined') return;
                var idx = keyToIdx[ym];
                (h2.identifikasi_selected || []).forEach(function (idRaw) {
                    var idI = Number(idRaw);
                    if (idI === 57) masalah.biaya[idx]++;
                    else if (idI === 54) masalah.patuh[idx]++;
                    else if ([52, 53, 55, 59].indexOf(idI) !== -1) masalah.medis[idx]++;
                    else if ([56, 58].indexOf(idI) !== -1) masalah.keluarga[idx]++;
                    else if (idI === 60) masalah.transportasi[idx]++;
                    else if (idI === 61) masalah.lainnya[idx]++;
                });
                if (String(h2.masalah_baru || '').trim() !== '') masalah.lainnya[idx]++;
            });

            return {
                baru_bulan: baruBulan,
                baru_tahun: baruTahun,
                masalah_labels: seed.masalah_labels || ['B-5', 'B-4', 'B-3', 'B-2', 'B-1', 'Ini'],
                masalah: masalah
            };
        },

        _initDashboardCharts: function () {
            if (typeof global.Chart === 'undefined') return;
            if (typeof global.ChartDataLabels !== 'undefined') {
                global.Chart.register(global.ChartDataLabels);
            }
            var self = this;
            var bSel = Number($('#chartBulanSelect').val() || (this.getSimDateObj().getMonth() + 1));
            var ySel = Number($('#chartBulanTahun').val() || this.getSimDateObj().getFullYear());
            var yTab = Number($('#chartTahunSelect').val() || this.getSimDateObj().getFullYear());

            function renderBulan(m, y) {
                var stats = self._computeChartData(m, y);
                if (self.charts.bulan) self.charts.bulan.destroy();
                var ctx = document.getElementById('barChartBulan');
                if (!ctx) return;
                self.charts.bulan = new global.Chart(ctx.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: Array.from({ length: 31 }, function (_, i) { return i + 1; }),
                        datasets: [
                            { type: 'line', label: 'Trend', borderColor: '#f39c12', backgroundColor: '#f39c12', borderWidth: 2, fill: false, tension: 0.3, data: stats.baru_bulan, datalabels: { display: false } },
                            { type: 'bar', label: 'Pasien Baru', backgroundColor: '#00a65a', borderColor: '#00a65a', data: stats.baru_bulan, datalabels: { display: true, anchor: 'end', align: 'top', color: '#00a65a', font: { weight: 'bold' } } }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { datalabels: { display: false } }, scales: { y: { beginAtZero: true, grace: '20%' } } }
                });
            }

            function renderTahun(y) {
                var stats = self._computeChartData(bSel, y);
                if (self.charts.tahun) self.charts.tahun.destroy();
                var ctx = document.getElementById('barChartTahun');
                if (!ctx) return;
                self.charts.tahun = new global.Chart(ctx.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'],
                        datasets: [
                            { type: 'line', label: 'Trend', borderColor: '#f39c12', backgroundColor: '#f39c12', borderWidth: 2, fill: false, tension: 0.3, data: stats.baru_tahun, datalabels: { display: false } },
                            { type: 'bar', label: 'Pasien Baru', backgroundColor: '#00c0ef', borderColor: '#00c0ef', data: stats.baru_tahun, datalabels: { display: true, anchor: 'end', align: 'top', color: '#00c0ef', font: { weight: 'bold' } } }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { datalabels: { display: false } }, scales: { y: { beginAtZero: true, grace: '20%' } } }
                });
            }

            renderBulan(bSel, ySel);
            renderTahun(yTab);

            var statsAll = this._computeChartData(bSel, ySel);
            if (this.charts.masalah) this.charts.masalah.destroy();
            var ctxM = document.getElementById('lineChartMasalah');
            if (ctxM) {
                this.charts.masalah = new global.Chart(ctxM.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: statsAll.masalah_labels,
                        datasets: [
                            { label: 'Biaya / Finansial', backgroundColor: 'rgba(245,105,84,0.1)', borderColor: '#f56954', pointBackgroundColor: '#f56954', fill: true, data: statsAll.masalah.biaya, tension: 0.3 },
                            { label: 'Tidak Patuh Obat', backgroundColor: 'rgba(0,166,90,0.1)', borderColor: '#00a65a', pointBackgroundColor: '#00a65a', fill: true, data: statsAll.masalah.patuh, tension: 0.3 },
                            { label: 'Kompleksitas Medis', backgroundColor: 'rgba(243,156,18,0.1)', borderColor: '#f39c12', pointBackgroundColor: '#f39c12', fill: true, data: statsAll.masalah.medis, tension: 0.3 },
                            { label: 'Kurang Dukungan Keluarga', backgroundColor: 'rgba(0,192,239,0.1)', borderColor: '#00c0ef', pointBackgroundColor: '#00c0ef', fill: true, data: statsAll.masalah.keluarga, tension: 0.3 },
                            { label: 'Kendala Transportasi', backgroundColor: 'rgba(96,92,168,0.1)', borderColor: '#605ca8', pointBackgroundColor: '#605ca8', fill: true, data: statsAll.masalah.transportasi, tension: 0.3 },
                            { label: 'Lainnya', backgroundColor: 'rgba(210,214,222,0.1)', borderColor: '#94a3b8', pointBackgroundColor: '#94a3b8', fill: true, data: statsAll.masalah.lainnya, tension: 0.3 }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { datalabels: { display: false }, tooltip: { mode: 'index', intersect: false } }, scales: { y: { beginAtZero: true } } }
                });
            }

            $('.js-refresh-chart-bulan').off('click').on('click', function () {
                renderBulan(Number($('#chartBulanSelect').val()), Number($('#chartBulanTahun').val()));
            });
            $('.js-refresh-chart-tahun').off('click').on('click', function () {
                renderTahun(Number($('#chartTahunSelect').val()));
            });
        },

        // =========================================================================
        // VIEW 2: FORM TERPADU (FORM A, FORM B, CETAK, OPERAN)
        // =========================================================================
        renderFormTerpadu: function (noReg, activeTab) {
            var self = this;
            var pasien = this.state.patients_mpp.find(function (p) { return p.no_reg === noReg; });
            if (!pasien) {
                $('#simrsMainContent').html('<div class="content-wrapper"><section class="content"><div class="alert alert-danger">Data pasien tidak ditemukan. <button class="btn btn-xs btn-default js-nav-action" data-nav="mpp_dashboard">Kembali ke Dashboard</button></div></section></div>');
                return;
            }

            var acct = global.MppAccountsEngine.getActiveAccount();
            var uidLogin = acct ? Number(acct.id_pegawai_sim) : 1001;
            var simTodayYmd = this.getSimTodayYmd();

            var allHal1 = this.state.hal1_list.filter(function (h) { return h.no_reg === noReg; })
                .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
            var allHal2 = this.state.hal2_list.filter(function (h) { return h.no_reg === noReg; })
                .sort(function (a, b) { return new Date(b.tgl_pengkajian) - new Date(a.tgl_pengkajian); });
            var formBHist = this.state.form_b_list.filter(function (b) { return b.no_reg === noReg; })
                .sort(function (a, b) { return new Date(b.tgl_implementasi) - new Date(a.tgl_implementasi); });
            var operanList = this.state.operan_list.filter(function (o) { return o.no_reg === noReg; })
                .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });

            var myHal1 = allHal1.find(function (h) { return Number(h.id_petugas) === uidLogin; }) || null;
            var myHal2List = allHal2.filter(function (h) { return Number(h.id_petugas) === uidLogin; });
            var myLastHal2 = myHal2List[0] || null;
            var canCreateNewHal2 = !myLastHal2 || (String(myLastHal2.tgl_pengkajian).substring(0, 10) < simTodayYmd);

            var terminatedIds = [];
            formBHist.forEach(function (fb) {
                var arr = [];
                try { arr = typeof fb.json_terminasi === 'string' ? JSON.parse(fb.json_terminasi || '[]') : (fb.json_terminasi || []); } catch (e) {}
                arr.forEach(function (id) {
                    var n = Number(id);
                    if (terminatedIds.indexOf(n) === -1) terminatedIds.push(n);
                });
            });

            var sourceHal1 = myHal1 || allHal1[0] || null;
            var sourceHal2 = myLastHal2 || allHal2[0] || null;
            var isTeamSourceHal2 = (!myLastHal2 && !!sourceHal2);

            // Bangun active_issues & active_plans untuk Modal Form B (identik Sb_mpp_v2_1.php L274-L338)
            var activeIssues = [];
            var activePlans = [];
            if (sourceHal2) {
                var ketId = sourceHal2.keterangan_identifikasi || {};
                (sourceHal2.identifikasi_selected || []).forEach(function (idVal) {
                    var idM = Number(idVal);
                    if (terminatedIds.indexOf(idM) === -1) {
                        var m = self.masterById[idM];
                        var nm = m ? m.nama_opsi : ('Masalah #' + idM);
                        var tamb = ketId[idM] || ketId[String(idM)] ? (' (' + (ketId[idM] || ketId[String(idM)]) + ')') : '';
                        activeIssues.push({ id: idM, nama: nm + tamb });
                    }
                });
                if (sourceHal2.masalah_baru && String(sourceHal2.masalah_baru).trim() !== '' && terminatedIds.indexOf(9999) === -1) {
                    activeIssues.push({ id: 9999, nama: sourceHal2.masalah_baru });
                }
                var ketPe = sourceHal2.keterangan_perencanaan || {};
                (sourceHal2.perencanaan_selected || []).forEach(function (idVal) {
                    var idM = Number(idVal);
                    var m = self.masterById[idM];
                    var nm = m ? m.nama_opsi : ('Perencanaan #' + idM);
                    var tamb = ketPe[idM] || ketPe[String(idM)] ? (' (' + (ketPe[idM] || ketPe[String(idM)]) + ')') : '';
                    activePlans.push({ id: idM, nama: nm + tamb });
                });
            }

            this._currentFormContext = {
                pasien: pasien,
                allHal1: allHal1,
                allHal2: allHal2,
                myHal1: myHal1,
                myLastHal2: myLastHal2,
                canCreateNewHal2: canCreateNewHal2,
                sourceHal1: sourceHal1,
                sourceHal2: sourceHal2,
                isTeamSourceHal1: (!myHal1 && !!sourceHal1),
                isTeamSourceHal2: isTeamSourceHal2,
                formBHist: formBHist,
                terminatedIds: terminatedIds,
                activeIssues: activeIssues,
                activePlans: activePlans
            };

            global._activeIssues = activeIssues;
            global._activePlans = activePlans;
            global._activeIssuesSource = {
                has_source: !!sourceHal2,
                is_team_source: isTeamSourceHal2,
                petugas: sourceHal2 ? (sourceHal2.nama_petugas_mpp || 'Petugas MPP') : '',
                tgl_pengkajian: sourceHal2 ? fmtDmyHi(sourceHal2.tgl_pengkajian) : ''
            };
            global._masterImplementasiGrouped = this.seedPayload.master_implementasi_grouped || [];
            global._masterImplementasi = [];
            global._masterImplementasiGrouped.forEach(function (g) {
                (g.items || []).forEach(function (it) { global._masterImplementasi.push(it); });
            });
            global._terminatedIds = terminatedIds;

            var alurStr = (pasien.riwayat_ruangan && pasien.riwayat_ruangan.length > 1)
                ? '<br><small class="text-muted"><i class="fa fa-road"></i> Alur: ' + esc(pasien.riwayat_ruangan.map(function (r) { return r.nama_ruangan; }).join(' \u2192 ')) + '</small>'
                : '';

            var stCls = pasien.status_mpp === 'Aktif' ? 'success' : (pasien.status_mpp === 'Selesai' ? 'info' : 'danger');
            var curAcctKey = (global.MppAccountsEngine.getActiveAccount() || {}).acct_key || '';
            var operanHtml = operanList.length
                ? operanList.map(function (op) {
                    var readArr = Array.isArray(op.dibaca_oleh) ? op.dibaca_oleh : [];
                    var targetKey = String(op.penerima_acct_key || '');
                    var isFromOther = (op.pengirim_acct_key && op.pengirim_acct_key !== curAcctKey);
                    var isUnread = curAcctKey && isFromOther && readArr.indexOf(curAcctKey) === -1 && (!targetKey || targetKey === curAcctKey);
                    var routeBadge = (op.ruangan_asal || op.ruangan_tujuan)
                        ? ' <span class="label label-info" style="margin-left:6px; font-weight:normal;">' + esc((op.ruangan_asal || op.nama_ruangan || '-') + ' \u2192 ' + (op.ruangan_tujuan || '-')) + '</span>'
                        : (op.nama_ruangan ? ' <span class="label label-info" style="margin-left:6px; font-weight:normal;">' + esc(op.nama_ruangan) + ' (' + esc(op.no_reg) + ')</span>' : '');
                    var ackBtn = isUnread
                        ? '<button type="button" class="btn btn-xs btn-success js-ack-operan" data-idop="' + esc(op.id_operan) + '" style="margin-top:6px;"><i class="fa fa-check"></i> Tandai Diterima / Dibaca</button>'
                        : '';
                    return '<div class="' + (isUnread ? 'operan-unread-card' : '') + '" style="border-left:3px solid #dd4b39; background:#fff; padding:8px 12px; margin-bottom:8px; border-radius:3px; box-shadow:0 1px 2px rgba(0,0,0,0.05);">'
                        + '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:12px; color:#555; margin-bottom:4px;">'
                        + '<span><strong><i class="fa fa-user-circle-o text-red"></i> ' + esc(op.nama_pegawai) + '</strong>'
                        + routeBadge
                        + (isUnread ? ' <span class="label label-danger" style="margin-left:4px;"><i class="fa fa-bell"></i> BELUM DIBACA</span>' : '')
                        + '</span>'
                        + '<span class="text-muted"><span class="label label-default">' + esc(op.bagian_tugas || 'Petugas MPP') + '</span> <i class="fa fa-clock-o" style="margin-left:6px;"></i> ' + esc(fmtDmyHi(op.created_at)) + '</span>'
                        + '</div><div style="font-size:13px; color:#222; white-space:pre-line;">' + esc(op.catatan_handover) + '</div>'
                        + ackBtn + '</div>';
                }).join('')
                : '<p class="text-muted" style="margin:0; font-style:italic;"><i class="fa fa-info-circle"></i> Belum ada catatan operan / handover untuk episode perawatan pasien ini.</p>';

            var masterMpp = this.seedPayload.master_mpp || {};

            // --- TAB 1: FORM A HAL 1 ---
            var hal1Btn = !myHal1
                ? '<button type="button" class="btn btn-success btn-xs pull-right js-open-form-a" data-mode="CREATE_NEW" style="position:absolute; right:45px; top:10px;"><i class="fa fa-plus"></i> Buat Form A Baru</button>'
                : '<button type="button" class="btn btn-warning btn-xs pull-right js-edit-form-a-hal1" style="position:absolute; right:45px; top:10px;"><i class="fa fa-edit"></i> Edit Form A</button>';

            var hal1Cards = '';
            if (!allHal1.length) {
                hal1Cards = '<div class="alert alert-warning" style="margin-bottom:0;"><h4><i class="icon fa fa-info"></i> Belum Ada Form A Halaman 1</h4><p>Silakan klik tombol <strong>"Buat Form A Baru"</strong> di sudut kanan atas.</p></div>';
            } else {
                hal1Cards = allHal1.map(function (h1, idx) {
                    var kritMap = {};
                    var ketObj = h1.keterangan_tambahan || {};
                    (h1.kriteria_selected || []).forEach(function (idk) {
                        kritMap[Number(idk)] = ketObj[idk] || ketObj[String(idk)] || '';
                    });
                    function renderKatTable(katObj, bgColor, judul) {
                        var body = '';
                        var noK = 1;
                        Object.keys(katObj || {}).forEach(function (kat) {
                            body += '<strong style="color:#333; display:block; margin-top:' + (noK > 1 ? '10px' : '0') + '; margin-bottom:3px;">' + noK + '. ' + esc(kat) + '</strong>';
                            katObj[kat].forEach(function (it) {
                                var idM = Number(it.id_mpp_master);
                                if (typeof kritMap[idM] !== 'undefined') {
                                    body += '<div style="margin-bottom:4px; display:flex; align-items:flex-start; padding-left:14px;"><i class="fa fa-check-square text-purple" style="font-size:13px; margin-right:6px; margin-top:2px;"></i><div style="flex:1; color:#333;">'
                                        + esc(it.nama_opsi)
                                        + (kritMap[idM] ? '<span style="font-style:italic; color:#666;"> (' + esc(kritMap[idM]) + ')</span>' : '')
                                        + '</div></div>';
                                } else {
                                    body += '<div style="margin-bottom:4px; display:flex; align-items:flex-start; padding-left:14px; color:#ccc;"><i class="fa fa-square-o" style="font-size:13px; margin-right:6px; margin-top:2px;"></i><div>' + esc(it.nama_opsi) + '</div></div>';
                                }
                            });
                            noK++;
                        });
                        return '<table class="table table-bordered table-condensed" style="background:#fff; font-size:12px; margin-bottom:0;"><thead><tr style="background:' + bgColor + '; color:#fff;"><th style="text-align:center;">' + judul + '</th></tr></thead><tbody><tr><td style="padding:10px;">' + body + '</td></tr></tbody></table>';
                    }
                    var isUpd = h1.updated_at && h1.updated_at !== h1.created_at;
                    var editMineBtn = (Number(h1.id_petugas) === uidLogin)
                        ? '<button type="button" class="btn btn-warning btn-sm js-edit-form-a-hal1"><i class="fa fa-edit"></i> Edit Milik Saya (Hal 1)</button>'
                        : '';
                    return '<div class="panel box box-primary" style="margin-bottom:15px; border:1px solid #d2d6de; box-shadow:none;">'
                        + '<div class="box-header with-border" style="background:#f9f9f9; padding:10px 15px;">'
                        + '  <h4 class="box-title" style="font-size:13px; width:100%;"><a data-toggle="collapse" href="#collapse_hal1_' + h1.id_hal1 + '" style="display:block; text-decoration:none; color:#333;">'
                        + '    <i class="fa fa-calendar text-blue"></i> <strong>' + (allHal1.length - idx) + '. Kajian Hal 1 &mdash; Tgl ' + esc(fmtDmyHi(h1.created_at)) + '</strong>'
                        + '    <span class="label label-info" style="margin-left:6px; font-weight:normal;">' + esc(h1.nama_ruangan_entri || '-') + ' (' + esc(h1.no_reg) + ')</span>'
                        + '    <i class="fa fa-angle-down pull-right" style="margin-top:3px;"></i>'
                        + '    <span class="pull-right text-muted" style="font-weight:normal; font-size:12px; margin-right:15px;"><i class="fa fa-user-md"></i> ' + esc(h1.nama_petugas_mpp) + '</span>'
                        + '  </a></h4>'
                        + '</div>'
                        + '<div id="collapse_hal1_' + h1.id_hal1 + '" class="panel-collapse collapse ' + (idx === 0 ? 'in' : '') + '"><div class="box-body" style="padding:15px;">'
                        + '  <div class="row"><div class="col-md-6" style="padding-right:5px;">' + renderKatTable(masterMpp.skrining, '#9b59b6', '1. Identifikasi / Skrining Pasien') + '</div>'
                        + '  <div class="col-md-6" style="padding-left:5px;">' + renderKatTable(masterMpp.asesmen, '#9b59b6', '2. Asesmen Manajemen Pelayanan Pasien') + '</div></div>'
                        + '  <div class="well well-sm" style="background:#f9f2fd; border:1px solid #dcb1f4; margin-top:10px;"><div class="row">'
                        + '    <div class="col-md-7"><strong style="font-size:12px; color:#605ca8;"><i class="fa ' + (isUpd ? 'fa-pencil' : 'fa-lock') + '"></i> STATUS: ' + (isUpd ? 'DIPERBAHARUI' : 'SUDAH DIISI') + '</strong><br><small class="text-muted">' + (isUpd ? 'Diupdate pada ' : 'Dibuat pada ') + esc(fmtDmyHi(isUpd ? h1.updated_at : h1.created_at)) + ' oleh ' + esc(h1.nama_petugas_mpp) + '</small></div>'
                        + '    <div class="col-md-5 text-right">' + editMineBtn + '</div>'
                        + '  </div></div>'
                        + '</div></div></div>';
                }).join('');
            }

            // --- TAB 1: FORM A HAL 2 ---
            var hal2ActionBtn = '';
            if (!myHal1) {
                hal2ActionBtn = '<span class="label label-default pull-right" style="position:absolute; right:45px; top:12px; font-weight:normal; font-size:11px; padding:4px 8px;" title="Anda harus membuat dan menyimpan Form A Halaman 1 milik Anda terlebih dahulu"><i class="fa fa-lock"></i> Menunggu Form A Hal 1 Anda</span>';
            } else if (canCreateNewHal2) {
                hal2ActionBtn = '<button type="button" class="btn btn-success btn-xs pull-right js-open-form-a-hal2" data-mode="APPEND_HAL2" style="position:absolute; right:45px; top:10px;"><i class="fa fa-plus-circle"></i> Buat Hal 2 Baru</button>';
            } else {
                hal2ActionBtn = '<button type="button" class="btn btn-warning btn-xs pull-right js-open-form-a-hal2" data-mode="EDIT_HAL2" style="position:absolute; right:45px; top:10px;"><i class="fa fa-edit"></i> Edit Hari Ini (Hal 2)</button>';
            }

            var hal2LockAlert = !myHal1
                ? '<div class="alert alert-warning" style="margin-bottom:15px; border-left:4px solid #f39c12;"><h5 style="margin-top:0; font-weight:bold;"><i class="fa fa-exclamation-triangle"></i> Form A Halaman 1 Belum Anda Buat</h5><p style="margin-bottom:0; font-size:12.5px;">Sesuai regulasi MPP, Anda harus membuat dan menyimpan <strong>Form A Halaman 1</strong> milik Anda terlebih dahulu sebelum dapat menyusun atau menambah Halaman 2 (Identifikasi Masalah &amp; Perencanaan).</p></div>'
                : '';

            var hal2Cards = '';
            if (!allHal2.length) {
                hal2Cards = '<div class="text-center" style="padding:30px 15px; border:2px dashed #00a65a; background:#f9fff9; border-radius:5px;"><h4 style="color:#00a65a; font-weight:bold;">Halaman 2 Belum Diisi</h4>'
                    + (!myHal1 ? '<p class="text-muted">Buat Form A Halaman 1 Anda terlebih dahulu.</p>' : '<button type="button" class="btn btn-success js-open-form-a-hal2" data-mode="APPEND_HAL2"><i class="fa fa-plus-circle"></i> Buat Hal 2 Baru</button>')
                    + '</div>';
            } else {
                hal2Cards = allHal2.map(function (h2, idx) {
                    var idSel = (h2.identifikasi_selected || []).map(Number);
                    var peSel = (h2.perencanaan_selected || []).map(Number);
                    var ketId = h2.keterangan_identifikasi || {};
                    var ketPe = h2.keterangan_perencanaan || {};

                    function renderHal2List(katObj, selectedArr, ketMap) {
                        var out = '';
                        Object.keys(katObj || {}).forEach(function (kat) {
                            katObj[kat].forEach(function (it) {
                                var idM = Number(it.id_mpp_master);
                                var chk = selectedArr.indexOf(idM) !== -1;
                                var ketVal = ketMap[idM] || ketMap[String(idM)] || '';
                                out += '<div style="margin-bottom:5px; display:flex; align-items:flex-start; opacity:' + (chk ? '1' : '0.4') + ';">'
                                    + '<i class="' + (chk ? 'fa fa-check-square text-success' : 'fa fa-square-o text-muted') + '" style="font-size:14px; margin-right:8px; margin-top:2px;"></i>'
                                    + '<div style="flex:1; font-weight:' + (chk ? 'bold' : 'normal') + '; color:' + (chk ? '#333' : '#777') + ';">' + esc(it.nama_opsi)
                                    + (chk && ketVal ? ' <span class="text-danger" style="margin-left:5px; border-bottom:1px dotted #dd4b39;">' + esc(ketVal) + '</span>' : '')
                                    + '</div></div>';
                            });
                        });
                        return out;
                    }

                    var isUpd = h2.updated_at && h2.updated_at !== h2.created_at;
                    var editH2Btn = (Number(h2.id_petugas) === uidLogin && myLastHal2 && h2.id_hal2 === myLastHal2.id_hal2 && !canCreateNewHal2)
                        ? '<button type="button" class="btn btn-warning btn-sm js-open-form-a-hal2" data-mode="EDIT_HAL2"><i class="fa fa-edit"></i> Edit Milik Saya (Hal 2)</button>'
                        : '';

                    return '<div class="panel box box-success" style="margin-bottom:10px; border:1px solid #d2d6de; box-shadow:none;">'
                        + '<div class="box-header with-border" style="background:#f9f9f9; padding:10px 15px;"><h4 class="box-title" style="font-size:13px; width:100%;"><a data-toggle="collapse" href="#collapse_hal2_' + h2.id_hal2 + '" style="display:block; text-decoration:none; color:#333;">'
                        + '<i class="fa fa-calendar text-green"></i> <strong>' + (allHal2.length - idx) + '. Kajian Hal 2 &mdash; Tgl ' + esc(fmtDmyHi(h2.tgl_pengkajian)) + '</strong>'
                        + '<span class="label label-info" style="margin-left:6px; font-weight:normal;">' + esc(h2.nama_ruangan_entri || '-') + ' (' + esc(h2.no_reg) + ')</span>'
                        + '<i class="fa fa-angle-down pull-right" style="margin-top:3px;"></i>'
                        + '<span class="pull-right text-muted" style="font-weight:normal; font-size:12px; margin-right:15px;"><i class="fa fa-user-md"></i> ' + esc(h2.nama_petugas_mpp) + '</span>'
                        + '</a></h4></div>'
                        + '<div id="collapse_hal2_' + h2.id_hal2 + '" class="panel-collapse collapse ' + (idx === 0 ? 'in' : '') + '"><div class="box-body" style="padding:15px;">'
                        + '<table class="table table-bordered table-condensed" style="background:#fff; font-size:13px; margin-bottom:0;">'
                        + '<thead><tr style="background:#5cb85c; color:#fff;"><th style="text-align:center;">IDENTIFIKASI MASALAH</th></tr></thead><tbody><tr><td style="padding:10px;">' + renderHal2List(masterMpp.identifikasi, idSel, ketId) + '</td></tr></tbody>'
                        + '<thead><tr style="background:#5cb85c; color:#fff;"><th style="text-align:center;">PERENCANAAN</th></tr></thead><tbody><tr><td style="padding:10px;">' + renderHal2List(masterMpp.perencanaan, peSel, ketPe) + '</td></tr></tbody>'
                        + (h2.masalah_baru ? '<thead><tr style="background:#5cb85c; color:#fff;"><th style="text-align:center;">IDENTIFIKASI MASALAH BARU</th></tr></thead><tbody><tr><td style="padding:10px;"><div style="white-space:pre-wrap; font-weight:bold;">' + esc(h2.masalah_baru) + '</div></td></tr></tbody>' : '')
                        + '</table>'
                        + '<div class="well well-sm" style="background:#f0fdf4; border:1px solid #bbf7d0; margin-top:12px;"><div class="row">'
                        + '  <div class="col-md-7"><strong style="font-size:12px; color:#00a65a;"><i class="fa ' + (isUpd ? 'fa-pencil' : 'fa-lock') + '"></i> STATUS: ' + (isUpd ? 'DIPERBAHARUI' : 'SUDAH DIISI') + '</strong><br><small class="text-muted">' + (isUpd ? 'Diupdate pada ' : 'Dibuat pada ') + esc(fmtDmyHi(isUpd ? h2.updated_at : h2.created_at)) + ' oleh ' + esc(h2.nama_petugas_mpp) + '</small></div>'
                        + '  <div class="col-md-5 text-right">' + editH2Btn + '</div>'
                        + '</div></div></div></div></div>';
                }).join('');
            }

            // --- TAB 2: FORM B ---
            var formBCards = '';
            if (!formBHist.length) {
                formBCards = '<div class="text-center" style="padding:30px; color:#999;"><i class="fa fa-file-text-o" style="font-size:48px; margin-bottom:15px; color:#ccc;"></i><p>Belum ada catatan implementasi Form B.<br>Klik tombol di bawah ini untuk mulai mengisi.</p><button type="button" class="btn btn-success btn-lg js-check-create-form-b"><i class="fa fa-plus-circle"></i> Buat Kajian Form B Baru</button></div>';
            } else {
                formBCards = formBHist.map(function (fb, idx) {
                    var cat = {};
                    try { cat = typeof fb.catatan_implementasi === 'string' ? JSON.parse(fb.catatan_implementasi || '{}') : (fb.catatan_implementasi || {}); } catch (e) {}
                    var term = [];
                    try { term = typeof fb.json_terminasi === 'string' ? JSON.parse(fb.json_terminasi || '[]') : (fb.json_terminasi || []); } catch (e) {}
                    var canEditB = (Number(fb.id_petugas) === uidLogin && String(fb.tgl_implementasi || '').substring(0, 10) === simTodayYmd);
                    var isUpdB = fb.updated_at && fb.updated_at !== fb.created_at;

                    return '<div class="box box-solid border ' + (idx > 0 ? 'collapsed-box' : '') + '" style="border:1px solid #ddd; box-shadow:none; margin-bottom:15px;">'
                        + '<div class="box-header" style="padding:8px 10px; background:#dff0d8; border-bottom:1px solid #d6e9c6; cursor:pointer;" data-widget="collapse">'
                        + '  <h3 class="box-title" style="font-size:13px; color:#3c763d;"><i class="fa fa-calendar-check-o"></i> <strong>' + (idx + 1) + '. Form B &mdash; ' + esc(fmtDmyHi(fb.tgl_implementasi)) + '</strong>'
                        + '  <span class="label label-info" style="margin-left:6px; font-weight:normal;">' + esc(fb.nama_ruangan_entri || '-') + '</span>'
                        + '  <span style="font-weight:normal; margin-left:10px; font-size:12px; color:#555;"><i class="fa fa-user"></i> Diisi oleh: ' + esc(fb.nama_petugas_mpp) + '</span>'
                        + (term.length ? ' <span class="label label-danger" style="margin-left:8px; font-size:11px;"><i class="fa fa-flag-checkered"></i> Ada Terminasi</span>' : '')
                        + '  </h3>'
                        + '  <div class="box-tools pull-right">'
                        + (canEditB ? '<button type="button" class="btn btn-xs btn-warning js-edit-form-b" data-idfb="' + fb.id_form_b + '" style="margin-right:5px;"><i class="fa fa-edit"></i> Edit</button>' : '')
                        + '  <button type="button" class="btn btn-box-tool js-toggle-box-collapse" style="color:#3c763d;"><i class="fa ' + (idx > 0 ? 'fa-plus' : 'fa-minus') + '"></i></button></div>'
                        + '</div>'
                        + '<div class="box-body mpp-readonly-pills" style="padding:12px; font-size:13px;' + (idx > 0 ? ' display:none;' : '') + '">'
                        + (cat.masalah ? '<p><strong><i class="fa fa-exclamation-circle text-red"></i> Masalah:</strong><br><span style="margin-left:16px;">' + cat.masalah + '</span></p>' : '')
                        + (cat.perencanaan ? '<p style="margin-top:8px;"><strong><i class="fa fa-list-ul text-blue"></i> Perencanaan:</strong><br><span style="margin-left:16px;">' + cat.perencanaan + '</span></p>' : '')
                        + (cat.implementasi ? '<p style="margin-top:8px;"><strong><i class="fa fa-check-circle text-green"></i> Implementasi:</strong><br><span style="margin-left:16px;">' + cat.implementasi + '</span></p>' : '')
                        + (term.length ? '<div class="alert alert-danger" style="padding:6px 10px; margin-top:8px; font-size:12px;"><i class="fa fa-flag-checkered"></i> <strong>Masalah yang diterminasi (ID):</strong> ' + term.map(function (id) { return '#' + id; }).join(', ') + '</div>' : '')
                        + '<div style="margin-top:12px; padding:10px; border-top:1px dashed #d6e9c6; background:#f9fdf9; border-radius:4px;">'
                        + '  <strong style="font-size:12px; color:' + (isUpdB ? '#f39c12' : '#3c763d') + ';"><i class="fa ' + (isUpdB ? 'fa-pencil' : 'fa-lock') + '"></i> STATUS: ' + (isUpdB ? 'DIPERBAHARUI' : 'SUDAH DIISI') + '</strong><br>'
                        + '  <small class="text-muted">' + (isUpdB ? 'Diupdate pada ' : 'Dibuat pada ') + esc(fmtDmyHi(isUpdB ? fb.updated_at : fb.created_at)) + ' oleh ' + esc(fb.nama_petugas_mpp) + '</small>'
                        + '</div></div></div>';
                }).join('');
            }

            // --- TAB 3: CETAK TREE CHECKLIST ---
            var roomGroups = {};
            function ensureRoom(nm) {
                var lbl = String(nm || '').trim() || (pasien.ruangan_terakhir || 'Ruang Perawatan');
                var rid = simpleHash(lbl);
                if (!roomGroups[rid]) roomGroups[rid] = { id: rid, label: lbl, a1: [], a2: [], b: [] };
                return rid;
            }
            allHal1.forEach(function (a1) {
                var rid = ensureRoom(a1.nama_ruangan_entri || pasien.ruangan_terakhir);
                roomGroups[rid].a1.push({ id: a1.id_hal1, label: 'Hal 1: Evaluasi Awal (' + fmtSlashHi(a1.created_at) + ' \u2014 ' + a1.nama_petugas_mpp + ')' });
            });
            allHal2.forEach(function (a2) {
                var rid = ensureRoom(a2.nama_ruangan_entri || pasien.ruangan_terakhir);
                roomGroups[rid].a2.push({ id: a2.id_hal2, label: 'Hal 2: Identifikasi Masalah (' + fmtSlashHi(a2.tgl_pengkajian) + ' \u2014 ' + a2.nama_petugas_mpp + ')' });
            });
            formBHist.forEach(function (b) {
                var rid = ensureRoom(b.nama_ruangan_entri || pasien.ruangan_terakhir);
                roomGroups[rid].b.push({ id: b.id_form_b, label: 'Catatan ' + fmtSlashHi(b.tgl_implementasi) + ' (' + b.nama_petugas_mpp + ')' });
            });

            var rgList = Object.keys(roomGroups).map(function (k) { return roomGroups[k]; });
            var roomSelectOpts = '<option value="all">Semua Ruangan</option>' + rgList.map(function (rg) {
                return '<option value="' + esc(rg.id) + '">' + esc(rg.label) + '</option>';
            }).join('');

            var treeHtml = rgList.length ? rgList.map(function (rg) {
                var subA = '';
                if (rg.a1.length || rg.a2.length) {
                    subA = '<li><div class="checkbox"><label style="font-weight:bold;"><input type="checkbox" class="chk-node chk-form-a" checked> Form A (Evaluasi &amp; Rencana)</label></div><ul style="list-style:none; padding-left:28px;">'
                        + rg.a1.map(function (it) { return '<li><div class="checkbox"><label><input type="checkbox" name="ids_a1[]" value="' + it.id + '" class="chk-leaf chk-leaf-a" checked> ' + esc(it.label) + '</label></div></li>'; }).join('')
                        + rg.a2.map(function (it) { return '<li><div class="checkbox"><label><input type="checkbox" name="ids_a2[]" value="' + it.id + '" class="chk-leaf chk-leaf-a" checked> ' + esc(it.label) + '</label></div></li>'; }).join('')
                        + '</ul></li>';
                }
                var subB = '';
                if (rg.b.length) {
                    subB = '<li><div class="checkbox"><label style="font-weight:bold;"><input type="checkbox" class="chk-node chk-form-b" checked> Form B (Catatan Implementasi)</label></div><ul style="list-style:none; padding-left:28px;">'
                        + rg.b.map(function (it) { return '<li><div class="checkbox"><label><input type="checkbox" name="ids_b[]" value="' + it.id + '" class="chk-leaf chk-leaf-b" checked> ' + esc(it.label) + '</label></div></li>'; }).join('')
                        + '</ul></li>';
                }
                return '<li><div class="checkbox"><label style="font-weight:bold; color:#3c8dbc;"><input type="checkbox" class="chk-node chk-ruang" data-ruang="' + esc(rg.id) + '" checked> <i class="fa fa-hospital-o text-blue"></i> ' + esc(rg.label) + '</label></div>'
                    + '<ul style="list-style:none; padding-left:28px;">' + subA + subB + '</ul></li>';
            }).join('') : '<li><span class="text-muted"><i>Tidak ada riwayat.</i></span></li>';

            var html = '<div class="content-wrapper">'
                + '<section class="content-header"><h1>Form MPP Terpadu <small class="label label-success">1 HALAMAN MENU TERPADU (TAB)</small></h1>'
                + '<ol class="breadcrumb"><li><a href="#" class="js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-dashboard"></i> MPP V2.1</a></li><li class="active">Form Terpadu</li></ol></section>'
                + '<section class="content">'
                + '<div style="margin-bottom:10px; text-align:right;">'
                + '  <button type="button" class="btn btn-danger btn-sm js-open-catatan-operan" style="margin-right:6px;"><i class="fa fa-exchange"></i> Catatan Operan' + (operanList.length ? ' <span class="badge" style="background:#fff; color:#dd4b39;">' + operanList.length + '</span>' : '') + '</button>'
                + '  <button type="button" class="btn btn-warning btn-sm js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-arrow-left"></i> Kembali ke Dashboard</button>'
                + '</div>'
                + '<div class="box box-primary" style="margin-bottom:15px; border-top:3px solid #3c8dbc;"><div class="box-body" style="background:#f8fafc; padding:12px 18px;"><div class="row">'
                + '  <div class="col-md-4"><h4 style="margin:0 0 5px; font-weight:bold; color:#2c3e50;">' + esc(pasien.nama_pasien) + ' <span class="label label-primary" style="font-size:11px;">RM: ' + esc(pasien.no_rm) + '</span> <span class="label label-info" style="font-size:11px;">No Reg: ' + esc(pasien.no_reg) + '</span></h4>'
                + '    <div style="font-size:13px; color:#555;"><i class="fa fa-calendar"></i> Tgl Lahir / Usia: <strong>&mdash; (UAT)</strong> (' + esc(pasien.usia) + ')<br><i class="fa fa-venus-mars"></i> Jenis Kelamin: <strong>' + esc(pasien.jenis_kelamin) + '</strong><br><i class="fa fa-id-card-o"></i> NIK: <strong>&mdash; (Disamarkan UAT)</strong></div></div>'
                + '  <div class="col-md-4" style="border-left:1px solid #e2e8f0;"><div style="font-size:13px; color:#555;">'
                + '    <i class="fa fa-hospital-o"></i> Ruang Saat Ini: <strong>' + esc(pasien.ruangan_terakhir) + '</strong><br>'
                + '    <i class="fa fa-exchange"></i> Ruang Sebelumnya: <strong>' + esc(pasien.ruangan_sebelumnya && pasien.ruangan_sebelumnya !== '-' ? pasien.ruangan_sebelumnya : 'Tidak ada') + '</strong>' + alurStr
                + '    <br><i class="fa fa-clock-o"></i> Waktu Masuk: <strong>' + esc(fmtDmyHi(pasien.tgl_masuk)) + '</strong><br><i class="fa fa-stethoscope"></i> Diagnosa: <strong>' + esc(pasien.diagnosa) + '</strong></div></div>'
                + '  <div class="col-md-4" style="border-left:1px solid #e2e8f0;"><div style="font-size:13px; color:#555;">'
                + '    <i class="fa fa-user-md"></i> DPJP: <strong>' + esc(pasien.dpjp) + '</strong><br><i class="fa fa-user-plus"></i> PPJA: <strong>' + esc(pasien.ppja || '-') + '</strong><br>'
                + '    <i class="fa fa-credit-card"></i> Jaminan: <strong>' + esc(pasien.jaminan) + '</strong><br><i class="fa fa-info-circle"></i> Status MPP: <span class="label label-' + stCls + '">' + esc(String(pasien.status_mpp).toUpperCase()) + '</span>'
                + (pasien.status_mpp === 'Batal' && pasien.alasan_batal ? '<br><small class="text-danger">Alasan: ' + esc(pasien.alasan_batal) + '</small>' : '')
                + '  </div></div>'
                + '</div></div></div>'

                + '<div id="boxCatatanOperan" class="box box-danger ' + (operanList.length ? '' : 'collapsed-box') + '" style="margin-bottom:15px;">'
                + '  <div class="box-header with-border" style="background:#fdf2f2; cursor:pointer;" data-widget="collapse">'
                + '    <h3 class="box-title" style="font-size:14px; color:#b91c1c;"><i class="fa fa-exchange"></i> <strong>Riwayat Catatan Operan / Handover Antar Petugas &amp; Ruangan</strong> <span class="badge bg-red" style="margin-left:6px;">' + operanList.length + '</span></h3>'
                + '    <div class="box-tools pull-right"><button type="button" class="btn btn-danger btn-xs js-open-catatan-operan" style="margin-right:6px;"><i class="fa fa-plus"></i> Tambah Operan</button>'
                + '    <button type="button" class="btn btn-box-tool js-toggle-box-collapse"><i class="fa ' + (operanList.length ? 'fa-minus' : 'fa-plus') + '"></i></button></div>'
                + '  </div>'
                + '  <div class="box-body" style="max-height:240px; overflow-y:auto; padding:10px 15px;' + (operanList.length ? '' : ' display:none;') + '">' + operanHtml + '</div>'
                + '</div>'

                + '<div class="nav-tabs-custom">'
                + '  <ul class="nav nav-tabs">'
                + '    <li class="' + (activeTab === 'form_a' ? 'active' : '') + '"><a href="#tab_form_a" data-toggle="tab" style="font-weight:600;"><i class="fa fa-file-text-o text-blue"></i> 1. FORM A (EVALUASI AWAL &amp; RENCANA)</a></li>'
                + '    <li class="' + (activeTab === 'form_b' ? 'active' : '') + '"><a href="#tab_form_b" data-toggle="tab" style="font-weight:600;"><i class="fa fa-check-square-o text-yellow"></i> 2. FORM B (CATATAN IMPLEMENTASI)</a></li>'
                + '    <li class="' + (activeTab === 'cetak' ? 'active' : '') + '"><a href="#tab_cetak" data-toggle="tab" style="font-weight:600;"><i class="fa fa-print text-purple"></i> 3. CETAK RIWAYAT</a></li>'
                + '  </ul>'
                + '  <div class="tab-content" style="padding:20px;">'
                + '    <div class="tab-pane ' + (activeTab === 'form_a' ? 'active' : '') + '" id="tab_form_a">'
                + '      <div class="callout callout-info" style="margin-bottom:15px;"><h4><i class="fa fa-info-circle"></i> Aturan Form A:</h4><p>Halaman 1 dibuat <strong>1 kali per petugas/unit</strong>. Halaman 2 dapat ditambah ulang pada hari berbeda (<code>APPEND_HAL2</code>) atau diedit pada hari yang sama (<code>EDIT_HAL2</code>).</p></div>'
                + '      <div class="box" style="margin-bottom:25px; border:2px solid #605ca8; border-radius:5px; box-shadow:none;">'
                + '        <div class="box-header with-border" style="padding:10px 15px; position:relative;"><h4 class="box-title" style="color:#605ca8; font-size:16px;"><i class="fa fa-file-text-o"></i> <strong>A. HALAMAN 1: EVALUASI AWAL MPP</strong></h4>' + hal1Btn + '</div>'
                + '        <div class="box-body" style="padding:15px;">' + hal1Cards + '</div>'
                + '      </div>'
                + '      <div class="box" style="margin-bottom:10px; border:2px solid #00a65a; border-radius:5px; box-shadow:none;">'
                + '        <div class="box-header with-border" style="padding:10px 15px; position:relative;"><h4 class="box-title" style="color:#00a65a; font-size:16px;"><i class="fa fa-list-ol"></i> <strong>B. HALAMAN 2: IDENTIFIKASI MASALAH &amp; RENCANA</strong></h4>' + hal2ActionBtn + '</div>'
                + '        <div class="box-body" style="padding:15px;">' + hal2LockAlert + hal2Cards + '</div>'
                + '      </div>'
                + '    </div>'
                + '    <div class="tab-pane ' + (activeTab === 'form_b' ? 'active' : '') + '" id="tab_form_b">'
                + '      <div style="margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">'
                + '        <h3 style="margin:0; color:#00a65a; font-size:20px;"><i class="fa fa-pencil-square-o"></i> CATATAN IMPLEMENTASI (FORM B)</h3>'
                + '        <button type="button" class="btn btn-success btn-sm js-check-create-form-b"><i class="fa fa-plus-circle"></i> Buat Kajian Form B Baru</button>'
                + '      </div>'
                + '      <div class="alert alert-info" style="padding:10px 15px;"><i class="fa fa-info-circle"></i> Catatan Implementasi / Form B diurutkan secara menurun berdasarkan tanggal.</div>'
                +        formBCards
                + '    </div>'
                + '    <div class="tab-pane ' + (activeTab === 'cetak' ? 'active' : '') + '" id="tab_cetak">'
                + '      <div class="callout callout-info" style="margin-bottom:15px;"><h4><i class="fa fa-print"></i> Aturan Cetak PDF MPP Terpadu:</h4><p>&bull; Cetakan diurutkan <strong>kronologis (Ascending)</strong> dari tanggal terlama ke terbaru.<br>&bull; Gunakan checklist hierarkis di sebelah kanan untuk memilih dokumen yang akan dicetak.</p></div>'
                + '      <div class="row"><div class="col-md-4"><div class="box box-primary"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-filter"></i> Pilihan &amp; Sortir Cetak</h3></div>'
                + '        <div class="box-body">'
                + '          <div class="form-group"><label>Jenis Form:</label><select class="form-control" id="filter_jenis_form"><option value="all">Semua (Form A &amp; B)</option><option value="form_a">Hanya Form A</option><option value="form_b">Hanya Form B</option></select></div>'
                + '          <div class="form-group"><label>Filter Ruangan / Unit Perawatan:</label><select class="form-control" id="filter_ruangan">' + roomSelectOpts + '</select></div><hr>'
                + '          <button type="button" id="btnCetakPdfUat" class="btn btn-primary btn-block btn-lg"><i class="fa fa-print"></i> PREVIEW &amp; CETAK (RM. 11 a/b)</button>'
                + '        </div></div></div>'
                + '        <div class="col-md-8"><div class="box box-default"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-check-square-o"></i> Daftar Dokumen (Hierarkis):</h3></div>'
                + '          <div class="box-body" style="background:#f9fafb; padding:20px;"><ul class="tree-checklist" style="list-style:none; padding-left:0; font-size:14px;">'
                + '            <li><div class="checkbox"><label style="font-weight:bold;"><input type="checkbox" class="chk-node chk-all" checked> <i class="fa fa-folder-open text-yellow"></i> SEMUA RIWAYAT MPP</label></div>'
                + '            <ul style="list-style:none; padding-left:28px;">' + treeHtml + '</ul></li></ul></div>'
                + '        </div></div></div>'
                + '    </div>'
                + '  </div>'
                + '</div></section></div>';

            $('#simrsMainContent').html(html);
            this._bindCetakTreeEvents();
            this._populateSidePanelFormA();
        },

        _bindCetakTreeEvents: function () {
            var self = this;
            var isUpdating = false;
            function updateParents($el) {
                var $ul = $el.closest('ul');
                if (!$ul.length || $ul.hasClass('tree-checklist')) return;
                var $parentLi = $ul.closest('li');
                var $parentChk = $parentLi.children('.checkbox').find('input[type="checkbox"]').first();
                if (!$parentChk.length) return;
                var $leaves = $ul.find('input[type="checkbox"]').not('.chk-node');
                var total = $leaves.length ? $leaves.length : $ul.find('input[type="checkbox"]').length;
                var checkedCount = $leaves.length ? $leaves.filter(':checked').length : $ul.find('input[type="checkbox"]:checked').length;
                var was = isUpdating;
                isUpdating = true;
                if (total > 0 && total === checkedCount) $parentChk.prop('indeterminate', false).prop('checked', true);
                else if (checkedCount > 0) $parentChk.prop('checked', false).prop('indeterminate', true);
                else $parentChk.prop('indeterminate', false).prop('checked', false);
                updateParents($parentChk);
                isUpdating = was;
            }
            function syncDropdowns() {
                var cA = $('.chk-leaf-a:checked').length > 0;
                var cB = $('.chk-leaf-b:checked').length > 0;
                if (cA && cB) $('#filter_jenis_form').val('all');
                else if (cA) $('#filter_jenis_form').val('form_a');
                else if (cB) $('#filter_jenis_form').val('form_b');
                else $('#filter_jenis_form').val('all');

                var activeR = [];
                $('.chk-ruang').each(function () {
                    if ($(this).prop('checked') || $(this).prop('indeterminate')) activeR.push($(this).data('ruang'));
                });
                $('#filter_ruangan').val(activeR.length === 1 ? activeR[0] : 'all');
            }
            $('.chk-node').on('change', function () {
                if (isUpdating) return;
                isUpdating = true;
                $(this).closest('li').find('ul input[type="checkbox"]').prop('checked', $(this).prop('checked'));
                updateParents($(this));
                syncDropdowns();
                isUpdating = false;
            });
            $('.chk-leaf').on('change', function () {
                if (isUpdating) return;
                isUpdating = true;
                updateParents($(this));
                syncDropdowns();
                isUpdating = false;
            });
            $('#filter_jenis_form').on('change', function () {
                var v = $(this).val();
                isUpdating = true;
                if (v === 'all') $('.chk-leaf').prop('checked', true);
                else if (v === 'form_a') { $('.chk-leaf-a').prop('checked', true); $('.chk-leaf-b').prop('checked', false); }
                else { $('.chk-leaf-a').prop('checked', false); $('.chk-leaf-b').prop('checked', true); }
                isUpdating = false;
                $('.chk-leaf').each(function () { updateParents($(this)); });
            });
            $('#filter_ruangan').on('change', function () {
                var v = $(this).val();
                isUpdating = true;
                if (valIsAll(v)) $('.chk-ruang').prop('checked', true).closest('li').find('ul input[type="checkbox"]').prop('checked', true);
                else {
                    $('.chk-ruang').prop('checked', false).closest('li').find('ul input[type="checkbox"]').prop('checked', false);
                    $('.chk-ruang[data-ruang="' + v + '"]').prop('checked', true).closest('li').find('ul input[type="checkbox"]').prop('checked', true);
                }
                isUpdating = false;
                $('.chk-ruang').each(function () { updateParents($(this)); });
            });
            function valIsAll(v) { return v === 'all'; }
            $('.chk-leaf').each(function () { updateParents($(this)); });

            $('#btnCetakPdfUat').on('click', function () {
                var ctx = self._currentFormContext;
                if (!ctx) return;
                var idsA1 = [];
                var idsA2 = [];
                var idsB = [];
                $('input[name="ids_a1[]"]:checked').each(function () { idsA1.push(Number($(this).val())); });
                $('input[name="ids_a2[]"]:checked').each(function () { idsA2.push(Number($(this).val())); });
                $('input[name="ids_b[]"]:checked').each(function () { idsB.push(Number($(this).val())); });
                if (!idsA1.length && !idsA2.length && !idsB.length) {
                    global.alert('Pilih minimal satu dokumen untuk dicetak.');
                    return;
                }
                var hasA = idsA1.length > 0 || idsA2.length > 0;
                var hasB = idsB.length > 0;
                var jf = (hasA && !hasB) ? 'form_a' : ((!hasA && hasB) ? 'form_b' : 'all');

                global.MppPrintEngine.openPreview({
                    pasien: ctx.pasien,
                    masterById: self.masterById,
                    hal1Items: ctx.allHal1.filter(function (x) { return idsA1.indexOf(Number(x.id_hal1)) !== -1; }),
                    hal2Items: ctx.allHal2.filter(function (x) { return idsA2.indexOf(Number(x.id_hal2)) !== -1; }),
                    formBItems: ctx.formBHist.filter(function (x) { return idsB.indexOf(Number(x.id_form_b)) !== -1; }),
                    jenisForm: jf
                });
            });
        },

        // =========================================================================
        // MODAL FORM A WIZARD (IDENTIK _partial_mpp_v2_1_form_a_hal1/2.php)
        // =========================================================================
        _renderFormAModalMarkup: function (pasien) {
            var mpp = this.seedPayload.master_mpp || {};
            var hideSkrTitle = ['Umum', 'Riwayat Penggunaan Alat', 'Riwayat Gangguan Mental', 'Sering Masuk UGD', 'Perkiraan Asuhan Biaya Tinggi', 'Pembiayaan Kompleks', 'LOS > 20 Hari', 'Rencana Pemulangan Berisiko'];

            var skrRows = '';
            var noS = 1;
            Object.keys(mpp.skrining || {}).forEach(function (kat) {
                var items = mpp.skrining[kat];
                var maxLen = Math.max.apply(null, items.map(function (it) { return String(it.nama_opsi).length; }));
                var colCls = (maxLen < 30 && items.length > 1) ? 'col-md-6' : 'col-md-12';
                if (kat === 'Asuransi') colCls = 'col-md-4';
                var hideT = hideSkrTitle.indexOf(kat) !== -1;
                var curNo = noS++;
                var isBold = (curNo >= 7 && curNo <= 13);
                var isRadio = (kat === 'Usia' || kat === 'Asuransi');
                var inType = isRadio ? 'radio' : 'checkbox';
                var inName = isRadio ? ('radio_skr_' + simpleHash(kat)) : 'master_items[]';

                var itemsHtml = items.map(function (it) {
                    var isLain = kat === 'Asuransi' && String(it.nama_opsi).toLowerCase().indexOf('lain') !== -1;
                    var aCls = (kat === 'Asuransi') ? (isLain ? 'col-md-8' : 'col-md-2') : colCls;
                    var clsExtra = isLain ? 'checkbox-asuransi-lainnya' : '';
                    return '<div class="' + aCls + '" style="padding:0 5px; margin-bottom:5px;">'
                        + '<label style="font-weight:' + (isBold ? 'bold' : 'normal') + '; margin-bottom:2px; display:flex; align-items:flex-start; cursor:pointer;' + (isLain ? ' width:100%;' : '') + '">'
                        + '<input type="' + inType + '" name="' + inName + '" value="' + it.id_mpp_master + '" class="' + clsExtra + '" style="margin-top:3px; margin-right:6px;">'
                        + '<div style="flex:1; display:flex; align-items:center;"><span>' + esc(it.nama_opsi) + '</span>'
                        + (isLain ? '<input type="text" class="form-control input-sm keterangan-input" name="asuransi_lainnya_teks" placeholder=".........." style="display:none; width:130px; height:22px; padding:2px 5px; margin-left:5px; border:none; border-bottom:1px dotted #999; background:transparent;">' : '')
                        + '</div></label></div>';
                }).join('');

                skrRows += '<tr><td style="width:3%; text-align:center; vertical-align:top; padding-top:8px;">' + curNo + '</td>'
                    + '<td style="width:97%; padding:8px 6px;"><div class="row" style="margin:0;' + (kat === 'Asuransi' ? ' display:flex; align-items:center;' : '') + '">'
                    + (kat === 'Asuransi' ? '<div style="font-weight:bold; color:#333; padding-left:5px; margin-right:15px;">Asuransi</div>' : (!hideT ? '<div style="font-weight:bold; margin-bottom:5px; color:#333; width:100%; padding-left:5px;">' + esc(kat) + '</div>' : ''))
                    + itemsHtml + '</div></td></tr>';
            });

            var asmRows = '';
            var noA = 1;
            Object.keys(mpp.asesmen || {}).forEach(function (kat) {
                var items = mpp.asesmen[kat].slice();
                var maxLen = Math.max.apply(null, items.map(function (it) { return String(it.nama_opsi).length; }));
                var colCnt = (maxLen < 20 && items.length > 1) ? 4 : ((maxLen < 35 && items.length > 1) ? 2 : 1);
                if (kat === 'Umum' || kat === '' || kat === 'Beresiko Tinggi Terhadap' || kat === 'Kesehatan mental dan kognitif :' || kat === 'Fisik, fungsional, kognitif, kekuatan kemampuan dan kemandirian :') colCnt = 1;
                if (kat === 'Lingkungan dan Tempat Tinggal :') colCnt = 3;
                var basis = Math.floor(100 / colCnt) + '%';

                if (kat === 'Kesehatan mental dan kognitif :') {
                    var orderMap = [36, 38, 40, 37, 39];
                    items.sort(function (a, b) { return orderMap.indexOf(Number(a.id_mpp_master)) - orderMap.indexOf(Number(b.id_mpp_master)); });
                }

                var itemsHtml = items.map(function (it) {
                    var isLain = String(it.nama_opsi).toLowerCase().indexOf('lain') !== -1;
                    var actBasis = basis;
                    if (isLain) actBasis = '100%';
                    else if (kat === 'Harapan Terhadap Asuhan' && items.length === 2) actBasis = (String(it.nama_opsi).toLowerCase() === 'tidak ada') ? '25%' : '75%';
                    else if (kat === 'Lingkungan dan Tempat Tinggal :') {
                        var low = String(it.nama_opsi).toLowerCase();
                        actBasis = low === 'kumuh' ? '25%' : (low === 'tidak dapat dukungan' ? '50%' : '25%');
                    }
                    var hashKat = simpleHash(kat);
                    return '<div style="flex:0 0 ' + actBasis + '; max-width:' + actBasis + '; padding:0 5px; margin-bottom:5px;">'
                        + '<label style="font-weight:normal; margin-bottom:2px; display:flex; align-items:flex-start; cursor:pointer;' + (isLain ? ' width:100%;' : '') + '">'
                        + '<input type="radio" name="radio_asesmen_' + hashKat + '" value="' + it.id_mpp_master + '" class="' + (isLain ? 'radio-asesmen-lainnya' : '') + '" data-kategori="' + hashKat + '" style="margin-top:3px; margin-right:6px;">'
                        + '<div style="flex:1; line-height:1.4;' + (items.length === 1 && kat !== 'Umum' ? ' font-weight:bold;' : '') + '">' + esc(it.nama_opsi)
                        + (isLain ? '<input type="text" class="form-control input-sm keterangan-input" name="asesmen_lainnya_teks_' + hashKat + '" placeholder="........................................" style="display:none; width:300px; height:22px; padding:2px 5px; margin-left:5px; border:none; border-bottom:1px dotted #999; background:transparent;">' : '')
                        + '</div></label></div>';
                }).join('');

                asmRows += '<tr><td style="width:3%; text-align:center; vertical-align:top; padding-top:8px;">' + (noA++) + '</td>'
                    + '<td style="width:97%; padding:8px 6px;">'
                    + (kat !== 'Umum' && kat !== '' && items.length > 1 ? '<div style="font-weight:bold; margin-bottom:5px; color:#333;">' + esc(kat) + '</div>' : '')
                    + '<div style="display:flex; flex-wrap:wrap;">' + itemsHtml + '</div></td></tr>';
            });

            function buildHal2Section(katObj, inputName) {
                var out = '';
                Object.keys(katObj || {}).forEach(function (kat) {
                    katObj[kat].forEach(function (it) {
                        var isLain = /lain-lain|pernah dirawat/i.test(it.nama_opsi);
                        out += '<div style="margin-bottom:3px;"><label style="font-weight:normal; margin-bottom:0; display:flex; align-items:flex-start; cursor:pointer; font-size:13px;">'
                            + '<input type="checkbox" name="' + inputName + '" class="checkbox-hal2" value="' + it.id_mpp_master + '" style="margin-top:3px; margin-right:8px;">'
                            + '<div style="flex:1; line-height:1.4;">' + esc(it.nama_opsi)
                            + (isLain ? '<input type="text" name="keterangan_' + it.id_mpp_master + '" class="form-control input-sm keterangan-input-hal2" style="display:none; width:280px; height:22px; padding:2px 5px; margin-left:5px; border:none; border-bottom:1px dotted #999; background:transparent;" placeholder="....................">' : '')
                            + '</div></label></div>';
                    });
                });
                return out;
            }

            var infoBox = '<div class="box box-default" style="margin-bottom:15px; border:1px solid #d2d6de;"><div class="box-header with-border" style="background:#ecf0f5; padding:8px 15px;">'
                + '<h3 class="box-title pull-left" style="font-size:13px; font-weight:bold; color:#555; margin:0;"><i class="fa fa-user-circle-o"></i> Informasi Pasien <span class="label label-default" style="font-size:10px;">Otomatis dari Sistem</span></h3>'
                + '<div class="pull-right" style="font-size:12px;">Pembuatan Asesmen: <strong id="mdl_tgl_kajian">' + esc(fmtDmyHi(this.getSimNowStr())) + '</strong></div></div>'
                + '<div class="box-body" style="padding:10px 15px; background:#fff;"><div class="row" style="font-size:13px;">'
                + '<div class="col-md-6"><table style="width:100%;"><tr><td width="40%">Nama Pasien</td><td width="5%">:</td><td><strong id="mdl_nama_pasien">' + esc(pasien.nama_pasien || '-') + '</strong></td></tr>'
                + '<tr><td>No. Rekam Medis</td><td>:</td><td><strong id="mdl_no_rm">' + esc(pasien.no_rm || '-') + '</strong></td></tr>'
                + '<tr><td>No. Registrasi</td><td>:</td><td><span id="mdl_no_reg">' + esc(pasien.no_reg || '-') + '</span></td></tr>'
                + '<tr><td>Tgl Lahir / Umur</td><td>:</td><td><em>&mdash; (UAT)</em> (<span>' + esc(pasien.usia || '-') + '</span>)</td></tr>'
                + '<tr><td>Jenis Kelamin</td><td>:</td><td><span>' + esc(pasien.jenis_kelamin || (pasien.jk === 'L' ? 'Laki-Laki' : 'Perempuan')) + '</span></td></tr></table></div>'
                + '<div class="col-md-6"><table style="width:100%;"><tr><td width="40%">Waktu Masuk</td><td width="5%">:</td><td><span>' + esc(fmtDmyHi(pasien.tgl_masuk)) + '</span></td></tr>'
                + '<tr><td>Ruangan / Kelas</td><td>:</td><td><span>' + esc(pasien.ruangan_terakhir || pasien.nama_ruangan || '-') + '</span> <em>(' + esc(pasien.kelas_rawat || '-') + ')</em></td></tr>'
                + '<tr><td>Diagnosa Medis</td><td>:</td><td><strong style="color:#c0392b;">' + esc(pasien.diagnosa || '-') + '</strong></td></tr>'
                + '<tr><td>DPJP</td><td>:</td><td><span>' + esc(pasien.dpjp || '-') + '</span></td></tr>'
                + '<tr><td>Jaminan</td><td>:</td><td><span class="label label-info">' + esc(pasien.jaminan || '-') + '</span></td></tr></table></div>'
                + '</div></div></div>';

            var html = infoBox
                + '<form id="form_a_terpadu">'
                + '<input type="hidden" id="fa_no_reg" value="' + esc(pasien.no_reg || '') + '">'
                + '<input type="hidden" id="fa_from_calon" value="' + (pasien._isCalon ? '1' : '0') + '">'
                + '<input type="hidden" id="mode_form_a" value="CREATE_NEW">'
                + '<div id="container_hal1"><div class="box box-solid box-primary" style="border:1px solid #9b59b6;">'
                + '  <div class="box-header with-border" style="background:#9b59b6; color:white;"><h3 class="box-title" style="font-size:14px; font-weight:bold;"><i class="fa fa-list-alt"></i> Halaman 1 (Skrining &amp; Asesmen)</h3></div>'
                + '  <div class="box-body" id="hal1_container"><div class="row">'
                + '    <div class="col-md-6" style="padding-right:5px;"><table class="table table-bordered table-condensed table-mpp-border" style="background:#fff; font-size:13px; margin-bottom:0;"><thead><tr style="background:#9b59b6;"><th colspan="2" style="text-align:center; color:white;">IDENTIFIKASI/SKRINING PASIEN</th></tr></thead><tbody>' + skrRows + '</tbody></table></div>'
                + '    <div class="col-md-6" style="padding-left:5px;"><table class="table table-bordered table-condensed table-mpp-border" style="background:#fff; font-size:13px; margin-bottom:0;"><thead><tr style="background:#9b59b6;"><th colspan="2" style="text-align:center; color:white;">ASESMEN MANAJEMEN PELAYANAN PASIEN</th></tr></thead><tbody>' + asmRows + '</tbody></table></div>'
                + '  </div></div></div></div>'
                + '<div id="container_hal2" style="display:none; margin-top:15px;"><div class="box box-solid box-success" style="border:1px solid #28a745;">'
                + '  <div class="box-header with-border" style="background:#28a745; color:white;"><h3 class="box-title" style="font-size:14px; font-weight:bold;"><i class="fa fa-stethoscope"></i> Halaman 2 (Identifikasi Masalah &amp; Perencanaan)</h3></div>'
                + '  <div class="box-body" id="hal2_container"><table class="table table-bordered table-condensed table-mpp-border-hal2" style="background:#fff; font-size:13px; margin-bottom:0;">'
                + '    <thead><tr style="background:#28a745; color:white;"><th style="text-align:center;">IDENTIFIKASI MASALAH</th></tr></thead><tbody><tr><td style="padding:10px;">' + buildHal2Section(mpp.identifikasi, 'identifikasi_items[]') + '</td></tr></tbody>'
                + '    <thead><tr style="background:#28a745; color:white;"><th style="text-align:center;">PERENCANAAN</th></tr></thead><tbody><tr><td style="padding:10px;">' + buildHal2Section(mpp.perencanaan, 'perencanaan_items[]') + '</td></tr></tbody>'
                + '    <thead><tr style="background:#28a745; color:white;"><th style="text-align:center;">IDENTIFIKASI MASALAH BARU</th></tr></thead><tbody><tr><td style="padding:10px;"><textarea id="identifikasi_masalah_baru" class="form-control" rows="4" placeholder="1. ..."></textarea></td></tr></tbody>'
                + '  </table></div></div></div></form>';

            $('#modalFormABody').html(html);
        },

        openFormAModal: function (mode, pasienObj, prefill) {
            var self = this;
            this._renderFormAModalMarkup(pasienObj);
            $('#mode_form_a').val(mode);

            var $m = $('#modalFormAInput');
            $m.off('change.fa').on('change.fa', 'input[type="radio"], input[type="checkbox"]', function () {
                self._refreshFormALainnyaInputs();
            });
            $m.off('keydown.fa').on('keydown.fa', '#identifikasi_masalah_baru', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    var pos = this.selectionStart;
                    var before = this.value.substring(0, pos);
                    var after = this.value.substring(pos);
                    var lines = before.split('\n');
                    var mt = lines[lines.length - 1].match(/^(\d+)\.\s/);
                    var next = mt ? (parseInt(mt[1], 10) + 1) : (lines.length + 1);
                    var ins = '\n' + next + '. ';
                    this.value = before + ins + after;
                    this.selectionStart = this.selectionEnd = pos + ins.length;
                }
            }).on('focus.fa', '#identifikasi_masalah_baru', function () {
                if (this.value.trim() === '') this.value = '1. ';
            });

            if (mode === 'CREATE_NEW') {
                this._showFormAHal1();
                // Auto-check Asuransi berdasarkan jaminan
                var jamLow = String(pasienObj.jaminan || '').toLowerCase();
                if (jamLow.indexOf('bpjs') !== -1 || jamLow.indexOf('jkn') !== -1) {
                    $('#container_hal1 input[value="12"]').prop('checked', true);
                } else if (jamLow.indexOf('umum') !== -1 || jamLow.indexOf('bayar') !== -1 || jamLow.indexOf('mandiri') !== -1) {
                    $('#container_hal1 input[value="13"]').prop('checked', true);
                } else if (jamLow !== '') {
                    $('#container_hal1 input[value="14"]').prop('checked', true);
                    $('input[name="asuransi_lainnya_teks"]').val(pasienObj.jaminan).show();
                }
            } else if (mode === 'EDIT_HAL1') {
                var kIds = (prefill && prefill.kriteria_selected) || [];
                var kKet = (prefill && prefill.keterangan_tambahan) || {};
                kIds.forEach(function (idk) {
                    var $inp = $('#container_hal1 input[value="' + idk + '"]');
                    $inp.prop('checked', true);
                    if (kKet[idk] || kKet[String(idk)]) {
                        var kv = kKet[idk] || kKet[String(idk)];
                        if (Number(idk) === 14) $('input[name="asuransi_lainnya_teks"]').val(kv).show();
                        else $inp.closest('label').find('.keterangan-input').val(kv).show();
                    }
                });
                this._showFormAHal1();
            } else {
                // EDIT_HAL2 atau APPEND_HAL2
                var termIds = (this._currentFormContext && this._currentFormContext.terminatedIds) || [];
                var idArr = ((prefill && prefill.identifikasi_selected) || []).map(Number);
                var peArr = ((prefill && prefill.perencanaan_selected) || []).map(Number);
                var kId = (prefill && prefill.keterangan_identifikasi) || {};
                var kPe = (prefill && prefill.keterangan_perencanaan) || {};

                idArr.forEach(function (idk) {
                    if (mode === 'APPEND_HAL2' && termIds.indexOf(idk) !== -1) return;
                    var $cb = $('#container_hal2 input[name="identifikasi_items[]"][value="' + idk + '"]');
                    $cb.prop('checked', true);
                    if (kId[idk] || kId[String(idk)]) $cb.closest('label').find('.keterangan-input-hal2').val(kId[idk] || kId[String(idk)]).show();
                });
                peArr.forEach(function (idp) {
                    var $cb = $('#container_hal2 input[name="perencanaan_items[]"][value="' + idp + '"]');
                    $cb.prop('checked', true);
                    if (kPe[idp] || kPe[String(idp)]) $cb.closest('label').find('.keterangan-input-hal2').val(kPe[idp] || kPe[String(idp)]).show();
                });
                $('#identifikasi_masalah_baru').val((prefill && prefill.masalah_baru) || '');
                this._showFormAHal2();
            }
            this._refreshFormALainnyaInputs();
            $m.modal('show');
        },

        _refreshFormALainnyaInputs: function () {
            var cbAs = $('.checkbox-asuransi-lainnya');
            if (cbAs.length) {
                if (cbAs.is(':checked')) $('input[name="asuransi_lainnya_teks"]').css('display', 'inline-block');
                else $('input[name="asuransi_lainnya_teks"]').hide().val('');
            }
            $('.radio-asesmen-lainnya').each(function () {
                var $t = $(this).closest('label').find('.keterangan-input');
                if ($(this).is(':checked')) $t.css('display', 'inline-block');
                else $t.hide().val('');
            });
            $('.checkbox-hal2').each(function () {
                var $t = $(this).closest('label').find('.keterangan-input-hal2');
                if ($(this).is(':checked')) $t.css('display', 'inline-block');
                else $t.hide().val('');
            });
        },

        _showFormAHal1: function () {
            var mode = $('#mode_form_a').val();
            $('#container_hal2').hide();
            $('#container_hal1').show();
            $('#btnNavigasiFormA').html('Ke Halaman 2 <i class="fa fa-arrow-right"></i>');
            if (mode === 'EDIT_HAL1') {
                $('#judul_modal_form_a').text('Edit Form A (Halaman 1)');
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 1').prop('disabled', false);
            } else if (mode === 'CREATE_NEW') {
                $('#judul_modal_form_a').text('Evaluasi Awal MPP \u2014 Form A (Halaman 1)');
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 1 / Lanjut Hal 2').prop('disabled', false);
            } else {
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 1').prop('disabled', true);
            }
        },

        _showFormAHal2: function () {
            var mode = $('#mode_form_a').val();
            $('#container_hal1').hide();
            $('#container_hal2').show();
            $('#btnNavigasiFormA').html('<i class="fa fa-arrow-left"></i> Ke Halaman 1');
            if (mode === 'EDIT_HAL2') {
                $('#judul_modal_form_a').text('Edit Form A (Halaman 2)');
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 2').prop('disabled', false);
            } else if (mode === 'APPEND_HAL2') {
                $('#judul_modal_form_a').text('Buat Baru Form A (Halaman 2)');
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 2').prop('disabled', false);
            } else {
                $('#judul_modal_form_a').text('Evaluasi Awal MPP \u2014 Form A (Halaman 2)');
                $('#btnSimpanFormA').html('<i class="fa fa-save"></i> Simpan Hal 1 &amp; 2').prop('disabled', false);
            }
        },

        saveFormAFromModal: function () {
            var mode = $('#mode_form_a').val();
            var noReg = $('#fa_no_reg').val();
            var fromCalon = $('#fa_from_calon').val() === '1';

            if (mode === 'CREATE_NEW' || mode === 'EDIT_HAL1') {
                var skrValid = true;
                $('#container_hal1 table.table-mpp-border:eq(0) tbody tr').each(function () {
                    if ($.trim($(this).find('td:first').text()) === '6') {
                        if ($(this).find('input:checked').length === 0) skrValid = false;
                    }
                });
                if (!skrValid) {
                    global.alert('Harap isi Identifikasi/Skrining No. 6 (Asuransi) terlebih dahulu.');
                    return;
                }
                var asmValid = true;
                $('#container_hal1 table.table-mpp-border:eq(1) tbody tr').each(function () {
                    if ($.trim($(this).find('td:first').text()) !== '5') {
                        if ($(this).find('input:checked').length === 0) asmValid = false;
                    }
                });
                if (!asmValid) {
                    global.alert('Kriteria Asesmen belum diisi, Harap isi seluruh nomor Asesmen (kecuali No. 5) terlebih dahulu.');
                    return;
                }
            } else {
                var h2Cnt = $('#container_hal2 input[type="checkbox"]:checked').length;
                var mbTxt = $.trim($('#identifikasi_masalah_baru').val());
                if (h2Cnt === 0 && mbTxt === '') {
                    global.alert('Harap pilih minimal satu Identifikasi atau Perencanaan pada Halaman 2 sebelum menyimpan.');
                    return;
                }
            }

            var acct = global.MppAccountsEngine.getActiveAccount();
            var uid = acct ? Number(acct.id_pegawai_sim) : 1001;
            var uName = acct ? acct.display_name : 'Petugas MPP Uji';
            var nowStr = this.getSimNowStr();

            if (fromCalon) {
                var calonIdx = this.state.calon_mpp.findIndex(function (c) { return c.no_reg === noReg; });
                if (calonIdx !== -1) {
                    var c = this.state.calon_mpp.splice(calonIdx, 1)[0];
                    this.state.patients_mpp.unshift({
                        no_reg: c.no_reg,
                        no_rm: c.no_rm,
                        nama_pasien: c.nama_pasien,
                        usia: c.usia,
                        umur_short: c.umur || c.usia,
                        jk: c.jk,
                        jenis_kelamin: c.jk === 'L' ? 'Laki-Laki' : 'Perempuan',
                        tgl_masuk: c.tgl_masuk,
                        tgl_aktif_mpp: nowStr,
                        tgl_status: nowStr,
                        diagnosa: c.diagnosa,
                        dpjp: c.dpjp,
                        ppja: 'Ns. PPJA Uji, S.Kep',
                        jaminan: c.jaminan,
                        kelas_rawat: 'Kelas III',
                        id_ruangan: c.id_ruangan || '15',
                        ruangan_terakhir: c.nama_ruangan,
                        ruangan_sebelumnya: '-',
                        riwayat_ruangan: [{ id_ruangan: c.id_ruangan || '15', nama_ruangan: c.nama_ruangan, no_reg: c.no_reg, tgl_masuk: c.tgl_masuk }],
                        status_mpp: 'Aktif',
                        alasan_batal: '',
                        is_transfer_alert: false
                    });
                }
            }

            var pasien = this.state.patients_mpp.find(function (p) { return p.no_reg === noReg; });
            if (!pasien) return;

            if (mode === 'CREATE_NEW' || mode === 'EDIT_HAL1') {
                var krit = [];
                var ket1 = {};
                $('#container_hal1 input:checked').each(function () {
                    var idv = Number($(this).val());
                    krit.push(idv);
                    if (idv === 14) {
                        var av = $.trim($('input[name="asuransi_lainnya_teks"]').val());
                        if (av) ket1[idv] = av;
                    } else if ($(this).hasClass('radio-asesmen-lainnya')) {
                        var kv = $.trim($(this).closest('label').find('.keterangan-input').val());
                        if (kv) ket1[idv] = kv;
                    }
                });
                if (mode === 'CREATE_NEW') {
                    var maxH1 = this.state.hal1_list.reduce(function (m, x) { return Math.max(m, Number(x.id_hal1 || 0)); }, 0);
                    this.state.hal1_list.unshift({
                        id_hal1: maxH1 + 1,
                        no_reg: noReg,
                        no_rm: pasien.no_rm,
                        id_ruangan: pasien.id_ruangan,
                        nama_ruangan_entri: pasien.ruangan_terakhir,
                        id_petugas: uid,
                        nama_petugas_mpp: uName,
                        tgl_pengkajian: nowStr,
                        kriteria_selected: krit,
                        keterangan_tambahan: ket1,
                        status_isi: 'Disahkan',
                        created_at: nowStr,
                        updated_at: nowStr
                    });
                } else {
                    var ex1 = this.state.hal1_list.find(function (h) { return h.no_reg === noReg && Number(h.id_petugas) === uid; });
                    if (ex1) {
                        ex1.kriteria_selected = krit;
                        ex1.keterangan_tambahan = ket1;
                        ex1.updated_at = nowStr;
                    }
                }
            }

            if (mode === 'CREATE_NEW' || mode === 'APPEND_HAL2' || mode === 'EDIT_HAL2') {
                var idItems = [];
                var peItems = [];
                var ketId2 = {};
                var ketPe2 = {};
                $('#container_hal2 input[name="identifikasi_items[]"]:checked').each(function () {
                    var idv = Number($(this).val());
                    idItems.push(idv);
                    var kv = $.trim($(this).closest('label').find('.keterangan-input-hal2').val());
                    if (kv) ketId2[idv] = kv;
                });
                $('#container_hal2 input[name="perencanaan_items[]"]:checked').each(function () {
                    var idv = Number($(this).val());
                    peItems.push(idv);
                    var kv = $.trim($(this).closest('label').find('.keterangan-input-hal2').val());
                    if (kv) ketPe2[idv] = kv;
                });
                var mbVal = $.trim($('#identifikasi_masalah_baru').val());
                var hasH2 = idItems.length > 0 || peItems.length > 0 || mbVal !== '';

                if (hasH2) {
                    if (mode === 'CREATE_NEW' || mode === 'APPEND_HAL2') {
                        var maxH2 = this.state.hal2_list.reduce(function (m, x) { return Math.max(m, Number(x.id_hal2 || 0)); }, 0);
                        this.state.hal2_list.unshift({
                            id_hal2: maxH2 + 1,
                            no_reg: noReg,
                            no_rm: pasien.no_rm,
                            id_ruangan: pasien.id_ruangan,
                            nama_ruangan_entri: pasien.ruangan_terakhir,
                            id_petugas: uid,
                            nama_petugas_mpp: uName,
                            tgl_pengkajian: nowStr,
                            identifikasi_selected: idItems,
                            perencanaan_selected: peItems,
                            keterangan_identifikasi: ketId2,
                            keterangan_perencanaan: ketPe2,
                            masalah_baru: mbVal,
                            status_isi: 'Disahkan',
                            created_at: nowStr,
                            updated_at: nowStr
                        });
                    } else {
                        var ex2 = this.state.hal2_list.filter(function (h) { return h.no_reg === noReg && Number(h.id_petugas) === uid; })
                            .sort(function (a, b) { return new Date(b.tgl_pengkajian) - new Date(a.tgl_pengkajian); })[0];
                        if (ex2) {
                            ex2.identifikasi_selected = idItems;
                            ex2.perencanaan_selected = peItems;
                            ex2.keterangan_identifikasi = ketId2;
                            ex2.keterangan_perencanaan = ketPe2;
                            ex2.masalah_baru = mbVal;
                            ex2.updated_at = nowStr;
                        }
                    }
                }
            }

            this._saveState();
            $('#modalFormAInput').modal('hide');
            this.route = { page: 'form', no_reg: noReg, tab: 'form_a', sub_label: '' };
            this.renderAll();
            global.Swal.fire({ icon: 'success', title: 'Form A Tersimpan', text: 'Data Form A berhasil disimpan ke simulasi lokal.', timer: 1400, showConfirmButton: false });
        },

        // =========================================================================
        // MODAL FORM B + SIMRS RICH PILL EDITOR + LOCAL AI + TERMINASI + SIDE PANEL
        // =========================================================================
        _populateSidePanelFormA: function () {
            var ctx = this._currentFormContext;
            if (!ctx) return;
            var p = ctx.pasien;
            var h1 = ctx.sourceHal1;
            var h2 = ctx.sourceHal2;
            var mpp = this.seedPayload.master_mpp || {};
            var termIds = ctx.terminatedIds || [];

            var infoHtml = h1
                ? '<div class="well well-sm" style="background:#f4f4f4; border:1px solid #ddd; margin-bottom:15px;">'
                  + (ctx.isTeamSourceHal1 ? '<span class="label label-info pull-right">Rujukan Tim MPP</span>' : '')
                  + '<p style="margin:0 0 4px;"><i class="fa fa-calendar"></i> <b>Tgl Form A Hal 1:</b> ' + esc(fmtSlashHi(h1.tgl_pengkajian)) + '</p>'
                  + '<p style="margin:0 0 4px;"><i class="fa fa-hospital-o"></i> <b>Unit Asal:</b> ' + esc(p.ruangan_terakhir) + '</p>'
                  + '<p style="margin:0;"><i class="fa fa-user-md"></i> <b>Petugas Hal 1:</b> ' + esc(h1.nama_petugas_mpp) + '</p></div>'
                : '<div class="alert alert-warning" style="padding:10px;">Belum ada isian Form A Halaman 1 untuk pasien ini.</div>';

            function renderChecklist(katObj, selArr, ketObj, showKatPrefix, checkTerm) {
                var lis = [];
                var sel = (selArr || []).map(Number);
                Object.keys(katObj || {}).forEach(function (kat) {
                    katObj[kat].forEach(function (it) {
                        var idM = Number(it.id_mpp_master);
                        if (sel.indexOf(idM) !== -1) {
                            var kt = (ketObj && (ketObj[idM] || ketObj[String(idM)])) || '';
                            var pref = (showKatPrefix && kat !== 'Umum' && kat !== '') ? ('<strong>' + esc(kat.replace(/\s*:$/, '')) + ':</strong> ') : '';
                            var isTerm = checkTerm && termIds.indexOf(idM) !== -1;
                            lis.push('<li><i class="fa fa-check text-success"></i> ' + pref + esc(it.nama_opsi)
                                + (kt ? ' <span class="text-danger"><em>(' + esc(kt) + ')</em></span>' : '')
                                + (isTerm ? ' <span class="label label-danger" style="font-size:10px;">Diterminasi</span>' : '')
                                + '</li>');
                        }
                    });
                });
                return lis.length ? lis.join('') : '<li class="text-muted"><i class="fa fa-info-circle"></i> Belum ada item yang dipilih.</li>';
            }

            var html = infoHtml
                + '<div class="nav-tabs-custom"><ul class="nav nav-tabs"><li class="active"><a href="#sp_tab_1" data-toggle="tab">Form A - Hal 1</a></li><li><a href="#sp_tab_2" data-toggle="tab">Form A - Hal 2</a></li></ul>'
                + '<div class="tab-content">'
                + '  <div class="tab-pane active" id="sp_tab_1">'
                + '    <p><b>A. Hasil Skrining:</b></p><ul style="padding-left:18px;">' + (h1 ? renderChecklist(mpp.skrining, h1.kriteria_selected, h1.keterangan_tambahan, true, false) : '<li class="text-muted">-</li>') + '</ul>'
                + '    <hr><p><b>B. Hasil Asesmen:</b></p><ul style="padding-left:18px;">' + (h1 ? renderChecklist(mpp.asesmen, h1.kriteria_selected, h1.keterangan_tambahan, true, false) : '<li class="text-muted">-</li>') + '</ul>'
                + '  </div>'
                + '  <div class="tab-pane" id="sp_tab_2">'
                + (h2 ? '<div class="alert alert-success" style="padding:8px 10px; font-size:12px;"><i class="fa fa-user-md"></i> <b>Kajian Hal 2 Terbaru:</b> ' + esc(h2.nama_petugas_mpp) + ' (' + esc(fmtSlashHi(h2.tgl_pengkajian)) + ')</div>' : '')
                + '    <p><b>C. Identifikasi Masalah:</b></p><ul style="padding-left:18px;">' + (h2 ? renderChecklist(mpp.identifikasi, h2.identifikasi_selected, h2.keterangan_identifikasi, false, true) : '<li class="text-muted">-</li>') + '</ul>'
                + '    <hr><p><b>D. Perencanaan:</b></p><ul style="padding-left:18px;">' + (h2 ? renderChecklist(mpp.perencanaan, h2.perencanaan_selected, h2.keterangan_perencanaan, false, false) : '<li class="text-muted">-</li>') + '</ul>'
                + '    <hr><p><b>E. Identifikasi Masalah Baru:</b></p>'
                + (h2 && h2.masalah_baru ? '<div style="background:#f9f9f9; border:1px solid #eee; padding:8px; border-radius:4px; white-space:pre-wrap;">' + esc(h2.masalah_baru) + '</div>' : '<p class="text-muted"><i>Tidak ada masalah baru.</i></p>')
                + '  </div>'
                + '</div></div>';

            $('#sidePanelFormABody').html(html);
        },

        openFormBModal: function (mode, editData) {
            var self = this;
            var ctx = this._currentFormContext;
            if (!ctx) return;
            var acct = global.MppAccountsEngine.getActiveAccount();

            $('#mode_form_b').val(mode || 'CREATE_NEW');
            $('#id_form_b').val(editData && editData.id_form_b ? editData.id_form_b : '');
            $('#fb_nama_petugas').val(acct ? acct.display_name : 'Petugas MPP Uji');
            $('#judul_modal_form_b').text(mode === 'EDIT' ? 'Edit Catatan Implementasi \u2014 Form B' : 'Buat Catatan Implementasi Baru \u2014 Form B');

            var masalahData = ctx.activeIssues.map(function (it) { return { id: it.id, text: it.nama }; });
            var rencanaData = ctx.activePlans.map(function (it) { return { id: it.id, text: it.nama }; });
            $('#badge_count_masalah_b').text(masalahData.length);
            $('#badge_count_perencanaan_b').text(rencanaData.length);

            var srcMeta = global._activeIssuesSource || {};
            if (srcMeta.has_source) {
                var srcLabel = srcMeta.is_team_source
                    ? 'Menggunakan rujukan <strong>Form A Hal 2 terbaru tim MPP</strong> (' + esc(srcMeta.petugas) + ', ' + esc(srcMeta.tgl_pengkajian) + ')'
                    : 'Menggunakan <strong>Form A Hal 2 terakhir Anda</strong> (' + esc(srcMeta.tgl_pengkajian) + ')';
                $('#form_b_source_info').html('<div class="alert alert-success" style="padding:8px 12px; margin-bottom:0; font-size:12.5px;"><i class="fa fa-check-circle"></i> ' + srcLabel + ' &mdash; Tersedia <strong>' + masalahData.length + ' Masalah Aktif</strong> &amp; <strong>' + rencanaData.length + ' Perencanaan</strong>.</div>');
            } else {
                $('#form_b_source_info').html('<div class="alert alert-warning" style="padding:8px 12px; margin-bottom:0; font-size:12.5px;"><i class="fa fa-exclamation-triangle"></i> Pasien belum memiliki isian Form A Hal 2. Anda tetap dapat mengetik teks manual.</div>');
            }

            $('#modalFormBInput').off('shown.bs.modal').on('shown.bs.modal', function () {
                if (!self.editorMasalahB) {
                    var PillEditorCtor = (typeof SimrsRichPillEditor !== 'undefined' ? SimrsRichPillEditor : global.SimrsRichPillEditor);
                    self.editorMasalahB = new PillEditorCtor('masalah_container', {
                        inputName: 'masalah',
                        placeholder: 'Ketik masalah di sini...',
                        dataSource: masalahData,
                        pillColorClass: 'bg-red',
                        onChanged: function () {
                            self._fetchLocalAiSuggestions();
                            self._refreshTerminasiPopup();
                        }
                    });
                } else {
                    self.editorMasalahB.updateDataSource(masalahData);
                }

                if (!self.editorPerencanaanB) {
                    var PillEditorCtor2 = (typeof SimrsRichPillEditor !== 'undefined' ? SimrsRichPillEditor : global.SimrsRichPillEditor);
                    self.editorPerencanaanB = new PillEditorCtor2('perencanaan_container', {
                        inputName: 'perencanaan',
                        placeholder: 'Ketik rencana tindak lanjut di sini...',
                        dataSource: rencanaData,
                        pillColorClass: 'bg-aqua',
                        appendComma: true,
                        onChanged: function () { self._fetchLocalAiSuggestions(); }
                    });
                } else {
                    self.editorPerencanaanB.updateDataSource(rencanaData);
                }

                if (!self.editorImplementasiB) {
                    var implGrouped = [];
                    (global._masterImplementasiGrouped || []).forEach(function (g) {
                        implGrouped.push({ id: '__header__' + g.label, text: g.label, is_group_header: true });
                        (g.items || []).forEach(function (it) { implGrouped.push(it); });
                    });
                    self._baseImplDataWithHeaders = implGrouped;
                    var PillEditorCtor3 = (typeof SimrsRichPillEditor !== 'undefined' ? SimrsRichPillEditor : global.SimrsRichPillEditor);
                    self.editorImplementasiB = new PillEditorCtor3('implementasi_container', {
                        inputName: 'implementasi',
                        placeholder: 'Ketik implementasi di sini...',
                        dataSource: implGrouped,
                        pillColorClass: 'bg-green',
                        appendComma: true,
                        onChanged: function (ids) { self._checkTerminasiTrigger(ids); },
                        onCustomPill: function () { return ' pada pasien ini adalah \u00A0'; }
                    });
                } else {
                    self.editorImplementasiB.updateDataSource(self._baseImplDataWithHeaders || []);
                }

                self._terminasiPopupShown = false;
                $('#terminasi_hidden_wrapper').empty();

                if (mode === 'CREATE_NEW') {
                    var now = self.getSimDateObj();
                    $('#tanggal_tindakan_b').val(pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear());
                    $('#jam_tindakan_b').val(pad2(now.getHours()) + ':' + pad2(now.getMinutes()));
                    $('#waktu_tindakan_b_hidden').val(self.getSimNowStr());
                    var tglId = now.toLocaleDateString('id-ID');
                    var linkA = '<a href="#" class="mpp-preview-forma-link" data-action="lihatDetailFormA" contenteditable="false" style="text-decoration:underline; font-weight:bold; cursor:pointer;" title="Klik untuk melihat isian Form A">saat perawatan di ' + esc(ctx.pasien.ruangan_terakhir) + ' pada tanggal ' + esc(tglId) + '</a>';
                    self.editorMasalahB.setValue('Skrining dan asesmen sudah dilakukan ' + linkA + ' : permasalahan Manajemen Pelayanan adalah &nbsp;');
                    self.editorPerencanaanB.setValue('');
                    self.editorImplementasiB.setValue('');
                } else if (editData) {
                    var parts = String(editData.tgl_implementasi || '').split(' ');
                    if (parts.length === 2) {
                        var dp = parts[0].split('-');
                        $('#tanggal_tindakan_b').val(dp[2] + '/' + dp[1] + '/' + dp[0]);
                        $('#jam_tindakan_b').val(parts[1].substring(0, 5));
                        $('#waktu_tindakan_b_hidden').val(editData.tgl_implementasi);
                    }
                    var cat = {};
                    try { cat = typeof editData.catatan_implementasi === 'string' ? JSON.parse(editData.catatan_implementasi || '{}') : (editData.catatan_implementasi || {}); } catch (e) {}
                    self.editorMasalahB.setValue(cat.masalah || '');
                    self.editorPerencanaanB.setValue(cat.perencanaan || '');
                    self.editorImplementasiB.setValue(cat.implementasi || '');
                    var tIds = [];
                    try { tIds = typeof editData.json_terminasi === 'string' ? JSON.parse(editData.json_terminasi || '[]') : (editData.json_terminasi || []); } catch (e) {}
                    if (tIds.length) {
                        self._terminasiPopupShown = true;
                        self._tampilkanPopupTerminasi(tIds);
                    } else {
                        self._checkTerminasiTrigger(self.editorImplementasiB.getIds());
                    }
                }
                self._fetchLocalAiSuggestions();
            });

            $('#modalFormBInput').off('hidden.bs.modal').on('hidden.bs.modal', function () {
                $('#sidePanelFormA').removeClass('open');
            });

            $('#modalFormBInput').modal('show');
        },

        _fetchLocalAiSuggestions: function () {
            if (!this.editorMasalahB || !this.editorPerencanaanB || !this.editorImplementasiB) return;
            var masNorm = normIdList(this.editorMasalahB.getIds()).join(',');
            var renNorm = normIdList(this.editorPerencanaanB.getIds()).join(',');
            var baseData = this._baseImplDataWithHeaders || [];
            if (!masNorm && !renNorm) {
                this.editorImplementasiB.updateDataSource(baseData);
                return;
            }

            var exactMatches = [];
            var partialMatches = [];
            var masSet = masNorm ? masNorm.split(',') : [];
            var renSet = renNorm ? renNorm.split(',') : [];

            (this.state.ai_patterns || []).forEach(function (pt) {
                if (pt.masalah_ids === masNorm && pt.perencanaan_ids === renNorm) {
                    exactMatches.push(pt);
                } else {
                    var pm = pt.masalah_ids ? pt.masalah_ids.split(',') : [];
                    var pr = pt.perencanaan_ids ? pt.perencanaan_ids.split(',') : [];
                    var overlapM = masSet.filter(function (x) { return pm.indexOf(x) !== -1; }).length;
                    var overlapR = renSet.filter(function (x) { return pr.indexOf(x) !== -1; }).length;
                    if (overlapM > 0 && overlapR > 0) {
                        partialMatches.push({ pt: pt, score: overlapM + overlapR });
                    }
                }
            });

            exactMatches.sort(function (a, b) { return (b.frekuensi_digunakan || 0) - (a.frekuensi_digunakan || 0); });
            partialMatches.sort(function (a, b) { return b.score - a.score || (b.pt.frekuensi_digunakan - a.pt.frekuensi_digunakan); });
            var top = exactMatches.concat(partialMatches.map(function (x) { return x.pt; })).slice(0, 5);

            if (!top.length) {
                this.editorImplementasiB.updateDataSource(baseData);
                return;
            }

            var aiHeader = [{ id: '__header__saran_ai', text: 'Saran AI (Pola Historis Lokal)', is_group_header: true }];
            var aiItems = top.map(function (item) {
                var tmp = document.createElement('div');
                tmp.innerHTML = item.teks_implementasi || '';
                var plain = (tmp.textContent || tmp.innerText || '').trim();
                if (plain.length > 68) plain = plain.substring(0, 68) + '...';
                return {
                    id: 'ai_' + item.id_pola,
                    text: plain + ' [freq ' + (item.frekuensi_digunakan || 1) + 'x]',
                    is_ai_suggestion: true,
                    raw_html: item.teks_implementasi
                };
            });
            this.editorImplementasiB.updateDataSource(aiHeader.concat(aiItems, baseData));
        },

        _checkTerminasiTrigger: function (ids) {
            var hasTerm = false;
            (global._masterImplementasi || []).forEach(function (it) {
                if ((ids || []).map(String).indexOf(String(it.id)) !== -1) {
                    var gl = String(it.group_label || '').toLowerCase();
                    var tx = String(it.text || '').toLowerCase();
                    if (gl.indexOf('terminasi') !== -1 || tx.indexOf('terminasi') !== -1) hasTerm = true;
                }
            });
            if (hasTerm) {
                if (!this._terminasiPopupShown) {
                    this._terminasiPopupShown = true;
                    this._tampilkanPopupTerminasi();
                }
            } else {
                if (this._terminasiPopupShown) {
                    $('#masalah_container .mpp-tag-pill').removeClass('bg-yellow').addClass('bg-red');
                }
                this._terminasiPopupShown = false;
                $('#terminasi_hidden_wrapper').empty();
            }
        },

        _tampilkanPopupTerminasi: function (preservedIds) {
            var pills = [];
            document.querySelectorAll('#masalah_container .mpp-tag-pill').forEach(function (pill) {
                var nm = '';
                pill.childNodes.forEach(function (cn) { if (cn.nodeType === 3) nm += cn.textContent; });
                pills.push({ id: pill.getAttribute('data-id'), nama: nm.trim() });
            });
            if (!pills.length) { $('#terminasi_hidden_wrapper').empty(); return; }
            var autoChk = pills.length === 1;
            var cbs = pills.map(function (iss) {
                var chk = Array.isArray(preservedIds) ? (preservedIds.map(String).indexOf(String(iss.id)) !== -1) : autoChk;
                return '<div class="checkbox" style="margin:6px 0;"><label style="font-size:13.5px; font-weight:bold;">'
                    + '<input type="checkbox" value="' + esc(iss.id) + '" class="popup-terminasi-cb" ' + (chk ? 'checked' : '') + '> ' + esc(iss.nama) + '</label></div>';
            }).join('');
            $('#terminasi_hidden_wrapper').html(
                '<div style="border:1px solid #f39c12; padding:10px; background:#fff3e0; border-radius:4px; margin-top:10px;">'
                + '<h5 style="margin-top:0; color:#e67e22;"><i class="fa fa-exclamation-triangle"></i> Pilih Masalah Yang Diterminasi:</h5>'
                + '<div class="alert alert-warning" style="padding:6px 10px; margin-bottom:6px; font-size:12px;">Centang masalah yang sudah tuntas agar tidak muncul lagi pada kajian Form B &amp; Append Hal 2 berikutnya.</div>'
                + cbs + '</div>'
            );
            this._syncTerminasiPillHighlight();
        },

        _refreshTerminasiPopup: function () {
            if (!this._terminasiPopupShown) return;
            var checked = [];
            $('#terminasi_hidden_wrapper input.popup-terminasi-cb:checked').each(function () { checked.push($(this).val()); });
            this._tampilkanPopupTerminasi(checked);
        },

        _syncTerminasiPillHighlight: function () {
            $('#terminasi_hidden_wrapper input.popup-terminasi-cb').each(function () {
                var $p = $('#masalah_container .mpp-tag-pill[data-id="' + $(this).val() + '"]');
                if ($p.length) {
                    if ($(this).is(':checked')) $p.removeClass('bg-red').addClass('bg-yellow');
                    else $p.removeClass('bg-yellow').addClass('bg-red');
                }
            });
        },

        _finalizeEditorContent: function (editorInstance) {
            if (!editorInstance || !editorInstance.editor) return;
            var editor = editorInstance.editor;
            editor.normalize();
            var nodes = Array.from(editor.childNodes);
            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                if (n.nodeType === 3 && /^[\s\u00A0]*$/.test(n.textContent)) {
                    var p = i > 0 ? nodes[i - 1] : null;
                    var nx = i < nodes.length - 1 ? nodes[i + 1] : null;
                    if (p && p.nodeType === 1 && p.classList.contains('mpp-tag-pill') && nx && nx.nodeType === 1 && nx.classList.contains('mpp-tag-pill')) {
                        n.textContent = ', ';
                    }
                }
            }
            var html = editor.innerHTML.replace(/(?:&nbsp;|<br\s*\/?>|\s|,|\.)+$/gi, '');
            if (html.length > 0) html += '.';
            editor.innerHTML = html;
            editorInstance.updateHiddenValues();
        },

        saveFormBFromModal: function () {
            var ctx = this._currentFormContext;
            if (!ctx) return;
            this._finalizeEditorContent(this.editorMasalahB);
            this._finalizeEditorContent(this.editorPerencanaanB);
            this._finalizeEditorContent(this.editorImplementasiB);

            var masHtml = this.editorMasalahB.getHtml();
            var masIds = this.editorMasalahB.getIds();
            var renHtml = this.editorPerencanaanB.getHtml();
            var renIds = this.editorPerencanaanB.getIds();
            var implHtml = this.editorImplementasiB.getHtml();
            var implIds = this.editorImplementasiB.getIds();

            if (!$.trim(masHtml) || !$.trim(renHtml) || !$.trim(implHtml)) {
                global.alert('Masalah, Perencanaan, dan Implementasi wajib diisi!');
                return;
            }

            var termIds = [];
            $('#terminasi_hidden_wrapper input.popup-terminasi-cb:checked').each(function () {
                termIds.push(Number($(this).val()));
            });

            // Simpan & pelajari pola ke AI Engine Lokal
            var normM = normIdList(masIds).join(',');
            var normP = normIdList(renIds).join(',');
            var normI = normIdList(implIds).join(',');
            if (normM || normP) {
                var exAi = this.state.ai_patterns.find(function (pt) {
                    return pt.masalah_ids === normM && pt.perencanaan_ids === normP && (normI ? pt.implementasi_ids === normI : pt.teks_implementasi === implHtml);
                });
                if (exAi) {
                    exAi.frekuensi_digunakan = (exAi.frekuensi_digunakan || 1) + 1;
                    exAi.teks_implementasi = implHtml;
                    exAi.last_used = this.getSimNowStr();
                } else {
                    var maxAi = this.state.ai_patterns.reduce(function (m, x) { return Math.max(m, Number(x.id_pola || 0)); }, 0);
                    this.state.ai_patterns.push({
                        id_pola: maxAi + 1,
                        masalah_ids: normM,
                        perencanaan_ids: normP,
                        implementasi_ids: normI,
                        teks_implementasi: implHtml,
                        frekuensi_digunakan: 1,
                        last_used: this.getSimNowStr()
                    });
                }
            }

            var acct = global.MppAccountsEngine.getActiveAccount();
            var uid = acct ? Number(acct.id_pegawai_sim) : 1001;
            var uName = acct ? acct.display_name : 'Petugas MPP Uji';
            var nowStr = this.getSimNowStr();
            var idFb = $('#id_form_b').val();
            var catJson = JSON.stringify({ masalah: masHtml, perencanaan: renHtml, implementasi: implHtml });

            if (idFb) {
                var exB = this.state.form_b_list.find(function (b) { return String(b.id_form_b) === String(idFb); });
                if (exB) {
                    exB.catatan_implementasi = catJson;
                    exB.json_terminasi = JSON.stringify(termIds);
                    exB.updated_at = nowStr;
                }
            } else {
                var maxB = this.state.form_b_list.reduce(function (m, x) { return Math.max(m, Number(x.id_form_b || 0)); }, 0);
                this.state.form_b_list.unshift({
                    id_form_b: maxB + 1,
                    no_reg: ctx.pasien.no_reg,
                    no_rm: ctx.pasien.no_rm,
                    id_ruangan: ctx.pasien.id_ruangan,
                    nama_ruangan_entri: ctx.pasien.ruangan_terakhir,
                    id_petugas: uid,
                    nama_petugas_mpp: uName,
                    tgl_implementasi: $('#waktu_tindakan_b_hidden').val() || nowStr,
                    json_terminasi: JSON.stringify(termIds),
                    catatan_implementasi: catJson,
                    created_at: nowStr,
                    updated_at: nowStr
                });
            }

            this._saveState();
            $('#modalFormBInput').modal('hide');
            this.route = { page: 'form', no_reg: ctx.pasien.no_reg, tab: 'form_b', sub_label: '' };
            this.renderAll();
            global.Swal.fire({ icon: 'success', title: 'Form B Tersimpan', text: 'Catatan implementasi & pola AI lokal berhasil diperbarui.', timer: 1400, showConfirmButton: false });
        },

        // =========================================================================
        // PANEL CHECKLIST SKENARIO UAT BUILT-IN
        // =========================================================================
        openChecklistModal: function () {
            var self = this;
            var list = this.seedPayload.uat_scenarios || [];
            var map = this.state.uat_checklist || {};
            var done = list.filter(function (s) { return map[s.id] && map[s.id].status === 'lulus'; }).length;
            var pct = list.length ? Math.round((done / list.length) * 100) : 0;

            var rows = list.map(function (sc) {
                var st = (map[sc.id] && map[sc.id].status) || 'belum';
                var note = (map[sc.id] && map[sc.id].note) || '';
                var detailText = sc.langkah || sc.target || '';
                return '<tr>'
                    + '<td><strong>' + esc(sc.id) + '</strong><br><small class="text-muted">' + esc(sc.kat) + '</small></td>'
                    + '<td><strong>' + esc(sc.judul) + '</strong><br><small class="text-muted">' + esc(detailText) + '</small>'
                    + (sc.indikator_berhasil ? '<div style="margin-top:3px; font-size:11px; color:#166534;"><b>Berhasil:</b> ' + esc(sc.indikator_berhasil) + '</div>' : '')
                    + (sc.indikator_gagal ? '<div style="font-size:11px; color:#991b1b;"><b>Gagal:</b> ' + esc(sc.indikator_gagal) + '</div>' : '')
                    + '</td>'
                    + '<td><select class="form-control input-sm js-uat-scen-status" data-id="' + esc(sc.id) + '">'
                    + '  <option value="belum" ' + (st === 'belum' ? 'selected' : '') + '>Belum Dicoba</option>'
                    + '  <option value="lulus" ' + (st === 'lulus' ? 'selected' : '') + '>Berhasil</option>'
                    + '  <option value="kendala" ' + (st === 'kendala' ? 'selected' : '') + '>Ada Kendala</option>'
                    + '</select></td>'
                    + '<td><input type="text" class="form-control input-sm js-uat-scen-note" data-id="' + esc(sc.id) + '" value="' + esc(note) + '" placeholder="Catatan penguji..."></td>'
                    + '</tr>';
            }).join('');

            var html = '<div style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">'
                + '  <div style="flex:1; min-width:220px;"><div style="font-weight:700; margin-bottom:4px;">Progres Pengujian UAT: ' + done + ' / ' + list.length + ' Skenario Lulus (' + pct + '%)</div>'
                + '  <div class="progress progress-sm active" style="margin-bottom:0;"><div class="progress-bar progress-bar-success progress-bar-striped" style="width:' + pct + '%"></div></div></div>'
                + '  <button type="button" class="btn btn-sm btn-primary js-export-uat-summary"><i class="fa fa-download"></i> Unduh Ringkasan UAT (.txt)</button>'
                + '</div>'
                + '<div class="table-responsive" style="max-height:58vh; overflow-y:auto;"><table class="table table-bordered table-condensed table-striped" style="font-size:12.5px;">'
                + '<thead><tr class="bg-gray"><th width="16%">Kode</th><th width="42%">Skenario &amp; Panduan Uji</th><th width="18%">Status</th><th width="24%">Catatan Penguji</th></tr></thead>'
                + '<tbody>' + rows + '</tbody></table></div>';

            $('#modalUatChecklistBody').html(html);
            $('#modalUatChecklist').modal('show');

            $('#modalUatChecklistBody').off('.uatck')
                .on('change.uatck', '.js-uat-scen-status, .js-uat-scen-note', function () {
                    var id = $(this).data('id');
                    var st = $('#modalUatChecklistBody .js-uat-scen-status[data-id="' + id + '"]').val();
                    var nt = $('#modalUatChecklistBody .js-uat-scen-note[data-id="' + id + '"]').val();
                    self.state.uat_checklist[id] = { status: st, note: nt };
                    self._saveState();
                    self._renderSimBar();
                })
                .on('click.uatck', '.js-export-uat-summary', function () {
                    var lines = ['=== RINGKASAN HASIL UAT MODUL MPP V2.1 ===', 'Penguji: ' + self.testerName, 'Tanggal: ' + new Date().toLocaleString('id-ID'), ''];
                    list.forEach(function (sc) {
                        var rec = self.state.uat_checklist[sc.id] || { status: 'belum', note: '' };
                        lines.push('[' + String(rec.status).toUpperCase() + '] ' + sc.id + ' - ' + sc.judul + (rec.note ? ' | Catatan: ' + rec.note : ''));
                    });
                    var blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = 'Hasil_UAT_MPP_v2_1.txt';
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
                });
        },

        // =========================================================================
        // EVENT BINDINGS GLOBAL
        // =========================================================================
        _bindGlobalEvents: function () {
            var self = this;

            $('#btnGateToggleKode').on('click', function () {
                var $i = $('#gateKodeInput');
                $i.attr('type', $i.attr('type') === 'password' ? 'text' : 'password');
                $(this).find('i').toggleClass('fa-eye fa-eye-slash');
            });

            $('#formSimrsLogin').on('submit', function (e) {
                e.preventDefault();
                if ($('#gateKodeWrap').is(':visible')) {
                    self.unlockWithKode($('#gateKodeInput').val(), self.testerName || '', false);
                    return;
                }
                if (!self.isLocalOpenMode) {
                    var tName = $.trim($('#loginTesterName').val());
                    var tUnit = $.trim($('#loginTesterUnit').val());
                    if (!tName || !tUnit) {
                        $('#gateError').text('Mohon isi Nama Anda dan Unit / Ruangan Kerja terlebih dahulu agar hasil Evaluasi UAT jelas berasal dari unit mana.').show();
                        if (!tName) $('#loginTesterName').focus();
                        else $('#loginTesterUnit').focus();
                        return;
                    }
                    $('#gateError').hide();
                    self.testerName = tName;
                    self.testerUnit = tUnit;
                    if (global.SimrsUatClient && global.SimrsUatClient.saveTesterIdentity) {
                        global.SimrsUatClient.saveTesterIdentity(tName, tUnit);
                    }
                } else {
                    var optName = $.trim($('#loginTesterName').val());
                    var optUnit = $.trim($('#loginTesterUnit').val());
                    if (optName) self.testerName = optName;
                    if (optUnit) self.testerUnit = optUnit;
                    if ((optName || optUnit) && global.SimrsUatClient && global.SimrsUatClient.saveTesterIdentity) {
                        global.SimrsUatClient.saveTesterIdentity(self.testerName, self.testerUnit);
                    }
                }
                var acctKey = $('#loginAccountSelect').val();
                if (!acctKey) return;
                self.loginAsAccount(acctKey);
            });
            $(document).on('click', '.js-sim-logout', function (e) {
                e.preventDefault();
                self.logoutToLoginScreen();
            });

            $(document).on('click', '.js-open-acct-picker', function (e) {
                e.preventDefault();
                global.MppAccountsEngine.openAccountPickerModal();
            });
            $(document).on('click', '.js-pick-account', function () {
                var key = $(this).data('key');
                $('#modalAcctPicker').modal('hide');
                self.loginAsAccount(key);
            });
            $(document).on('click', '.js-open-role-switch', function (e) {
                e.preventDefault();
                var curAcct = global.MppAccountsEngine.getActiveAccount();
                if (!curAcct || curAcct.is_dokter || global.MppAccountsEngine.getEffectiveLayoutMode() === 'topnav') return;
                global.MppAccountsEngine.openRoleSwitchModal();
            });
            $(document).on('click', '.js-pick-role, .js-quick-pick-role', function (e) {
                e.preventDefault();
                var rName = $(this).data('role');
                $('#modalRoleSwitch').modal('hide');
                global.MppAccountsEngine.switchRole(rName);
            });
            $(document).on('click', '.js-open-acct-settings', function (e) {
                e.preventDefault();
                if (!self.isAdminMode()) return;
                global.MppAccountsEngine.openSettingsModal();
            });
            $(document).on('click', '.js-toggle-sidebar', function (e) {
                e.preventDefault();
                if ($(window).width() <= 767) $('body').toggleClass('sidebar-open');
                else $('body').toggleClass('sidebar-collapse');
            });
            $(document).on('click', '.js-treeview-toggle', function (e) {
                e.preventDefault();
                var $li = $(this).closest('li');
                var $ul = $li.children('ul.treeview-menu');
                $li.toggleClass('menu-open active');
                $ul.slideToggle(180);
            });

            $(document).on('click', '.js-nav-action', function (e) {
                e.preventDefault();
                $('.tooltip').remove();
                var nav = $(this).data('nav');
                if (nav === 'dokter_dashboard') {
                    self.route = { page: 'dokter_dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                    self.renderAll();
                } else if (nav === 'mpp_dashboard') {
                    self.route = { page: 'dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                    self.renderAll();
                } else if (nav === 'uat_evaluation') {
                    self.route = { page: 'uat_evaluation', no_reg: '', tab: 'form_a', sub_label: '' };
                    self.renderAll();
                } else if (nav === 'role_home') {
                    if (global.MppAccountsEngine.isMppRoleActive() && !global.MppAccountsEngine.getActiveAccount().is_dokter) {
                        self.route = { page: 'dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                    } else if (global.MppAccountsEngine.getActiveAccount().is_dokter) {
                        self.route = { page: 'dokter_dashboard', no_reg: '', tab: 'form_a', sub_label: '' };
                    } else {
                        self.route = { page: 'role_context', no_reg: '', tab: 'form_a', sub_label: '' };
                    }
                    self.renderAll();
                } else if (nav === 'role_submenu') {
                    self.route = { page: 'role_context', no_reg: '', tab: 'form_a', sub_label: $(this).data('label') || '' };
                    self.renderAll();
                } else if (nav === 'helpdesk_catatan') {
                    global.Swal.fire({
                        icon: 'info',
                        title: 'Catatan User (Khusus Sistem Berjalan)',
                        html: 'Menu <b>Catatan User</b> hanya dipakai untuk pelaporan helpdesk pada <b>SIMRS Produksi yang sudah berjalan</b> (<code>sb_catatan_user</code>).<br><br>Untuk masukan &amp; penilaian selama masa uji coba, silakan klik tombol <b>Evaluasi UAT</b> di pita hitam paling atas.'
                    });
                }
            });

            $(document).on('click', '.js-open-uat-eval', function (e) {
                e.preventDefault();
                $('.tooltip').remove();
                self.route = { page: 'uat_evaluation', no_reg: '', tab: 'form_a', sub_label: '' };
                self.renderAll();
            });
            $(document).on('click', '.js-sim-day-prev', function () {
                var cur = Number(self.state.sim_date_offset_days || 0);
                self.state.sim_date_offset_days = Math.max(-7, cur - 1);
                self._saveState();
                self.renderAll();
            });
            $(document).on('click', '.js-sim-day-next', function () {
                var cur = Number(self.state.sim_date_offset_days || 0);
                self.state.sim_date_offset_days = Math.min(14, cur + 1);
                self._saveState();
                self.renderAll();
            });
            $(document).on('click', '.js-sim-day-reset', function () {
                self.state.sim_date_offset_days = 0;
                self._saveState();
                self.renderAll();
            });
            $(document).on('click', '.js-open-uat-checklist', function (e) {
                if (e) e.preventDefault();
                self.route = { page: 'uat_evaluation', no_reg: '', tab: 'form_a', sub_label: '' };
                self.renderAll();
            });
            $(document).on('click', '.js-reset-sim', function () { self.resetAllSimulation(); });
            $(document).on('click', '.js-exit-portal', function () {
                global.SimrsUatClient.clearSessionHandoffAndRedirect(function () {
                    self.state.session_logged_in = false;
                    self._saveState();
                    $('#gateSuccessBox').hide().empty();
                    $('#gateSecurityNote').show();
                    $('#appShellWrap').hide();
                    $('#loginScreen').show();
                    $('#loginAccountWrap').hide();
                    $('#loginTesterName, #loginTesterUnit').prop('required', false);
                    $('#gateKodeWrap').show();
                    $('#gateKodeInput').prop('required', true);
                    $('#btnSimLogin').html('<i class="fa fa-unlock-alt"></i> Buka Sesi UAT');
                });
            });

            // Dashboard Actions
            $(document).on('click', '.js-open-form', function () {
                self.route = { page: 'form', no_reg: $(this).data('noreg'), tab: $(this).data('tab') || 'form_a', sub_label: '' };
                self.renderAll();
            });
            $(document).on('click', '.js-jadikan-mpp', function (e) {
                e.preventDefault();
                var nr = $(this).data('noreg');
                var c = self.state.calon_mpp.find(function (x) { return x.no_reg === nr; });
                if (!c) return;
                self.openFormAModal('CREATE_NEW', Object.assign({ _isCalon: true, ruangan_terakhir: c.nama_ruangan, jenis_kelamin: c.jk === 'L' ? 'Laki-Laki' : 'Perempuan', kelas_rawat: 'Kelas III', dpjp: c.dpjp }, c));
            });
            $(document).on('click', '.js-selesai-mpp', function () {
                var nr = $(this).data('noreg');
                global.Swal.fire({
                    title: 'Tandai MPP Selesai?',
                    text: 'Program MPP untuk pasien ini akan dipindahkan ke status Selesai.',
                    icon: 'question', showCancelButton: true, confirmButtonColor: '#00a65a', confirmButtonText: 'Ya, Selesaikan!', cancelButtonText: 'Batal'
                }).then(function (r) {
                    if (!r.isConfirmed) return;
                    var p = self.state.patients_mpp.find(function (x) { return x.no_reg === nr; });
                    if (p) { p.status_mpp = 'Selesai'; p.tgl_status = self.getSimNowStr(); p.is_transfer_alert = false; }
                    self._saveState();
                    self.renderAll();
                });
            });
            $(document).on('click', '.js-batal-mpp', function () {
                var nr = $(this).data('noreg');
                global.Swal.fire({
                    title: 'Batalkan MPP?',
                    text: 'Silakan masukkan alasan pembatalan program MPP untuk kunjungan ini.',
                    input: 'textarea', inputPlaceholder: 'Ketik alasan batal di sini...', icon: 'warning',
                    showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'Ya, Batalkan!', cancelButtonText: 'Tutup',
                    inputValidator: function (v) { if (!v) return 'Alasan pembatalan wajib diisi!'; }
                }).then(function (r) {
                    if (!r.isConfirmed) return;
                    var p = self.state.patients_mpp.find(function (x) { return x.no_reg === nr; });
                    if (p) { p.status_mpp = 'Batal'; p.alasan_batal = r.value; p.tgl_status = self.getSimNowStr(); p.is_transfer_alert = false; }
                    self._saveState();
                    self.renderAll();
                });
            });
            $(document).on('click', '.js-info-batal', function () {
                global.Swal.fire({ title: 'Informasi Batal', text: $(this).data('alasan'), icon: 'info', confirmButtonText: 'Tutup' });
            });

            // Form Terpadu Actions
            $(document).on('click', '.js-toggle-box-collapse', function () {
                var $box = $(this).closest('.box');
                var $bd = $box.children('.box-body');
                var $ic = $(this).find('i');
                $box.toggleClass('collapsed-box');
                $bd.slideToggle(180);
                $ic.toggleClass('fa-minus fa-plus');
            });
            $(document).on('click', '.js-open-form-a', function () {
                if (!self._currentFormContext) return;
                self.openFormAModal($(this).data('mode') || 'CREATE_NEW', self._currentFormContext.pasien);
            });
            $(document).on('click', '.js-edit-form-a-hal1', function () {
                if (!self._currentFormContext || !self._currentFormContext.myHal1) return;
                self.openFormAModal('EDIT_HAL1', self._currentFormContext.pasien, self._currentFormContext.myHal1);
            });
            $(document).on('click', '.js-open-form-a-hal2', function () {
                if (!self._currentFormContext) return;
                self.openFormAModal($(this).data('mode') || 'APPEND_HAL2', self._currentFormContext.pasien, self._currentFormContext.myLastHal2);
            });
            $(document).on('click', '#btnNavigasiFormA', function () {
                if ($('#container_hal1').is(':visible')) self._showFormAHal2();
                else self._showFormAHal1();
                $('#modalFormAInput').animate({ scrollTop: 0 }, 200);
            });
            $(document).on('click', '#btnSimpanFormA', function () { self.saveFormAFromModal(); });

            // Form B Actions
            $(document).on('click', '.js-check-create-form-b', function () {
                var ctx = self._currentFormContext;
                if (!ctx) return;
                var acct = global.MppAccountsEngine.getActiveAccount();
                var uid = acct ? Number(acct.id_pegawai_sim) : 1001;
                var todayY = self.getSimTodayYmd();
                var todayB = ctx.formBHist.find(function (b) {
                    return Number(b.id_petugas) === uid && String(b.tgl_implementasi || '').substring(0, 10) === todayY;
                });
                if (todayB) {
                    global.Swal.fire({
                        title: 'Form B Sudah Ada',
                        text: 'Anda sudah membuat kajian Form B hari ini. Apakah Anda ingin mengedit Form B yang sudah ada, atau membuat yang baru?',
                        icon: 'question', showCancelButton: true, showDenyButton: true,
                        confirmButtonText: '<i class="fa fa-edit"></i> Edit Form B Hari Ini',
                        denyButtonText: '<i class="fa fa-plus"></i> Tetap Buat Baru',
                        cancelButtonText: 'Batal', confirmButtonColor: '#f39c12', denyButtonColor: '#00a65a'
                    }).then(function (res) {
                        if (res.isConfirmed) self.openFormBModal('EDIT', todayB);
                        else if (res.isDenied) self.openFormBModal('CREATE_NEW');
                    });
                } else {
                    self.openFormBModal('CREATE_NEW');
                }
            });
            $(document).on('click', '.js-edit-form-b', function (e) {
                e.stopPropagation();
                var idFb = $(this).data('idfb');
                var fb = (self._currentFormContext && self._currentFormContext.formBHist || []).find(function (x) { return String(x.id_form_b) === String(idFb); });
                if (fb) self.openFormBModal('EDIT', fb);
            });
            $(document).on('click', '.js-buka-pilihan-form-b', function () {
                var bag = $(this).data('bagian');
                if (bag === 'masalah' && self.editorMasalahB) self.editorMasalahB.showDropdownAtEnd();
                if (bag === 'perencanaan' && self.editorPerencanaanB) self.editorPerencanaanB.showDropdownAtEnd();
            });
            $(document).on('change', '.popup-terminasi-cb', function () { self._syncTerminasiPillHighlight(); });
            $(document).on('click', '#btnSimpanFormB', function () { self.saveFormBFromModal(); });

            // Side Panel Form A
            $(document).on('click', '.mpp-preview-forma-link, [data-action="lihatDetailFormA"]', function (e) {
                e.preventDefault();
                $('#sidePanelFormA').addClass('open');
            });
            $(document).on('click', '.js-close-side-panel-forma', function () {
                $('#sidePanelFormA').removeClass('open');
            });

            // Catatan Operan (Lintas Petugas & Ruangan via Login -> Sign Out -> Login Penerima)
            $(document).on('click', '.js-open-catatan-operan', function (e) {
                e.stopPropagation();
                var rooms = ['IGD Jiwa', 'IGD Non Jiwa', 'Poliklinik Psikiatri Dewasa', 'Ruang Anggrek', 'Ruang Garuda', 'Ruang Gelatik', 'Ruang Kutilang', 'Ruang Melati', 'Ruang Murai', 'Ruang Napza', 'Ruang Nuri'];
                var curRoom = (self._currentFormContext && self._currentFormContext.pasien && self._currentFormContext.pasien.ruangan_terakhir) || 'Ruang Anggrek';
                $('#operan_ruangan_tujuan').html(rooms.map(function (rm) {
                    return '<option value="' + esc(rm) + '" ' + (rm === curRoom ? 'selected' : '') + '>' + esc(rm) + '</option>';
                }).join(''));

                var activeAcct = global.MppAccountsEngine.getActiveAccount();
                var accts = (self.state.accounts_config && self.state.accounts_config.accounts) || [];
                var recOpts = '<option value="">Semua Petugas MPP Unit Tujuan</option>' + accts.filter(function (a) {
                    return !activeAcct || a.acct_key !== activeAcct.acct_key;
                }).map(function (a) {
                    return '<option value="' + esc(a.acct_key) + '">' + esc(a.display_name) + '</option>';
                }).join('');
                $('#operan_penerima_key').html(recOpts);
                $('#catatan_handover').val('');
                $('#modalCatatanOperan').modal('show');
            });
            $(document).on('click', '#btnSimpanOperan', function () {
                var txt = $.trim($('#catatan_handover').val());
                if (!txt) { global.Swal.fire('Peringatan', 'Catatan operan tidak boleh kosong.', 'warning'); return; }
                var ctx = self._currentFormContext;
                if (!ctx) return;
                var acct = global.MppAccountsEngine.getActiveAccount();
                var roleObj = global.MppAccountsEngine.getActiveRoleObj();
                var ruangTujuan = $('#operan_ruangan_tujuan').val() || ctx.pasien.ruangan_terakhir;
                var penerimaKey = $('#operan_penerima_key').val() || '';
                var maxO = self.state.operan_list.reduce(function (m, x) { return Math.max(m, Number(x.id_operan || 0)); }, 0);
                self.state.operan_list.unshift({
                    id_operan: maxO + 1,
                    no_reg: ctx.pasien.no_reg,
                    no_rm: ctx.pasien.no_rm,
                    id_ruangan: ctx.pasien.id_ruangan,
                    nama_ruangan: ctx.pasien.ruangan_terakhir,
                    ruangan_asal: ctx.pasien.ruangan_terakhir,
                    ruangan_tujuan: ruangTujuan,
                    id_pegawai: acct ? acct.id_pegawai_sim : 1001,
                    pengirim_acct_key: acct ? acct.acct_key : '',
                    penerima_acct_key: penerimaKey,
                    dibaca_oleh: acct ? [acct.acct_key] : [],
                    nama_pegawai: acct ? acct.display_name : 'Petugas MPP',
                    bagian_tugas: roleObj ? roleObj.nama_role : 'Petugas MPP',
                    catatan_handover: txt,
                    created_at: self.getSimNowStr()
                });
                self._saveState();
                $('#modalCatatanOperan').modal('hide');
                self.renderAll();
                global.Swal.fire({
                    icon: 'success',
                    title: 'Operan Tersimpan!',
                    text: 'Catatan operan dikirim ke ' + ruangTujuan + '. Silakan Sign Out & Login sebagai petugas penerima untuk menguji notifikasi operan masuk.',
                    timer: 2400,
                    showConfirmButton: false
                });
            });
            $(document).on('click', '.js-ack-operan', function () {
                var idOp = Number($(this).data('idop'));
                var acct = global.MppAccountsEngine.getActiveAccount();
                if (!acct) return;
                var op = (self.state.operan_list || []).find(function (x) { return Number(x.id_operan) === idOp; });
                if (op) {
                    op.dibaca_oleh = Array.isArray(op.dibaca_oleh) ? op.dibaca_oleh : [];
                    if (op.dibaca_oleh.indexOf(acct.acct_key) === -1) op.dibaca_oleh.push(acct.acct_key);
                    self._saveState();
                    self.renderAll();
                }
            });

            // Back To Top (Rule #33 — defense-in-depth: window + capture + body + .wrapper)
            function _toggleMppBackToTop() {
                var topPos = Math.max(
                    global.scrollY || global.pageYOffset || 0,
                    $(window).scrollTop() || 0,
                    document.documentElement.scrollTop || 0,
                    document.body.scrollTop || 0,
                    $('.wrapper').scrollTop() || 0,
                    $('.content-wrapper').scrollTop() || 0
                );
                if (topPos > 160) $('#btnBackToTop').css('display', 'flex');
                else $('#btnBackToTop').hide();
            }
            global.addEventListener('scroll', _toggleMppBackToTop, { passive: true });
            document.addEventListener('scroll', _toggleMppBackToTop, { capture: true, passive: true });
            $(document.body).on('scroll', _toggleMppBackToTop);
            $('.wrapper').on('scroll', _toggleMppBackToTop);
            _toggleMppBackToTop();
            $('#btnBackToTop').on('click', function () {
                if ((global.scrollY || global.pageYOffset || 0) > 0 && typeof global.scrollTo === 'function') {
                    try { global.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { global.scrollTo(0, 0); }
                }
                var $scrollTargets = $('body, html, .wrapper, .content-wrapper').filter(function () {
                    return ($(this).scrollTop() || 0) > 0;
                });
                if ($scrollTargets.length) $scrollTargets.animate({ scrollTop: 0 }, 260);
            });
        }
    };

    global.MppUatApp = MppUatApp;
    $(document).ready(function () { MppUatApp.boot(); });
})(window);
