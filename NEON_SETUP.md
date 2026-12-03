# Menjalankan aplikasi dengan Neon di Vercel

## Environment variables

Atur variabel berikut di Vercel Project Settings → Environment Variables:

- `DATABASE_URL`: connection string Postgres dari Neon. Simpan sebagai Secret.
- `ADMIN_USERNAME`: nama akun administrator. Simpan sebagai Secret.
- `ADMIN_PASSWORD`: kata sandi administrator yang kuat dan unik. Simpan sebagai Secret.

Aktifkan variabel untuk environment yang digunakan, minimal Production, lalu redeploy. Jangan commit connection string atau kata sandi ke Git.

Saat aplikasi pertama kali terhubung, skema tabel dibuat otomatis di Neon. Database baru tidak berisi dataset sebelumnya; masuk ke ETL dan unggah ulang CSV yang diperlukan.

## Pengembangan lokal

Tambahkan variabel yang sama ke `.env.local` di root proyek. File `.env.local` tidak boleh dimasukkan ke Git.
