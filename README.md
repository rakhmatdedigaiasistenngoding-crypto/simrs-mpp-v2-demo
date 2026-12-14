# Simulasi UAT Interaktif Modul MPP v2.1 (`simrs-mpp-v2-demo`)

Portal simulasi *User Acceptance Testing* (UAT) interaktif untuk **Modul Manajemen Pelayanan Pasien (MPP v2.1)** SIMRS Jasmine RSJD Provinsi Lampung.

## Prinsip Keamanan & Privasi (`0% PII`)
- **Hybrid Zero-PII:** Hanya mengekstrak 102 item master klinis (`sb_mpp_master`), 10 pola AI historis ter-sanitasi, serta struktur peran/menu terpseudonimisasi dari akun petugas terdaftar.
- Seluruh data pasien bersifat **100% fiktif** (`Pasien Uji-10001..10010`, `RM-UJI-...`, tanpa `tgl_lahir`, tanpa `nik`, tanpa `password`).
- Payload dataset (`data/mpp_demo.enc`) terkompresi Gzip dan terenkripsi `PBKDF2-SHA256 (150.000 iterasi) + AES-256-GCM`. Kode Uji tidak pernah disimpan polos di repositori.
- Pengiriman hasil Checklist & Evaluasi UAT online terhubung ke backend terpadu (`portal-simrs-rdg`) dengan token ingest terenkripsi di dalam `.enc` dan identitas berbasis inisial (`acct_key`, `0% PII`).

## Akses Online (Penguji UAT)
- Simulasi MPP v2.1 (Mode Penguji): `https://rakhmatdedigaiasistenngoding-crypto.github.io/simrs-mpp-v2-demo/?mode=tester`
- Portal Gerbang SSO Kode Uji: `https://rakhmatdedigaiasistenngoding-crypto.github.io/simrs-uat-portal/`

## Sinkronisasi Ulang Dataset (`0% AI`)
Jalankan utilitas sinkronisasi internal `sync_mpp_demo.php --no-push` pada lingkungan pengembang lokal untuk membangun ulang `data/mpp_demo.enc`.
