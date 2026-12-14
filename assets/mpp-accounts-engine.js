/**
 * MppAccountsEngine — Duplikasi Penuh Akun, Profesi, Role, Mode Layout, & Pohon Menu SIMRS + Pengaturan Mandiri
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

    var MppAccountsEngine = {
        accounts: [],
        roleCatalog: [],
        activeAcctKey: '',
        activeRoleName: 'MANAJEMEN PELAYANAN PASIEN V2.1',
        onChangeCallback: null,
        onNavigateCallback: null,

        init: function (cfg) {
            this.accounts = Array.isArray(cfg.accounts) ? cfg.accounts : [];
            this.roleCatalog = Array.isArray(cfg.roleCatalog) ? cfg.roleCatalog : [];
            this.activeAcctKey = cfg.activeAcctKey || (this.accounts[0] ? this.accounts[0].acct_key : '');
            this.activeRoleName = cfg.activeRoleName || 'MANAJEMEN PELAYANAN PASIEN V2.1';
            this.onChangeCallback = cfg.onChange || null;
            this.onNavigateCallback = cfg.onNavigate || null;
            this._ensureValidSelection();
        },

        _ensureValidSelection: function () {
            var acct = this.getActiveAccount();
            if (!acct && this.accounts.length > 0) {
                acct = this.accounts[0];
                this.activeAcctKey = acct.acct_key;
            }
            if (!acct) return;
            var roles = acct.roles || [];
            var hasRole = roles.some(function (r) {
                return String(r.nama_role).toUpperCase() === String(this.activeRoleName).toUpperCase();
            }, this);
            if (!hasRole) {
                if (acct.is_dokter && acct.role_utama) {
                    this.activeRoleName = acct.role_utama;
                } else {
                    var mppRole = roles.find(function (r) {
                        return String(r.nama_role).toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
                    });
                    this.activeRoleName = mppRole ? mppRole.nama_role : (roles[0] ? roles[0].nama_role : 'UNSET');
                }
            }
        },

        getActiveAccount: function () {
            var key = this.activeAcctKey;
            return this.accounts.find(function (a) { return a.acct_key === key; }) || this.accounts[0] || null;
        },

        getActiveRoleObj: function () {
            var acct = this.getActiveAccount();
            if (!acct) return null;
            var target = String(this.activeRoleName || '').toUpperCase();
            return (acct.roles || []).find(function (r) {
                return String(r.nama_role || '').toUpperCase() === target;
            }) || (acct.roles || [])[0] || null;
        },

        hasMppAccess: function () {
            var acct = this.getActiveAccount();
            if (!acct) return false;
            if (acct.is_developer) return true;
            return (acct.roles || []).some(function (r) {
                return String(r.nama_role || '').toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
            });
        },

        isMppRoleActive: function () {
            return String(this.activeRoleName || '').toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
        },

        getEffectiveLayoutMode: function () {
            var acct = this.getActiveAccount();
            if (!acct) return 'sidebar';
            if (acct.default_layout_mode === 'topnav' || acct.is_dokter) {
                return 'topnav';
            }
            return 'sidebar';
        },

        getEffectiveSkin: function () {
            return this.getEffectiveLayoutMode() === 'topnav' ? 'skin-purple' : 'skin-green';
        },

        applyBodyClasses: function () {
            var mode = this.getEffectiveLayoutMode();
            var skin = this.getEffectiveSkin();
            var $body = global.jQuery('body');
            $body.removeClass('skin-purple skin-green layout-topnav-mode layout-sidebar-mode sidebar-collapse');
            $body.addClass(skin);
            $body.addClass(mode === 'topnav' ? 'layout-topnav-mode' : 'layout-sidebar-mode');
        },

        selectAccount: function (acctKey, optionalRoleName) {
            var found = this.accounts.find(function (a) { return a.acct_key === acctKey; });
            if (!found) return;
            this.activeAcctKey = found.acct_key;
            if (optionalRoleName) {
                this.activeRoleName = optionalRoleName;
            } else if (found.is_dokter) {
                this.activeRoleName = found.default_active_role || found.role_utama || 'Dokter IGD [Jiwa]';
            } else {
                var mppRole = (found.roles || []).find(function (r) {
                    return String(r.nama_role).toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
                });
                this.activeRoleName = found.default_active_role || (mppRole ? mppRole.nama_role : (found.roles[0] ? found.roles[0].nama_role : 'UNSET'));
            }
            this._ensureValidSelection();
            this._emitChange('switch_account');
        },

        switchRole: function (roleName) {
            this.activeRoleName = roleName;
            this._ensureValidSelection();
            this._emitChange('switch_role');
        },

        _emitChange: function (reason) {
            if (typeof this.onChangeCallback === 'function') {
                this.onChangeCallback({
                    reason: reason,
                    acctKey: this.activeAcctKey,
                    roleName: this.activeRoleName,
                    accounts: this.accounts,
                    roleCatalog: this.roleCatalog
                });
            }
        },

        renderHeaderAndSidebar: function ($headerMount, $sidebarMount, activeRoute, extras) {
            this.applyBodyClasses();
            var acct = this.getActiveAccount();
            if (!acct) return;
            var ex = extras || {};
            var evalCount = Number(ex.evalCount || 0);
            var checklistBadge = ex.checklistBadge || '';
            var isAdminAllowed = !!ex.isAdminAllowed;
            var uatBadgeText = checklistBadge || (evalCount > 0 ? String(evalCount) : 'Form');
            var uatOnlyTip = 'Khusus Pengujian UAT: Menu ini hanya muncul saat simulasi/pengujian saja dan TIDAK akan muncul saat diterapkan di SIMRS produksi.';
            var mode = this.getEffectiveLayoutMode();
            var roleObj = this.getActiveRoleObj();
            var roleLabel = roleObj ? roleObj.nama_role : (this.activeRoleName || 'UNSET');
            var hasMultiRole = (acct.roles || []).length > 1;
            var hasMpp = this.hasMppAccess();

            // Clock string
            var now = new Date();
            var hari = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'][now.getDay()];
            var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
            var dateStr = hari + ', ' + pad2(now.getDate()) + '/' + pad2(now.getMonth() + 1) + '/' + now.getFullYear();
            var timeStr = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());

            if (mode === 'topnav') {
                $sidebarMount.empty();
                var topMenusHtml = '';

                // Dashboard Link (Dokter -> Dashboard Dokter)
                var isDashMain = (activeRoute.page === 'dokter_dashboard' || activeRoute.page === 'role_context');
                topMenusHtml += '<li class="' + (isDashMain ? 'active' : '') + '"><a href="#" class="js-nav-action" data-nav="dokter_dashboard"><i class="fa fa-desktop"></i> <span>Dashboard</span></a></li>';

                if (acct.is_dokter) {
                    var units = acct.dokter_units || [];
                    var hasRajal = units.some(function (u) { return Number(u.id_unit) === 1; });
                    var hasRanap = units.some(function (u) { return Number(u.id_unit) === 2; });
                    var hasIgd = units.some(function (u) { return Number(u.id_unit) === 3; });

                    if (hasRajal) {
                        topMenusHtml += '<li class="dropdown">'
                            + '<a href="#" class="dropdown-toggle" data-toggle="dropdown"><i class="fa fa-fw fa-wheelchair"></i> <span>Rawat Jalan</span> <span class="caret"></span></a>'
                            + '<ul class="dropdown-menu" role="menu">'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="Rawat Jalan - Pemeriksaan Pasien"><i class="fa fa-stethoscope"></i> Pemeriksaan Pasien</a></li>'
                            + '</ul></li>';
                    }
                    if (hasRanap) {
                        topMenusHtml += '<li class="dropdown">'
                            + '<a href="#" class="dropdown-toggle" data-toggle="dropdown"><i class="fa fa-fw fa-bed"></i> <span>Rawat Inap</span> <span class="caret"></span></a>'
                            + '<ul class="dropdown-menu" role="menu">'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="Rawat Inap - Pemeriksaan Pasien">Pemeriksaan Pasien</a></li>'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="Rawat Inap - Permintaan Makanan">Permintaan Makanan</a></li>'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="Rawat Inap - Jadwal Dinas">Jadwal Dinas</a></li>'
                            + '</ul></li>';
                    }
                    if (hasIgd) {
                        topMenusHtml += '<li class="dropdown">'
                            + '<a href="#" class="dropdown-toggle" data-toggle="dropdown"><i class="fa fa-fw fa-medkit"></i> <span>IGD</span> <span class="caret"></span></a>'
                            + '<ul class="dropdown-menu" role="menu">'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="IGD - Pemeriksaan Pasien">Pemeriksaan Pasien</a></li>'
                            + '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="IGD - Jadwal Dinas">Jadwal Dinas</a></li>'
                            + '</ul></li>';
                    }
                }

                if (hasMpp) {
                    var isMppActive = (activeRoute.page === 'dashboard' || activeRoute.page === 'form');
                    topMenusHtml += '<li class="dropdown ' + (isMppActive ? 'active' : '') + '">'
                        + '<a href="#" class="dropdown-toggle" data-toggle="dropdown"><i class="fa fa-fw fa-stethoscope"></i> <span>MPP V2.1</span> <span class="caret"></span></a>'
                        + '<ul class="dropdown-menu" role="menu">'
                        + '<li class="' + (activeRoute.page === 'dashboard' ? 'active' : '') + '"><a href="#" class="js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-dashboard"></i> Dashboard MPP</a></li>'
                        + '</ul></li>';
                }

                topMenusHtml += '<li><a href="#" class="js-nav-action" data-nav="helpdesk_catatan"><i class="fa fa-comments-o"></i> <span>Catatan User</span> <span class="label label-info">Helpdesk</span></a></li>';
                topMenusHtml += '<li class="' + (activeRoute.page === 'uat_evaluation' ? 'active' : '') + '"><a href="#" class="js-nav-action js-uat-only-tip" data-nav="uat_evaluation" data-toggle="tooltip" data-container="body" data-placement="bottom" title="' + esc(uatOnlyTip) + '"><i class="fa fa-check-square-o"></i> <span>Checklist &amp; Evaluasi UAT</span> <span class="label label-warning">' + esc(uatBadgeText) + '</span></a></li>';

                var hakStr = acct.is_dokter ? 'DOKTER' : esc(roleLabel.toUpperCase());

                $headerMount.html(
                    '<nav class="navbar navbar-static-top">'
                    + '<div class="container-fluid" style="padding:0 15px;">'
                    + '  <div class="navbar-header">'
                    + '    <a href="#" class="navbar-brand js-nav-action" data-nav="' + (acct.is_dokter ? 'dokter_dashboard' : 'mpp_dashboard') + '"><img src="assets/jasmine_logo_admin.png" width="25" style="margin-right:8px; margin-top:-3px; display:inline-block;" alt="Logo"><b>SIMRS</b>Jasmine</a>'
                    + '    <button type="button" class="navbar-toggle collapsed" data-toggle="collapse" data-target="#simrs-topnav-collapse"><i class="fa fa-bars"></i></button>'
                    + '  </div>'
                    + '  <div class="collapse navbar-collapse pull-left" id="simrs-topnav-collapse"><ul class="nav navbar-nav">' + topMenusHtml + '</ul></div>'
                    + '  <div class="navbar-custom-menu"><ul class="nav navbar-nav">'
                    + '    <li><a href="#" onclick="return false;"><span class="hidden-xs">' + dateStr + '</span> <span id="simrsClock">' + timeStr + '</span></a></li>'
                    + '    <li class="hidden-sm hidden-xs"><a href="#" onclick="return false;" style="cursor:default;" title="Seluruh menu Dokter sudah tampil langsung di navbar atas">Hak Akses User | <b><i class="fa fa-user"></i> ' + hakStr + '</b></a></li>'
                    + '    <li class="dropdown user user-menu">'
                    + '      <a href="#" class="dropdown-toggle" data-toggle="dropdown">'
                    + '        <img src="' + esc(acct.avatar || 'assets/dokter.jpg') + '" class="user-image" alt="User Image">'
                    + '        <span class="hidden-xs">' + esc(acct.nick_name) + '</span>'
                    + '      </a>'
                    + '      <ul class="dropdown-menu">'
                    + '        <li class="user-header">'
                    + '          <img src="' + esc(acct.avatar || 'assets/dokter.jpg') + '" class="img-circle" alt="User Image">'
                    + '          <p>' + esc(acct.display_name) + '<small>' + esc(acct.is_dokter ? ('DOKTER • ' + roleLabel) : roleLabel) + '</small></p>'
                    + '        </li>'
                    + '        <li class="user-footer">'
                    + (isAdminAllowed
                        ? '<div class="pull-left"><a href="#" class="btn btn-default btn-flat js-open-acct-settings"><i class="fa fa-cog"></i> Pengaturan</a></div>'
                        + '<div class="pull-right"><a href="#" class="btn btn-danger btn-flat js-sim-logout" style="color:#fff;"><i class="fa fa-sign-out"></i> Sign Out</a></div>'
                        : '<a href="#" class="btn btn-danger btn-flat js-sim-logout" style="color:#fff; width:100%;"><i class="fa fa-sign-out"></i> Sign Out / Ganti Petugas</a>')
                    + '        </li>'
                    + '      </ul>'
                    + '    </li>'
                    + '  </ul></div>'
                    + '</div></nav>'
                );
            } else {
                // SIDEBAR MODE PERMANEN (Non-Dokter)
                var hakSide = acct.is_dokter ? 'DOKTER' : esc(roleLabel.toUpperCase());
                var switchBtnSide = hasMultiRole
                    ? '<li class="user-footer" style="width:100%; padding:5px; background:#f8f9fa;"><a href="#" class="btn btn-default btn-flat text-blue js-open-role-switch" style="text-align:center; width:100%; font-weight:bold;"><i class="fa fa-exchange"></i> Beralih Role (' + (acct.roles || []).length + ')</a></li>'
                    : '';

                $headerMount.html(
                    '<a href="#" class="logo js-nav-action" data-nav="mpp_dashboard">'
                    + '  <span class="logo-mini"><img src="assets/jasmine_logo.png" width="32" alt="Mini"></span>'
                    + '  <span class="logo-lg"><img src="assets/jasmine_logo_admin.png" width="32" style="margin-right:6px;" alt="Logo">SIMRS Jasmine</span>'
                    + '</a>'
                    + '<nav class="navbar navbar-static-top">'
                    + '  <a href="#" class="sidebar-toggle js-toggle-sidebar" role="button"><span class="sr-only">Toggle navigation</span></a>'
                    + '  <div class="navbar-custom-menu"><ul class="nav navbar-nav">'
                    + '    <li><a href="#" class="js-nav-action" data-nav="helpdesk_catatan"><i class="fa fa-comments-o"></i> <span class="hidden-xs">Catatan User</span></a></li>'
                    + '    <li><a href="#" class="js-nav-action js-uat-only-tip" data-nav="uat_evaluation" data-toggle="tooltip" data-container="body" data-placement="bottom" title="' + esc(uatOnlyTip) + '"><i class="fa fa-check-square-o"></i> <span class="hidden-xs">Checklist &amp; Evaluasi UAT</span> <span class="label label-warning">' + esc(uatBadgeText) + '</span></a></li>'
                    + '    <li><a href="#" onclick="return false;"><span class="hidden-xs">' + dateStr + '</span> <span id="simrsClock">' + timeStr + '</span></a></li>'
                    + '    <li class="hidden-sm hidden-xs"><a href="#" class="js-open-role-switch" title="Klik untuk beralih role">Hak Akses User | <b><i class="fa fa-user"></i> ' + hakSide + '</b></a></li>'
                    + '    <li class="dropdown user user-menu">'
                    + '      <a href="#" class="dropdown-toggle" data-toggle="dropdown">'
                    + '        <img src="' + esc(acct.avatar || 'assets/admin.jpg') + '" class="user-image" alt="User Image">'
                    + '        <span class="hidden-xs">' + esc(acct.nick_name) + '</span>'
                    + '      </a>'
                    + '      <ul class="dropdown-menu">'
                    + '        <li class="user-header">'
                    + '          <img src="' + esc(acct.avatar || 'assets/admin.jpg') + '" class="img-circle" alt="User Image">'
                    + '          <p>' + esc(acct.display_name) + '<small>' + esc(roleLabel) + ' (' + esc(acct.profesi) + ')</small></p>'
                    + '        </li>'
                    +          switchBtnSide
                    + '        <li class="user-footer">'
                    + (isAdminAllowed
                        ? '<div class="pull-left"><a href="#" class="btn btn-default btn-flat js-open-acct-settings"><i class="fa fa-cog"></i> Pengaturan</a></div>'
                        + '<div class="pull-right"><a href="#" class="btn btn-danger btn-flat js-sim-logout" style="color:#fff;"><i class="fa fa-sign-out"></i> Sign Out</a></div>'
                        : '<a href="#" class="btn btn-danger btn-flat js-sim-logout" style="color:#fff; width:100%;"><i class="fa fa-sign-out"></i> Sign Out / Ganti Petugas</a>')
                    + '        </li>'
                    + '      </ul>'
                    + '    </li>'
                    + '  </ul></div>'
                    + '</nav>'
                );

                // Bangun Sidebar Treeview identik sidebar_template.php + daftar role unit aslinya + menu Evaluasi UAT
                var isMppRole = this.isMppRoleActive();
                var roleMenusDb = (roleObj && roleObj.menus) ? roleObj.menus : [];
                var filteredMenus = roleMenusDb.filter(function (mn) {
                    if (!isMppRole) return true;
                    var nm = String(mn.nama_menu || '').toUpperCase().trim();
                    return (nm !== 'MANAJEMEN PELAYANAN PASIEN' && nm !== 'MANAJEMEN PELAYANAN PASIEN (MPP)' && nm !== 'MPP');
                });

                var sbHtml = '<section class="sidebar">'
                    + '<div class="user-panel">'
                    + '  <div class="pull-left image"><img src="' + esc(acct.avatar || 'assets/admin.jpg') + '" class="img-circle" alt="User"></div>'
                    + '  <div class="pull-left info"><p>' + esc(acct.nick_name) + '</p><a href="#" onclick="return false;"><i class="fa fa-circle text-success"></i> Online (' + esc(acct.profesi) + ')</a></div>'
                    + '</div>'
                    + '<ul class="sidebar-menu" data-widget="tree">';

                if (!isMppRole || filteredMenus.length > 0) {
                    sbHtml += '<li class="header">MAIN NAVIGATION</li>';
                    sbHtml += '<li class="' + (activeRoute.page === 'role_context' ? 'active' : '') + '"><a href="#" class="js-nav-action" data-nav="role_home"><i class="fa fa-desktop"></i> <span>Dashboard</span></a></li>';
                }

                filteredMenus.forEach(function (mn, idx) {
                    var subs = mn.submenus || [];
                    var isOpen = (activeRoute.page === 'role_context' && idx === 0);
                    sbHtml += '<li class="treeview ' + (isOpen ? 'active menu-open' : '') + '">'
                        + '<a href="#" class="js-treeview-toggle"><i class="' + esc(mn.icon || 'fa fa-folder') + '"></i> <span>' + esc(mn.nama_menu) + '</span>'
                        + '<span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span></a>'
                        + '<ul class="treeview-menu" style="display:' + (isOpen ? 'block' : 'none') + ';">';
                    subs.forEach(function (sb) {
                        sbHtml += '<li><a href="#" class="js-nav-action" data-nav="role_submenu" data-label="' + esc(mn.nama_menu + ' - ' + sb.nama_sub_menu) + '"><i class="' + esc(sb.icon || 'fa fa-circle-o') + '"></i> ' + esc(sb.nama_sub_menu) + '</a></li>';
                    });
                    sbHtml += '</ul></li>';
                });

                if (isMppRole && hasMpp) {
                    sbHtml += '<li class="header" style="color:#f39c12; font-weight:bold;">MPP</li>';
                    sbHtml += '<li class="' + ((activeRoute.page === 'dashboard' || activeRoute.page === 'form') ? 'active' : '') + '"><a href="#" class="js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-dashboard"></i> <span>Dashboard MPP</span></a></li>';
                } else if (hasMpp) {
                    sbHtml += '<li class="header" style="color:#38bdf8; font-weight:bold;">AKSES CEPAT MPP</li>';
                    sbHtml += '<li><a href="#" class="js-quick-pick-role" data-role="MANAJEMEN PELAYANAN PASIEN V2.1"><i class="fa fa-stethoscope"></i> <span>Masuk Dashboard MPP V2.1</span></a></li>';
                }

                sbHtml += '<li class="header" style="color:#fbbf24; font-weight:bold;">UMPAN BALIK UAT</li>';
                sbHtml += '<li class="' + (activeRoute.page === 'uat_evaluation' ? 'active' : '') + '"><a href="#" class="js-nav-action js-uat-only-tip" data-nav="uat_evaluation" data-toggle="tooltip" data-container="body" data-placement="right" title="' + esc(uatOnlyTip) + '"><i class="fa fa-check-square-o text-yellow"></i> <span>Checklist &amp; Evaluasi UAT</span>' + ((checklistBadge || evalCount > 0) ? '<span class="pull-right-container"><small class="label pull-right bg-green">' + esc(checklistBadge || String(evalCount)) + '</small></span>' : '') + '</a></li>';

                if (hasMultiRole) {
                    sbHtml += '<li class="header" style="color:#94a3b8;">ROLE &amp; UNIT ASLI (' + (acct.roles || []).length + ')</li>';
                    (acct.roles || []).forEach(function (rl) {
                        var isCur = String(rl.nama_role).toUpperCase() === String(roleLabel).toUpperCase();
                        sbHtml += '<li class="' + (isCur ? 'active' : '') + '"><a href="#" class="js-quick-pick-role" data-role="' + esc(rl.nama_role) + '"><i class="fa ' + (isCur ? 'fa-check-circle text-green' : 'fa-exchange') + '"></i> <span>' + esc(rl.nama_role) + '</span></a></li>';
                    });
                }

                sbHtml += '<li class="header" style="color:#94a3b8;">SESI LOGIN</li>';
                sbHtml += '<li><a href="#" class="js-sim-logout"><i class="fa fa-sign-out text-red"></i> <span>Ganti Petugas (Sign Out)</span></a></li>';

                sbHtml += '</ul></section>';
                $sidebarMount.html(sbHtml);
            }
        },

        renderDokterDashboardPage: function (extras) {
            var acct = this.getActiveAccount();
            var roleObj = this.getActiveRoleObj();
            var ex = extras || {};
            var mppAktifCount = Number(ex.mppAktifCount || 0);
            var unreadBanner = ex.unreadOperanBanner || '';
            var unitsHtml = (acct && acct.dokter_units ? acct.dokter_units : []).map(function (u) {
                return '<span class="label label-primary" style="margin-right:5px; margin-bottom:4px; display:inline-block;">' + esc(u.nama_unit + ' \u2014 ' + u.nama_ruangan) + '</span>';
            }).join('') || '<span class="text-muted">IGD</span>';

            var wards = [
                { no: 1, nama: 'Ruang Anggrek', kap: 24, terisi: 19 },
                { no: 2, nama: 'Ruang Melati', kap: 24, terisi: 18 },
                { no: 3, nama: 'Ruang Garuda', kap: 20, terisi: 14 },
                { no: 4, nama: 'Ruang Gelatik', kap: 20, terisi: 16 },
                { no: 5, nama: 'Ruang Kutilang', kap: 22, terisi: 15 },
                { no: 6, nama: 'Ruang Murai (UPIP)', kap: 12, terisi: 9 },
                { no: 7, nama: 'Ruang Napza', kap: 16, terisi: 11 },
                { no: 8, nama: 'Ruang Nuri', kap: 20, terisi: 14 }
            ];
            var wardRows = wards.map(function (w) {
                var sisa = w.kap - w.terisi;
                return '<tr><td>' + w.no + '.</td><td><strong>' + w.nama + '</strong></td><td>' + w.kap + ' TT</td><td><span class="badge bg-blue">' + w.terisi + '</span></td><td><span class="badge bg-green">' + sisa + ' Kosong</span></td></tr>';
            }).join('');

            return '<div class="content-wrapper">'
                + '<section class="content-header">'
                + '  <h1>Dashboard Dokter <small>' + esc(acct ? acct.display_name : 'Dokter') + ' (' + esc(roleObj ? roleObj.nama_role : 'Dokter IGD [Jiwa]') + ')</small></h1>'
                + '  <ol class="breadcrumb"><li><a href="#" onclick="return false;"><i class="fa fa-dashboard"></i> Home</a></li><li class="active">Dashboard Dokter</li></ol>'
                + '</section>'
                + '<section class="content">'
                +   unreadBanner
                + '  <div class="callout callout-info" style="border-left:5px solid #605ca8; background:#f5f3ff !important; color:#1e1b4b !important;">'
                + '    <div class="row" style="align-items:center; display:flex; flex-wrap:wrap;">'
                + '      <div class="col-md-8">'
                + '        <h4 style="margin-top:0; color:#4c1d95;"><i class="fa fa-stethoscope"></i> Selamat Datang di Portal Dokter SIMRS Jasmine</h4>'
                + '        <p style="margin-bottom:6px;">Sesuai peran asli SIMRS, profesi <strong>Dokter</strong> masuk melalui <strong>Dashboard Dokter (Topnav Ungu)</strong> dengan akses unit <code>master_ruangan_dokter</code> dan menu <strong>MPP V2.1</strong> di bilah atas.</p>'
                + '        <div>' + unitsHtml + '</div>'
                + '      </div>'
                + '      <div class="col-md-4 text-right" style="margin-top:8px;">'
                + '        <button type="button" class="btn btn-primary btn-lg js-nav-action" data-nav="mpp_dashboard" style="background:#605ca8; border-color:#555299;"><i class="fa fa-stethoscope"></i> Buka Modul MPP V2.1 (' + mppAktifCount + ' Aktif)</button>'
                + '      </div>'
                + '    </div>'
                + '  </div>'
                + '  <div class="row">'
                + '    <div class="col-lg-4 col-xs-6"><div class="small-box bg-aqua"><div class="inner"><h3>18</h3><p>Pasien Rawat Jalan</p></div><div class="icon"><i class="fa fa-wheelchair"></i></div></div></div>'
                + '    <div class="col-lg-4 col-xs-6"><div class="small-box bg-green"><div class="inner"><h3>116</h3><p>Pasien Rawat Inap</p></div><div class="icon"><i class="fa fa-bed"></i></div></div></div>'
                + '    <div class="col-lg-4 col-xs-12"><div class="small-box bg-yellow"><div class="inner"><h3>11</h3><p>Pasien IGD</p></div><div class="icon"><i class="fa fa-medkit"></i></div></div></div>'
                + '  </div>'
                + '  <div class="row">'
                + '    <div class="col-md-8"><div class="box box-info"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-hospital-o"></i> Informasi Ketersediaan Ruangan Rawat Inap</h3></div>'
                + '      <div class="box-body no-padding"><div class="table-responsive"><table class="table table-striped table-hover">'
                + '        <thead><tr><th style="width:35px;">#</th><th>Nama Ruangan</th><th>Kapasitas</th><th>Terisi</th><th>Tersedia</th></tr></thead>'
                + '        <tbody>' + wardRows + '</tbody>'
                + '      </table></div></div></div></div>'
                + '    <div class="col-md-4">'
                + '      <div class="box box-warning"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-check-square-o"></i> Checklist &amp; Evaluasi UAT</h3></div>'
                + '        <div class="box-body">'
                + '          <p style="font-size:13px;">Setelah menguji alur Dokter &amp; MPP v2.1, silakan isi checklist skenario UAT, kuesioner penilaian Likert 1–5, dan komentar (termasuk unduh PDF/Word/Print).</p>'
                + '          <button type="button" class="btn btn-warning btn-block js-nav-action js-uat-only-tip" data-nav="uat_evaluation" data-toggle="tooltip" data-container="body" data-placement="top" title="Khusus Pengujian UAT: Menu ini hanya muncul saat simulasi/pengujian saja dan TIDAK akan muncul saat diterapkan di SIMRS produksi."><i class="fa fa-pencil-square-o"></i> Buka Checklist &amp; Evaluasi UAT</button>'
                + '        </div>'
                + '      </div>'
                + '    </div>'
                + '  </div>'
                + '</section></div>';
        },

        renderRoleContextPage: function (subLabel) {
            var acct = this.getActiveAccount();
            var roleObj = this.getActiveRoleObj();
            if (!acct || !roleObj) return '<div class="content-wrapper"><section class="content"><div class="alert alert-warning">Role belum dipilih.</div></section></div>';
            var menus = roleObj.menus || [];
            var hasMpp = this.hasMppAccess();

            var menuCards = '';
            if (acct.is_dokter && String(roleObj.nama_role).toUpperCase().indexOf('DOKTER') !== -1) {
                var unitsHtml = (acct.dokter_units || []).map(function (u) {
                    return '<span class="label label-primary" style="margin-right:5px; display:inline-block; margin-bottom:4px;">' + esc(u.nama_unit + ' — ' + u.nama_ruangan) + '</span>';
                }).join('') || '<span class="text-muted">Belum ada mapping ruangan dokter.</span>';
                menuCards += '<div class="box box-primary"><div class="box-header with-border"><h3 class="box-title"><i class="fa fa-hospital-o"></i> Akses Ruangan & Unit Klinis Dokter (master_ruangan_dokter)</h3></div>'
                    + '<div class="box-body">' + unitsHtml + '</div></div>';
            }

            if (menus.length > 0) {
                menuCards += '<div class="row">';
                menus.forEach(function (mn) {
                    var subsHtml = (mn.submenus || []).map(function (sb) {
                        var routeHint = [sb.folder, sb.class, sb.method].filter(Boolean).join('/');
                        return '<li style="padding:4px 0; border-bottom:1px dashed #e2e8f0;">'
                            + '<i class="' + esc(sb.icon || 'fa fa-circle-o') + ' text-green"></i> <strong>' + esc(sb.nama_sub_menu) + '</strong>'
                            + (routeHint ? ' <code style="font-size:11px; margin-left:6px;">' + esc(routeHint) + '</code>' : '')
                            + '</li>';
                    }).join('');
                    menuCards += '<div class="col-md-6"><div class="box box-success"><div class="box-header with-border">'
                        + '<h3 class="box-title"><i class="' + esc(mn.icon || 'fa fa-folder') + '"></i> ' + esc(mn.nama_menu) + '</h3></div>'
                        + '<div class="box-body"><ul style="list-style:none; padding-left:0; margin:0;">' + (subsHtml || '<li class="text-muted">Tidak ada submenu</li>') + '</ul></div>'
                        + '</div></div>';
                });
                menuCards += '</div>';
            } else {
                menuCards += '<div class="callout callout-info"><h4><i class="fa fa-info-circle"></i> Menu Role: ' + esc(roleObj.nama_role) + '</h4>'
                    + '<p>Role ini di SIMRS menggunakan dashboard langsung (<code>' + esc(roleObj.dashboard_url || 'content/') + '</code>) atau menu khusus profesi.</p></div>';
            }

            return '<div class="content-wrapper">'
                + '<section class="content-header"><h1>Simulasi Konteks Profesi: ' + esc(roleObj.nama_role) + ' <small>' + esc(acct.display_name) + '</small></h1></section>'
                + '<section class="content">'
                + (subLabel ? '<div class="alert alert-info"><i class="fa fa-mouse-pointer"></i> Anda mengklik submenu simulasi: <strong>' + esc(subLabel) + '</strong>. Halaman ini menampilkan peta akses profesi aktual dari SIMRS.</div>' : '')
                + '<div class="box box-solid" style="border-top:3px solid #00a65a;"><div class="box-body">'
                + '  <div class="row"><div class="col-md-8">'
                + '    <h4 style="margin-top:0;"><strong>' + esc(acct.display_name) + '</strong> <span class="label label-info">' + esc(acct.profesi) + '</span></h4>'
                + '    <p style="margin-bottom:8px;">Role Aktif: <strong>' + esc(roleObj.nama_role) + '</strong> &bull; Mode Layout: <code>' + esc(this.getEffectiveLayoutMode()) + '</code> &bull; Skin: <code>' + esc(this.getEffectiveSkin()) + '</code></p>'
                + '    <p class="text-muted" style="margin-bottom:0;">Pada mode ini, menu di Sidebar/Topnav otomatis menyesuaikan hak akses role aktif seperti sistem SIMRS Jasmine sesungguhnya.</p>'
                + '  </div><div class="col-md-4 text-right" style="padding-top:10px;">'
                + (hasMpp ? '<button type="button" class="btn btn-primary btn-sm js-nav-action" data-nav="mpp_dashboard"><i class="fa fa-stethoscope"></i> Buka Modul MPP V2.1</button> ' : '<span class="label label-danger">Akun Tidak Memiliki Role MPP</span> ')
                + ((acct.roles || []).length > 1 ? '<button type="button" class="btn btn-warning btn-sm js-open-role-switch"><i class="fa fa-exchange"></i> Beralih Role</button>' : '')
                + '  </div></div>'
                + '</div></div>'
                + menuCards
                + '</section></div>';
        },

        renderForbidden403Page: function () {
            var acct = this.getActiveAccount();
            return '<div class="content-wrapper"><section class="content" style="padding-top:40px;">'
                + '<div class="error-page" style="max-width:640px; margin:0 auto; background:#fff; padding:26px; border-radius:8px; border-top:4px solid #dd4b39; box-shadow:0 4px 14px rgba(0,0,0,0.08);">'
                + '  <h2 class="headline text-red" style="float:none; font-size:52px; margin:0 0 10px 0;"><i class="fa fa-ban"></i> 403</h2>'
                + '  <div class="error-content" style="margin-left:0;">'
                + '    <h3 style="margin-top:0;">Akses Ditolak: Bukan Pemegang Role MPP V2.1</h3>'
                + '    <p>Akun aktif (<strong>' + esc(acct ? acct.display_name : '-') + '</strong>) saat ini tidak memiliki role <code>MANAJEMEN PELAYANAN PASIEN V2.1</code> maupun hak akses Developer Sandbox, sehingga gateway <code>Sb_mpp_v2_1::_check_access_gateway()</code> memblokir akses ke modul MPP.</p>'
                + '    <div style="margin-top:16px; display:flex; gap:8px; flex-wrap:wrap;">'
                + '      <button type="button" class="btn btn-primary js-open-acct-picker"><i class="fa fa-users"></i> Pilih Akun MPP Lain</button>'
                + '      <button type="button" class="btn btn-warning js-open-acct-settings"><i class="fa fa-cog"></i> Aktifkan Role MPP di Pengaturan</button>'
                + '    </div>'
                + '  </div>'
                + '</div></section></div>';
        },

        openAccountPickerModal: function () {
            var $ = global.jQuery;
            var self = this;
            var groups = {
                dokter: { title: 'Profesi Dokter MPP (Mode Topnav Ungu)', items: [] },
                apoteker: { title: 'Profesi Apoteker MPP (Mode Sidebar Hijau)', items: [] },
                perawat: { title: 'Profesi Perawat & Developer MPP (Mode Sidebar Hijau)', items: [] },
                custom: { title: 'Akun Simulasi Kustom (Pengaturan Mandiri)', items: [] }
            };
            this.accounts.forEach(function (a) {
                if (a.is_custom) groups.custom.items.push(a);
                else if (a.is_dokter) groups.dokter.items.push(a);
                else if (String(a.profesi || '').toLowerCase().indexOf('apoteker') !== -1) groups.apoteker.items.push(a);
                else groups.perawat.items.push(a);
            });

            var html = '<div class="alert alert-info" style="padding:8px 12px; font-size:12.5px; margin-bottom:14px;">'
                + '<i class="fa fa-user-md"></i> Seluruh <strong>' + this.accounts.length + ' akun uji</strong> di bawah menduplikasi struktur profesi, role ganda, unit dokter, dan pohon menu SIMRS asli (dengan identitas staf disamarkan <strong>0% PII</strong>).</div>';

            ['dokter', 'apoteker', 'perawat', 'custom'].forEach(function (gk) {
                var grp = groups[gk];
                if (!grp.items.length) return;
                html += '<h5 style="font-weight:700; color:#1e293b; border-bottom:1px solid #e2e8f0; padding-bottom:5px; margin:12px 0 8px;">' + esc(grp.title) + '</h5><div class="row">';
                grp.items.forEach(function (a) {
                    var isActive = (a.acct_key === self.activeAcctKey);
                    var cls = a.is_developer ? 'acct-dev' : (a.is_dokter ? 'acct-dokter' : (String(a.profesi).toLowerCase().indexOf('apoteker') !== -1 ? 'acct-apoteker' : 'acct-perawat'));
                    var rolesBadges = (a.roles || []).map(function (r) {
                        var isMpp = String(r.nama_role).toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1;
                        return '<span class="label ' + (isMpp ? 'label-success' : 'label-default') + '" style="display:inline-block; margin:2px 3px 0 0; font-weight:normal;">' + esc(r.nama_role) + '</span>';
                    }).join('');
                    var unitBadges = (a.dokter_units || []).map(function (u) {
                        return '<span class="label label-info" style="display:inline-block; margin:2px 3px 0 0; font-weight:normal;">' + esc(u.nama_ruangan) + '</span>';
                    }).join('');
                    html += '<div class="col-md-6">'
                        + '<div class="acct-card ' + cls + (isActive ? ' acct-active' : '') + ' js-pick-account" data-key="' + esc(a.acct_key) + '">'
                        + '  <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">'
                        + '    <div style="display:flex; align-items:center; gap:9px;">'
                        + '      <img src="' + esc(a.avatar || 'assets/admin.jpg') + '" style="width:36px; height:36px; border-radius:50%; object-fit:cover;">'
                        + '      <div><div style="font-weight:700; color:#0f172a; font-size:13px;">' + esc(a.display_name) + '</div>'
                        + '      <div style="font-size:11px; color:#475569;">Profesi: <strong>' + esc(a.profesi) + '</strong> &bull; Mode: <code>' + esc(a.default_layout_mode) + '</code></div></div>'
                        + '    </div>'
                        + (isActive ? '<span class="label label-primary">Aktif</span>' : '<button type="button" class="btn btn-xs btn-default">Pilih</button>')
                        + '  </div>'
                        + '  <div style="margin-top:7px;">' + rolesBadges + '</div>'
                        + (unitBadges ? '<div style="margin-top:4px;"><small class="text-muted">Unit: </small>' + unitBadges + '</div>' : '')
                        + '</div></div>';
                });
                html += '</div>';
            });

            $('#modalAcctPickerBody').html(html);
            $('#modalAcctPicker').modal('show');
        },

        openRoleSwitchModal: function () {
            var $ = global.jQuery;
            var acct = this.getActiveAccount();
            if (!acct || acct.is_dokter || this.getEffectiveLayoutMode() === 'topnav') return;
            var self = this;
            var roles = acct.roles || [];
            var html = '<p style="font-size:13px;">Akun Aktif: <strong>' + esc(acct.display_name) + '</strong> (' + esc(acct.profesi) + '). Pilih role yang ingin dijalankan (otomatis memperbarui menu &amp; layout sesuai profesi):</p>';
            if (!roles.length) {
                html += '<div class="alert alert-warning">Akun ini belum memiliki role. Tambahkan role melalui menu Pengaturan Akun.</div>';
            } else {
                html += '<div class="list-group">';
                roles.forEach(function (r) {
                    var isCur = String(r.nama_role).toUpperCase() === String(self.activeRoleName).toUpperCase();
                    var menuCnt = (r.menus || []).length;
                    html += '<a href="#" class="list-group-item js-pick-role ' + (isCur ? 'active' : '') + '" data-role="' + esc(r.nama_role) + '">'
                        + '<div style="display:flex; justify-content:space-between; align-items:center;">'
                        + '  <div><strong><i class="fa fa-id-badge"></i> ' + esc(r.nama_role) + '</strong>'
                        + '  <div style="font-size:11.5px; opacity:0.85;">Layout: ' + esc(r.layout_type || 'sidebar') + ' &bull; Menu DB: ' + menuCnt + ' grup</div></div>'
                        + (isCur ? '<span class="badge">Aktif</span>' : '<span class="btn btn-xs btn-default">Masuk Role Ini</span>')
                        + '</div></a>';
                });
                html += '</div>';
            }
            $('#modalRoleSwitchBody').html(html);
            $('#modalRoleSwitch').modal('show');
        },

        openSettingsModal: function (defaultTab) {
            var $ = global.jQuery;
            this._renderSettingsModalBody(defaultTab || 'tab_set_accts');
            $('#modalAcctSettings').modal('show');
        },

        _renderSettingsModalBody: function (activeTabId) {
            var $ = global.jQuery;
            var self = this;
            var selectedKey = this._settingsSelectedAcctKey || this.activeAcctKey;
            var selAcct = this.accounts.find(function (a) { return a.acct_key === selectedKey; }) || this.accounts[0];
            if (selAcct) this._settingsSelectedAcctKey = selAcct.acct_key;

            var selectedRoleIdx = typeof this._settingsSelectedRoleIdx === 'number' ? this._settingsSelectedRoleIdx : 0;
            if (!this.roleCatalog[selectedRoleIdx]) selectedRoleIdx = 0;
            this._settingsSelectedRoleIdx = selectedRoleIdx;

            var acctRows = this.accounts.map(function (a) {
                var isCur = (a.acct_key === self.activeAcctKey);
                return '<tr>'
                    + '<td><strong>' + esc(a.display_name) + '</strong>' + (a.is_custom ? ' <span class="label label-warning">Kustom</span>' : '') + (isCur ? ' <span class="label label-primary">Dipakai</span>' : '') + '<br><small class="text-muted"><code>' + esc(a.demo_username) + '</code> &bull; ID Sim: ' + a.id_pegawai_sim + '</small></td>'
                    + '<td>' + esc(a.profesi) + (a.is_dokter ? ' <span class="label label-purple" style="background:#605ca8;">Dokter</span>' : '') + (a.is_developer ? ' <span class="label label-warning">Dev</span>' : '') + '</td>'
                    + '<td><code>' + esc(a.default_layout_mode) + '</code></td>'
                    + '<td>' + (a.roles || []).length + ' role</td>'
                    + '<td style="white-space:nowrap;">'
                    + '  <button type="button" class="btn btn-xs btn-primary js-set-use-acct" data-key="' + esc(a.acct_key) + '" title="Pakai akun ini"><i class="fa fa-sign-in"></i></button> '
                    + '  <button type="button" class="btn btn-xs btn-info js-set-edit-acct" data-key="' + esc(a.acct_key) + '" title="Edit akun & role"><i class="fa fa-edit"></i></button> '
                    + (a.is_custom ? '<button type="button" class="btn btn-xs btn-danger js-set-del-acct" data-key="' + esc(a.acct_key) + '" title="Hapus akun kustom"><i class="fa fa-trash"></i></button>' : '')
                    + '</td></tr>';
            }).join('');

            var roleCheckboxes = '';
            if (selAcct) {
                var ownedRoles = (selAcct.roles || []).map(function (r) { return String(r.nama_role).toUpperCase(); });
                roleCheckboxes = this.roleCatalog.map(function (rc) {
                    var chk = ownedRoles.indexOf(String(rc.nama_role).toUpperCase()) !== -1 ? 'checked' : '';
                    return '<label style="display:inline-block; margin:4px 10px 4px 0; padding:5px 9px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; font-weight:normal; cursor:pointer;">'
                        + '<input type="checkbox" class="js-set-role-cb" value="' + esc(rc.nama_role) + '" ' + chk + '> '
                        + '<strong>' + esc(rc.nama_role) + '</strong> <small class="text-muted">(' + esc(rc.layout_type) + ')</small></label>';
                }).join('');
            }

            var unitSet = {};
            if (selAcct) {
                (selAcct.dokter_units || []).forEach(function (u) { unitSet[Number(u.id_unit)] = true; });
            }

            var roleOptions = this.roleCatalog.map(function (rc, idx) {
                return '<option value="' + idx + '" ' + (idx === selectedRoleIdx ? 'selected' : '') + '>' + esc(rc.nama_role) + ' (' + esc(rc.layout_type) + ')</option>';
            }).join('');

            var catRole = this.roleCatalog[selectedRoleIdx];
            var menuEditorHtml = '';
            if (catRole) {
                var menusList = catRole.menus || [];
                if (!menusList.length) {
                    menuEditorHtml = '<div class="alert alert-warning" style="padding:8px 12px;">Role <strong>' + esc(catRole.nama_role) + '</strong> belum memiliki grup menu DB. Tambahkan grup menu baru di bawah.</div>';
                } else {
                    menuEditorHtml = menusList.map(function (mn, mIdx) {
                        var subHtml = (mn.submenus || []).map(function (sb, sIdx) {
                            return '<div style="display:flex; justify-content:space-between; align-items:center; padding:4px 8px; border-bottom:1px solid #f1f5f9;">'
                                + '<span><i class="' + esc(sb.icon || 'fa fa-circle-o') + '"></i> ' + esc(sb.nama_sub_menu) + '</span>'
                                + '<button type="button" class="btn btn-xs btn-danger js-set-del-submenu" data-ridx="' + selectedRoleIdx + '" data-midx="' + mIdx + '" data-sidx="' + sIdx + '"><i class="fa fa-times"></i></button>'
                                + '</div>';
                        }).join('');
                        return '<div class="panel panel-default" style="margin-bottom:10px;">'
                            + '<div class="panel-heading" style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px;">'
                            + '  <strong><i class="' + esc(mn.icon || 'fa fa-folder') + '"></i> ' + esc(mn.nama_menu) + '</strong>'
                            + '  <div>'
                            + '    <button type="button" class="btn btn-xs btn-success js-set-add-submenu" data-ridx="' + selectedRoleIdx + '" data-midx="' + mIdx + '"><i class="fa fa-plus"></i> Submenu</button> '
                            + '    <button type="button" class="btn btn-xs btn-danger js-set-del-menu" data-ridx="' + selectedRoleIdx + '" data-midx="' + mIdx + '"><i class="fa fa-trash"></i></button>'
                            + '  </div>'
                            + '</div>'
                            + '<div class="panel-body" style="padding:4px 8px;">' + (subHtml || '<em class="text-muted" style="font-size:12px;">Belum ada submenu</em>') + '</div>'
                            + '</div>';
                    }).join('');
                }
            }

            var html = '<ul class="nav nav-tabs" id="tabsAcctSettings" style="margin-bottom:14px;">'
                + '<li class="' + (activeTabId === 'tab_set_accts' ? 'active' : '') + '"><a href="#tab_set_accts" data-toggle="tab"><i class="fa fa-users"></i> 1. Daftar Akun Simulasi</a></li>'
                + '<li class="' + (activeTabId === 'tab_set_roles' ? 'active' : '') + '"><a href="#tab_set_roles" data-toggle="tab"><i class="fa fa-id-card"></i> 2. Role, Mode &amp; Unit Profesi</a></li>'
                + '<li class="' + (activeTabId === 'tab_set_menus' ? 'active' : '') + '"><a href="#tab_set_menus" data-toggle="tab"><i class="fa fa-sitemap"></i> 3. Editor Menu &amp; Submenu Role</a></li>'
                + '</ul>'
                + '<div class="tab-content">'
                + '  <div class="tab-pane ' + (activeTabId === 'tab_set_accts' ? 'active' : '') + '" id="tab_set_accts">'
                + '    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">'
                + '      <span class="text-muted" style="font-size:12.5px;">Kelola seluruh akun uji lokal (tersimpan di <code>localStorage</code>).</span>'
                + '      <div>'
                + '        <button type="button" class="btn btn-xs btn-success js-set-new-acct"><i class="fa fa-user-plus"></i> Tambah Akun Simulasi Baru</button> '
                + '        <button type="button" class="btn btn-xs btn-warning js-set-reset-accts"><i class="fa fa-refresh"></i> Reset Akun ke Baseline DB</button>'
                + '      </div>'
                + '    </div>'
                + '    <div id="boxNewAcctForm" style="display:none; background:#f0fdf4; border:1px solid #86efac; padding:12px; border-radius:6px; margin-bottom:12px;">'
                + '      <h5 style="margin-top:0; font-weight:700;">Tambah Akun Simulasi Uji Mandiri</h5>'
                + '      <div class="row">'
                + '        <div class="col-md-4 form-group"><label>Nama Tampilan Uji</label><input type="text" id="newAcctName" class="form-control input-sm" placeholder="mis. Ns. Perawat Ruang Melati Uji"></div>'
                + '        <div class="col-md-3 form-group"><label>Profesi</label><select id="newAcctProfesi" class="form-control input-sm"><option value="Perawat">Perawat</option><option value="Dokter">Dokter</option><option value="Apoteker">Apoteker</option><option value="Psikologi">Psikologi</option><option value="Administrasi">Administrasi (Non-MPP)</option></select></div>'
                + '        <div class="col-md-3 form-group"><label>Mode Layout Default</label><select id="newAcctLayout" class="form-control input-sm"><option value="sidebar">Sidebar (Hijau)</option><option value="topnav">Topnav (Ungu)</option></select></div>'
                + '        <div class="col-md-2 form-group"><label>Role Awal</label><select id="newAcctHasMpp" class="form-control input-sm"><option value="1">Dengan MPP V2.1</option><option value="0">Tanpa MPP (Uji 403)</option></select></div>'
                + '      </div>'
                + '      <button type="button" class="btn btn-xs btn-success js-set-save-new-acct"><i class="fa fa-save"></i> Simpan Akun Baru</button> '
                + '      <button type="button" class="btn btn-xs btn-default" onclick="jQuery(\'#boxNewAcctForm\').slideUp();">Batal</button>'
                + '    </div>'
                + '    <div class="table-responsive"><table class="table table-bordered table-condensed table-striped" style="font-size:12.5px;">'
                + '      <thead><tr class="bg-gray"><th>Nama &amp; ID Sim</th><th>Profesi</th><th>Layout</th><th>Role</th><th>Aksi</th></tr></thead>'
                + '      <tbody>' + acctRows + '</tbody></table></div>'
                + '  </div>'

                + '  <div class="tab-pane ' + (activeTabId === 'tab_set_roles' ? 'active' : '') + '" id="tab_set_roles">'
                + '    <div class="form-group"><label>Pilih Akun yang Diatur:</label>'
                + '      <select id="selSetAcctKey" class="form-control input-sm">'
                +          this.accounts.map(function (a) { return '<option value="' + esc(a.acct_key) + '" ' + (selAcct && a.acct_key === selAcct.acct_key ? 'selected' : '') + '>' + esc(a.display_name) + ' (' + esc(a.profesi) + ')</option>'; }).join('')
                + '      </select></div>'
                + (selAcct ? (
                    '<div class="row">'
                    + '<div class="col-md-5 form-group"><label>Nama Tampilan (0% PII)</label><input type="text" id="editAcctDisplayName" class="form-control input-sm" value="' + esc(selAcct.display_name) + '"></div>'
                    + '<div class="col-md-3 form-group"><label>Profesi</label><input type="text" id="editAcctProfesi" class="form-control input-sm" value="' + esc(selAcct.profesi) + '"></div>'
                    + '<div class="col-md-2 form-group"><label>Mode Layout</label><select id="editAcctLayout" class="form-control input-sm"><option value="sidebar" ' + (selAcct.default_layout_mode === 'sidebar' ? 'selected' : '') + '>Sidebar</option><option value="topnav" ' + (selAcct.default_layout_mode === 'topnav' ? 'selected' : '') + '>Topnav</option></select></div>'
                    + '<div class="col-md-2 form-group"><label>Tipe</label><div class="checkbox" style="margin-top:4px;"><label><input type="checkbox" id="editAcctIsDokter" ' + (selAcct.is_dokter ? 'checked' : '') + '> Dokter</label></div></div>'
                    + '</div>'
                    + '<div class="form-group"><label>Role Terdaftar pada Akun Ini (lepas MPP V2.1 untuk uji blokade 403):</label><div>' + roleCheckboxes + '</div></div>'
                    + '<div class="form-group"><label>Akses Unit Dokter (jika Dokter / Topnav):</label><div>'
                    + '  <label class="checkbox-inline"><input type="checkbox" class="js-set-dkt-unit" value="1" ' + (unitSet[1] ? 'checked' : '') + '> Rawat Jalan</label>'
                    + '  <label class="checkbox-inline"><input type="checkbox" class="js-set-dkt-unit" value="2" ' + (unitSet[2] ? 'checked' : '') + '> Rawat Inap</label>'
                    + '  <label class="checkbox-inline"><input type="checkbox" class="js-set-dkt-unit" value="3" ' + (unitSet[3] ? 'checked' : '') + '> IGD</label>'
                    + '</div></div>'
                    + '<button type="button" class="btn btn-sm btn-primary js-set-save-acct-roles"><i class="fa fa-save"></i> Terapkan Perubahan Akun &amp; Role</button>'
                ) : '')
                + '  </div>'

                + '  <div class="tab-pane ' + (activeTabId === 'tab_set_menus' ? 'active' : '') + '" id="tab_set_menus">'
                + '    <div class="row" style="margin-bottom:12px;">'
                + '      <div class="col-md-6"><label>Pilih Role yang Diatur Menunya:</label><select id="selSetRoleIdx" class="form-control input-sm">' + roleOptions + '</select></div>'
                + '      <div class="col-md-6" style="padding-top:22px;">'
                + '        <button type="button" class="btn btn-sm btn-success js-set-add-menu" data-ridx="' + selectedRoleIdx + '"><i class="fa fa-plus"></i> Tambah Grup Menu Baru</button>'
                + '      </div>'
                + '    </div>'
                +      menuEditorHtml
                + '  </div>'
                + '</div>';

            $('#modalAcctSettingsBody').html(html);
            this._bindSettingsModalEvents();
        },

        _bindSettingsModalEvents: function () {
            var $ = global.jQuery;
            var self = this;
            var $body = $('#modalAcctSettingsBody');

            $body.off('.mpset');
            $body.on('click.mpset', '.js-set-use-acct', function () {
                var k = $(this).data('key');
                $('#modalAcctSettings').modal('hide');
                self.selectAccount(k);
            });
            $body.on('click.mpset', '.js-set-edit-acct', function () {
                self._settingsSelectedAcctKey = $(this).data('key');
                self._renderSettingsModalBody('tab_set_roles');
            });
            $body.on('click.mpset', '.js-set-del-acct', function () {
                var k = $(this).data('key');
                self.accounts = self.accounts.filter(function (a) { return a.acct_key !== k; });
                self._ensureValidSelection();
                self._emitChange('settings_accounts');
                self._renderSettingsModalBody('tab_set_accts');
            });
            $body.on('click.mpset', '.js-set-new-acct', function () {
                $('#boxNewAcctForm').slideToggle();
            });
            $body.on('click.mpset', '.js-set-save-new-acct', function () {
                var nm = $.trim($('#newAcctName').val());
                if (!nm) { global.alert('Nama Tampilan Uji wajib diisi.'); return; }
                var prof = $('#newAcctProfesi').val();
                var lay = $('#newAcctLayout').val();
                var hasMpp = $('#newAcctHasMpp').val() === '1';
                var isDkt = (prof === 'Dokter');
                var maxId = 1000;
                self.accounts.forEach(function (a) { if (a.id_pegawai_sim > maxId) maxId = a.id_pegawai_sim; });
                var newRoles = [];
                if (hasMpp) {
                    var mppCat = self.roleCatalog.find(function (r) { return String(r.nama_role).toUpperCase().indexOf('MPP') !== -1 || String(r.nama_role).toUpperCase().indexOf('MANAJEMEN PELAYANAN PASIEN') !== -1; });
                    if (mppCat) newRoles.push(JSON.parse(JSON.stringify(mppCat)));
                }
                if (!newRoles.length) {
                    var fallbackCat = self.roleCatalog.find(function (r) { return String(r.nama_role).toUpperCase() === 'NURSE STATION' || String(r.nama_role).toUpperCase() === 'APOTEK'; }) || self.roleCatalog[0];
                    if (fallbackCat) newRoles.push(JSON.parse(JSON.stringify(fallbackCat)));
                }
                var newKey = 'acct_custom_' + Date.now();
                self.accounts.push({
                    acct_key: newKey,
                    id_pegawai_sim: maxId + 1,
                    demo_username: 'custom_' + (maxId + 1),
                    display_name: nm,
                    nick_name: nm.split(' ').slice(0, 2).join(' '),
                    profesi: prof,
                    profesi_badge: prof + (hasMpp ? ' MPP' : ' Non-MPP'),
                    jabatan: prof + ' Simulasi',
                    jk: 'L',
                    is_dokter: isDkt,
                    is_developer: false,
                    is_multi_role: newRoles.length > 1,
                    role_utama: '',
                    default_active_role: newRoles[0] ? newRoles[0].nama_role : 'UNSET',
                    default_layout_mode: lay,
                    default_skin: lay === 'topnav' ? 'skin-purple' : 'skin-green',
                    avatar: isDkt ? 'assets/dokter.jpg' : 'assets/admin.jpg',
                    dokter_units: isDkt ? [{ id_unit: 3, nama_unit: 'Instalasi Gawat Darurat', id_ruangan: 19, nama_ruangan: 'IGD Jiwa' }] : [],
                    roles: newRoles,
                    is_custom: true
                });
                self._emitChange('settings_accounts');
                self._renderSettingsModalBody('tab_set_accts');
            });

            $body.on('click.mpset', '.js-set-reset-accts', function () {
                self._emitChange('reset_accounts_baseline');
                self._renderSettingsModalBody('tab_set_accts');
            });

            $body.on('change.mpset', '#selSetAcctKey', function () {
                self._settingsSelectedAcctKey = $(this).val();
                self._renderSettingsModalBody('tab_set_roles');
            });

            $body.on('click.mpset', '.js-set-save-acct-roles', function () {
                var key = $('#selSetAcctKey').val();
                var acct = self.accounts.find(function (a) { return a.acct_key === key; });
                if (!acct) return;
                acct.display_name = $.trim($('#editAcctDisplayName').val()) || acct.display_name;
                acct.nick_name = acct.display_name.split(' ').slice(0, 2).join(' ');
                acct.profesi = $.trim($('#editAcctProfesi').val()) || acct.profesi;
                acct.default_layout_mode = $('#editAcctLayout').val();
                acct.default_skin = acct.default_layout_mode === 'topnav' ? 'skin-purple' : 'skin-green';
                acct.is_dokter = $('#editAcctIsDokter').is(':checked');
                acct.avatar = acct.is_dokter ? 'assets/dokter.jpg' : 'assets/admin.jpg';

                var chosenRoles = [];
                $body.find('.js-set-role-cb:checked').each(function () {
                    var rName = $(this).val();
                    var cat = self.roleCatalog.find(function (rc) { return rc.nama_role === rName; });
                    if (cat) chosenRoles.push(JSON.parse(JSON.stringify(cat)));
                });
                acct.roles = chosenRoles;
                acct.is_multi_role = chosenRoles.length > 1;

                var units = [];
                $body.find('.js-set-dkt-unit:checked').each(function () {
                    var uid = Number($(this).val());
                    if (uid === 1) units.push({ id_unit: 1, nama_unit: 'Rawat Jalan', id_ruangan: 1, nama_ruangan: 'Poliklinik Psikiatri Dewasa' });
                    if (uid === 2) units.push({ id_unit: 2, nama_unit: 'Rawat Inap', id_ruangan: 15, nama_ruangan: 'Ruang Anggrek' });
                    if (uid === 3) units.push({ id_unit: 3, nama_unit: 'Instalasi Gawat Darurat', id_ruangan: 19, nama_ruangan: 'IGD Jiwa' });
                });
                acct.dokter_units = units;

                self._ensureValidSelection();
                self._emitChange('settings_accounts');
                if (typeof global.Swal !== 'undefined') {
                    global.Swal.fire({ icon: 'success', title: 'Tersimpan', text: 'Pengaturan akun & role telah diterapkan ke simulasi.', timer: 1300, showConfirmButton: false });
                }
                self._renderSettingsModalBody('tab_set_roles');
            });

            $body.on('change.mpset', '#selSetRoleIdx', function () {
                self._settingsSelectedRoleIdx = Number($(this).val());
                self._renderSettingsModalBody('tab_set_menus');
            });

            $body.on('click.mpset', '.js-set-add-menu', function () {
                var ridx = Number($(this).data('ridx'));
                var rc = self.roleCatalog[ridx];
                if (!rc) return;
                var nama = global.prompt('Nama Grup Menu Baru untuk role ' + rc.nama_role + ':');
                if (!nama || !nama.trim()) return;
                rc.menus = rc.menus || [];
                rc.menus.push({ id_menu: Date.now(), nama_menu: nama.trim(), icon: 'fa fa-folder-open', submenus: [] });
                self._syncCatalogMenusToAccounts(rc);
                self._emitChange('settings_menus');
                self._renderSettingsModalBody('tab_set_menus');
            });

            $body.on('click.mpset', '.js-set-del-menu', function () {
                var ridx = Number($(this).data('ridx'));
                var midx = Number($(this).data('midx'));
                var rc = self.roleCatalog[ridx];
                if (!rc || !rc.menus) return;
                rc.menus.splice(midx, 1);
                self._syncCatalogMenusToAccounts(rc);
                self._emitChange('settings_menus');
                self._renderSettingsModalBody('tab_set_menus');
            });

            $body.on('click.mpset', '.js-set-add-submenu', function () {
                var ridx = Number($(this).data('ridx'));
                var midx = Number($(this).data('midx'));
                var rc = self.roleCatalog[ridx];
                if (!rc || !rc.menus || !rc.menus[midx]) return;
                var nama = global.prompt('Nama Submenu Baru:');
                if (!nama || !nama.trim()) return;
                rc.menus[midx].submenus = rc.menus[midx].submenus || [];
                rc.menus[midx].submenus.push({ id_sub_menu: Date.now(), nama_sub_menu: nama.trim(), icon: 'fa fa-circle-o', folder: 'simulasi', class: 'Menu', method: 'index' });
                self._syncCatalogMenusToAccounts(rc);
                self._emitChange('settings_menus');
                self._renderSettingsModalBody('tab_set_menus');
            });

            $body.on('click.mpset', '.js-set-del-submenu', function () {
                var ridx = Number($(this).data('ridx'));
                var midx = Number($(this).data('midx'));
                var sidx = Number($(this).data('sidx'));
                var rc = self.roleCatalog[ridx];
                if (!rc || !rc.menus || !rc.menus[midx] || !rc.menus[midx].submenus) return;
                rc.menus[midx].submenus.splice(sidx, 1);
                self._syncCatalogMenusToAccounts(rc);
                self._emitChange('settings_menus');
                self._renderSettingsModalBody('tab_set_menus');
            });
        },

        _syncCatalogMenusToAccounts: function (roleCatObj) {
            this.accounts.forEach(function (a) {
                (a.roles || []).forEach(function (r) {
                    if (r.nama_role === roleCatObj.nama_role) {
                        r.menus = JSON.parse(JSON.stringify(roleCatObj.menus || []));
                    }
                });
            });
        }
    };

    global.MppAccountsEngine = MppAccountsEngine;
})(window);
