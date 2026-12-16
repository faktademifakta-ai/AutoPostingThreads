# itsalineworld — Script Autopilot Threads (Resmi & Gratis)

Script Node.js mandiri ini menggunakan **Meta Threads API resmi** untuk:
1. Membaca 1 baris berstatus `READY` dari `produk.csv`.
2. Posting teks + gambar (opsional) ke akun Threads `@itsalineworld`.
3. Menunggu 20 detik, lalu otomatis **reply komentar pertama** berisi link Shopee Affiliate / Lynk.id.
4. Mengubah status baris di `produk.csv` menjadi `POSTED` agar tidak pernah terposting dua kali.

> **0% Usage Antigravity Harian:** Script ini berjalan mandiri lewat Node.js / GitHub Actions tanpa memanggil Antigravity.

---

## Langkah 1: Cara Mendapatkan `THREADS_USER_ID` & `THREADS_ACCESS_TOKEN` (Gratis)

1. Buka [Meta for Developers](https://developers.facebook.com/) dan login dengan akun Facebook/Meta yang terhubung ke Instagram/Threads `@itsalineworld`.
2. Klik **My Apps → Create App** → pilih use case **Access the Threads API**.
3. Di menu kiri, masuk ke **Use cases → Access the Threads API → Customize**:
   - Aktifkan izin: `threads_basic` dan `threads_content_publish`.
4. Di menu **App roles → Roles**, tambahkan akun Threads `@itsalineworld` sebagai **Threads Tester**, lalu buka aplikasi/web Threads → **Settings → Account → Website Permissions → Invitations** → klik **Accept**.
5. Buka **Graph API Explorer** (atau menu *User Token Generator* di dashboard Threads API):
   - Generate *Access Token* untuk akun `@itsalineworld`.
   - Tukar menjadi **Long-Lived Token** (berlaku 60 hari dan bisa diperpanjang otomatis) melalui endpoint:
     `GET https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=<APP_SECRET>&access_token=<SHORT_TOKEN>`
   - Ambil `THREADS_USER_ID` kamu dengan membuka:
     `GET https://graph.threads.net/v1.0/me?fields=id,username&access_token=<TOKEN>`

---

## Langkah 2: Uji Coba di Laptop (Dry-Run)

```powershell
node post-threads.mjs --dry-run
```

Untuk tes posting sungguhan 1 kali dari PowerShell:
```powershell
$env:THREADS_USER_ID="ISI_USER_ID_KAMU"
$env:THREADS_ACCESS_TOKEN="ISI_TOKEN_KAMU"
node post-threads.mjs
```

---

## Langkah 3: Jalankan Autopilot Gratis 24/7 di GitHub Actions

1. Buat repository **Private** di GitHub (gratis), lalu upload seluruh isi folder `itsalineworld-threads` ini ke repo tersebut.
2. Masuk ke **Settings → Secrets and variables → Actions → New repository secret**, lalu tambahkan 2 secret:
   - `THREADS_USER_ID`
   - `THREADS_ACCESS_TOKEN`
3. Selesai! Workflow di `.github/workflows/threads-autopost.yml` akan otomatis posting **2x sehari (09:00 WIB & 19:00 WIB)** setiap hari selama masih ada baris `READY` di `produk.csv`.
4. Untuk menambah stok konten mingguan, kamu cukup edit `produk.csv` (bisa langsung dari browser GitHub atau Excel di laptop).

> **Catatan gambar (`image_url`):** Threads API membutuhkan URL gambar yang bisa diakses publik (HTTPS). Cara paling praktis dan gratis: upload foto produk/Aline ke folder publik di repo GitHub (pakai link `raw.githubusercontent.com/...`) atau hosting gambar gratis seperti Imgur/Cloudinary. Jika `image_url` dikosongkan, post otomatis dikirim sebagai teks saja (`TEXT`).
