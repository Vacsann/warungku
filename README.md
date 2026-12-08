# WarungKu

Aplikasi web pemesanan dan pengelolaan stok untuk UMKM kuliner. Dibuat untuk mata kuliah
Komputasi Awan dan Terdistribusi (Tugas 9, 10, dan 11), dan akan di-deploy ke Microsoft Azure.

- **Frontend**: HTML, CSS, JavaScript (tanpa framework), berjalan di browser
- **Backend**: Python Flask, REST API dalam format JSON lewat HTTP
- **Data**: hardcoded di memori (list/dict), tanpa database. Data kembali ke kondisi awal setiap server di-restart.

## Struktur folder

```
warungku/
├── backend/
│   ├── app.py              # REST API Flask + data hardcoded
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── css/gaya.css
│   ├── js/api.js           # komunikasi HTTP ke backend
│   ├── js/app.js           # halaman dan router
│   └── fonts/
└── scripts/
    └── info_server.sh      # script bash untuk VM Linux (soal 3)
```

## Menjalankan di komputer sendiri

Backend (port 5000):

```
cd backend
pip install -r requirements.txt
python app.py
```

Frontend (port 8080), di terminal lain:

```
cd frontend
python -m http.server 8080
```

Buka http://localhost:8080 di browser.

Jika backend berjalan di alamat lain (misalnya VM Azure), ubah `ALAMAT_API` di `frontend/js/api.js`.

## Akun contoh

| Peran | Email | Password |
|---|---|---|
| Admin | admin@warungku.id | admin123 |
| Pelanggan | budi@mail.com | budi123 |

Pelanggan baru bisa mendaftar lewat halaman Register.

## Endpoint API

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| Product | POST /api/products | GET /api/products, GET /api/products/{id} | PUT /api/products/{id} | DELETE /api/products/{id} |
| Customer | POST /api/customers | GET /api/customers, GET /api/customers/{id} | PUT /api/customers/{id} | DELETE /api/customers/{id} |
| Order | POST /api/orders | GET /api/orders, GET /api/orders/{id} | PUT /api/orders/{id} (ubah status) | DELETE /api/orders/{id} (batalkan) |

Endpoint lain:

- `POST /api/register`, `POST /api/login`, `POST /api/logout`
- `GET /api/customers/{id}/orders` (riwayat pesanan pelanggan)
- `GET /api/reports/sales` (laporan penjualan), `GET /api/dashboard` (ringkasan admin)
- `GET /api/health` (cek server)

Endpoint selain katalog produk membutuhkan header `Authorization: Bearer <token>` dari hasil login.
Menambah, mengubah, dan menghapus produk, mengelola pelanggan, mengubah status pesanan, serta
melihat laporan hanya bisa dilakukan admin.

## Fitur yang melibatkan lebih dari satu entity

- **Buat pesanan**: memeriksa stok Product, menghitung total, mencatat Order atas nama Customer,
  lalu mengurangi stok. Jika dibatalkan, stok dikembalikan.
- **Riwayat pesanan pelanggan**: Customer, Order, dan Product.
- **Laporan penjualan**: Order dan Product.
