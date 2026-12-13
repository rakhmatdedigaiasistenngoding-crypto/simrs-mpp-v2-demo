# Simulasi UAT Interaktif Modul MPP v2.1 (`simrs-mpp-v2-demo`)

Portal simulasi *User Acceptance Testing* (UAT) interaktif untuk **Modul Manajemen Pelayanan Pasien (MPP v2.1)** SIMRS Jasmine RSJD Provinsi Lampung.

## Prinsip Keamanan & Privasi (`0% PII`)
- **Hybrid Zero-PII:** Hanya mengekstrak 102 item master klinis (`sb_mpp_master`), 10 pola AI historis ter-sanitasi (`sb_mpp_ai_pola_implementasi`), serta struktur peran/menu terpseudonimisasi dari 8 akun aktif terdaftar.
- Seluruh data pasien bersifat **100% fiktif** (`Pasien Uji-10001..10010`, `RM-UJI-...`, tanpa `tgl_lahir`, tanpa `nik`, tanpa `password`).
- Payload dataset (`data/mpp_demo.enc`) terkompresi Gzip dan terenkripsi `PBKDF2-SHA256 (150.000 iterasi) + AES-256-GCM`. Kode Uji tidak pernah disimpan polos di repositori.

## Akses Lokal
- Portal Simulasi MPP v2.1: `http://localhost/simrs-mpp-v2-demo/`
- Portal Gerbang SSO Kode Uji: `http://localhost/simrs-uat-portal/`
- Portal Terpadu `test_simrs_rdg`: `http://localhost/test_simrs_rdg/`

## Sinkronisasi Ulang Dataset (0% AI)
```powershell
php C:\xampp\htdocs\sim-rsj-new\ai_simrs\tools\sync_mpp_demo.php --no-push
```
*(Gunakan `--push` hanya setelah mendapat persetujuan untuk memublikasikan ke GitHub Pages.)*
