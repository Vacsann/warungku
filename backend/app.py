from datetime import date
from functools import wraps
import os
import secrets

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)

# --- Config (Twelve-Factor: Config) ---
# Nilai diambil dari environment variable; fallback hanya untuk development lokal.
# Jangan hardcode host/port/secret di kode produksi.
APP_HOST = os.environ.get("WARUNGKU_HOST", "0.0.0.0")
APP_PORT = int(os.environ.get("WARUNGKU_PORT", "5000"))
APP_DEBUG = os.environ.get("WARUNGKU_DEBUG", "false").lower() in ("1", "true", "yes")
CORS_ORIGINS = os.environ.get("WARUNGKU_CORS_ORIGINS", "*")
BATAS_STOK_MENIPIS = int(os.environ.get("WARUNGKU_STOK_MENIPIS", "10"))

if CORS_ORIGINS.strip() == "*":
    CORS(app)
else:
    origins = [o.strip() for o in CORS_ORIGINS.split(",") if o.strip()]
    CORS(app, resources={r"/api/*": {"origins": origins}})

HARI_INI = date.today().isoformat()

# ---------------------------------------------------------------
# Data hardcoded (tanpa database). Semua data hidup di memori dan
# kembali ke kondisi awal setiap server di-restart.
# ---------------------------------------------------------------
PRODUK = [
    {"id": "P01", "name": "Risol Mayo (isi 5)", "price": 18000, "stock": 25, "category": "Snack"},
    {"id": "P02", "name": "Nasi Ayam Geprek", "price": 15000, "stock": 40, "category": "Makanan"},
    {"id": "P03", "name": "Es Teh Manis", "price": 5000, "stock": 60, "category": "Minuman"},
    {"id": "P04", "name": "Pisang Goreng (isi 6)", "price": 12000, "stock": 8, "category": "Snack"},
    {"id": "P05", "name": "Soto Ayam", "price": 17000, "stock": 30, "category": "Makanan"},
]

PELANGGAN = [
    {"id": "C01", "name": "Budi Santoso", "phone": "081234567890", "address": "Semarang"},
    {"id": "C02", "name": "Siti Aminah", "phone": "082198765432", "address": "Purwokerto"},
    {"id": "C03", "name": "Andi Wijaya", "phone": "085711223344", "address": "Solo"},
]

PESANAN = [
    {"id": "O01", "customer_id": "C03", "status": "pending", "created_at": HARI_INI,
     "items": [{"product_id": "P01", "qty": 2, "subtotal": 36000}], "total": 36000},
    {"id": "O02", "customer_id": "C02", "status": "selesai", "created_at": HARI_INI,
     "items": [{"product_id": "P02", "qty": 2, "subtotal": 30000}], "total": 30000},
    {"id": "O03", "customer_id": "C01", "status": "diproses", "created_at": HARI_INI,
     "items": [{"product_id": "P01", "qty": 2, "subtotal": 36000},
               {"product_id": "P03", "qty": 1, "subtotal": 5000}], "total": 41000},
]

AKUN = [
    {"id": "U01", "email": "admin@warungku.id", "password": generate_password_hash("admin123"),
     "role": "admin", "name": "Admin WarungKu", "customer_id": None},
    {"id": "U02", "email": "budi@mail.com", "password": generate_password_hash("budi123"),
     "role": "pelanggan", "name": "Budi Santoso", "customer_id": "C01"},
]

SESI = {}  # token -> id akun
STATUS_PESANAN = ("pending", "diproses", "selesai")


# ---------------------------------------------------------------
# Fungsi bantu
# ---------------------------------------------------------------
def cari(daftar, id_data):
    return next((item for item in daftar if item["id"] == id_data), None)


def id_berikutnya(daftar, awalan):
    angka = [int(item["id"][1:]) for item in daftar]
    return f"{awalan}{(max(angka) + 1) if angka else 1:02d}"


def galat(pesan, kode=400):
    return jsonify({"error": pesan}), kode


def akun_aktif():
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    id_akun = SESI.get(header[7:])
    return cari(AKUN, id_akun) if id_akun else None


def wajib_login(peran=None):
    def pembungkus(fungsi):
        @wraps(fungsi)
        def dalam(*args, **kwargs):
            akun = akun_aktif()
            if akun is None:
                return galat("Silakan login terlebih dahulu", 401)
            if peran and akun["role"] != peran:
                return galat("Akses ditolak untuk peran Anda", 403)
            return fungsi(akun, *args, **kwargs)
        return dalam
    return pembungkus


def data_akun(akun):
    return {"id": akun["id"], "name": akun["name"], "email": akun["email"],
            "role": akun["role"], "customer_id": akun["customer_id"]}


def bacaan_pesanan(pesanan):
    pelanggan = cari(PELANGGAN, pesanan["customer_id"])
    hasil = dict(pesanan)
    hasil["customer_name"] = pelanggan["name"] if pelanggan else "-"
    hasil["items"] = []
    for item in pesanan["items"]:
        produk = cari(PRODUK, item["product_id"])
        hasil["items"].append({**item, "name": produk["name"] if produk else item["product_id"]})
    return hasil


def hitung_terlaris():
    jumlah = {}
    for pesanan in PESANAN:
        if pesanan["status"] != "selesai":
            continue
        for item in pesanan["items"]:
            jumlah[item["product_id"]] = jumlah.get(item["product_id"], 0) + item["qty"]
    urutan = sorted(jumlah.items(), key=lambda pasangan: pasangan[1], reverse=True)
    return [{"product_id": pid, "name": cari(PRODUK, pid)["name"], "terjual": qty}
            for pid, qty in urutan if cari(PRODUK, pid)]


@app.after_request
def beri_header_cors(respons):
    respons.headers["Access-Control-Allow-Origin"] = "*"
    respons.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    respons.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    return respons


@app.before_request
def tangani_preflight():
    if request.method == "OPTIONS":
        return "", 204


# ---------------------------------------------------------------
# Autentikasi
# ---------------------------------------------------------------
@app.post("/api/register")
def register():
    isi = request.get_json(silent=True) or {}
    nama = str(isi.get("name", "")).strip()
    email = str(isi.get("email", "")).strip().lower()
    sandi = str(isi.get("password", ""))
    if not nama or not email or len(sandi) < 6:
        return galat("Nama, email, dan password (minimal 6 karakter) wajib diisi")
    if any(akun["email"] == email for akun in AKUN):
        return galat("Email sudah terdaftar", 409)

    pelanggan_baru = {"id": id_berikutnya(PELANGGAN, "C"), "name": nama,
                      "phone": str(isi.get("phone", "")).strip(),
                      "address": str(isi.get("address", "")).strip()}
    PELANGGAN.append(pelanggan_baru)
    akun_baru = {"id": id_berikutnya(AKUN, "U"), "email": email,
                 "password": generate_password_hash(sandi), "role": "pelanggan",
                 "name": nama, "customer_id": pelanggan_baru["id"]}
    AKUN.append(akun_baru)
    return jsonify(data_akun(akun_baru)), 201


@app.post("/api/login")
def login():
    isi = request.get_json(silent=True) or {}
    email = str(isi.get("email", "")).strip().lower()
    akun = next((a for a in AKUN if a["email"] == email), None)
    if akun is None or not check_password_hash(akun["password"], str(isi.get("password", ""))):
        return galat("Email atau password salah", 401)
    token = secrets.token_hex(16)
    SESI[token] = akun["id"]
    return jsonify({"token": token, "user": data_akun(akun)})


@app.post("/api/logout")
@wajib_login()
def logout(akun):
    token = request.headers["Authorization"][7:]
    SESI.pop(token, None)
    return jsonify({"pesan": "Berhasil logout"})


# ---------------------------------------------------------------
# Produk
# ---------------------------------------------------------------
def periksa_produk(isi):
    nama = str(isi.get("name", "")).strip()
    kategori = str(isi.get("category", "")).strip()
    try:
        harga = int(isi.get("price"))
        stok = int(isi.get("stock"))
    except (TypeError, ValueError):
        return None, "Harga dan stok harus berupa angka"
    if not nama or not kategori:
        return None, "Nama dan kategori wajib diisi"
    if harga <= 0 or stok < 0:
        return None, "Harga harus lebih dari 0 dan stok tidak boleh negatif"
    return {"name": nama, "price": harga, "stock": stok, "category": kategori}, None


@app.get("/api/products")
def daftar_produk():
    kata = request.args.get("q", "").strip().lower()
    hasil = [p for p in PRODUK if kata in p["name"].lower() or kata in p["category"].lower()]
    return jsonify(hasil)


@app.get("/api/products/<id_produk>")
def detail_produk(id_produk):
    produk = cari(PRODUK, id_produk)
    return jsonify(produk) if produk else galat("Produk tidak ditemukan", 404)


@app.post("/api/products")
@wajib_login("admin")
def tambah_produk(akun):
    data, pesan = periksa_produk(request.get_json(silent=True) or {})
    if pesan:
        return galat(pesan)
    produk_baru = {"id": id_berikutnya(PRODUK, "P"), **data}
    PRODUK.append(produk_baru)
    return jsonify(produk_baru), 201


@app.put("/api/products/<id_produk>")
@wajib_login("admin")
def ubah_produk(akun, id_produk):
    produk = cari(PRODUK, id_produk)
    if produk is None:
        return galat("Produk tidak ditemukan", 404)
    data, pesan = periksa_produk(request.get_json(silent=True) or {})
    if pesan:
        return galat(pesan)
    produk.update(data)
    return jsonify(produk)


@app.delete("/api/products/<id_produk>")
@wajib_login("admin")
def hapus_produk(akun, id_produk):
    produk = cari(PRODUK, id_produk)
    if produk is None:
        return galat("Produk tidak ditemukan", 404)
    dipakai = any(i["product_id"] == id_produk for p in PESANAN for i in p["items"])
    if dipakai:
        return galat("Produk sudah dipakai di pesanan, tidak bisa dihapus", 409)
    PRODUK.remove(produk)
    return jsonify({"pesan": "Produk dihapus"})


# ---------------------------------------------------------------
# Pelanggan
# ---------------------------------------------------------------
def periksa_pelanggan(isi):
    nama = str(isi.get("name", "")).strip()
    if not nama:
        return None, "Nama pelanggan wajib diisi"
    return {"name": nama, "phone": str(isi.get("phone", "")).strip(),
            "address": str(isi.get("address", "")).strip()}, None


@app.get("/api/customers")
@wajib_login("admin")
def daftar_pelanggan(akun):
    kata = request.args.get("q", "").strip().lower()
    return jsonify([p for p in PELANGGAN if kata in p["name"].lower()])


@app.get("/api/customers/<id_pelanggan>")
@wajib_login("admin")
def detail_pelanggan(akun, id_pelanggan):
    pelanggan = cari(PELANGGAN, id_pelanggan)
    return jsonify(pelanggan) if pelanggan else galat("Pelanggan tidak ditemukan", 404)


@app.get("/api/customers/<id_pelanggan>/orders")
@wajib_login("admin")
def riwayat_pelanggan(akun, id_pelanggan):
    if cari(PELANGGAN, id_pelanggan) is None:
        return galat("Pelanggan tidak ditemukan", 404)
    milik = [bacaan_pesanan(p) for p in PESANAN if p["customer_id"] == id_pelanggan]
    return jsonify(milik)


@app.post("/api/customers")
@wajib_login("admin")
def tambah_pelanggan(akun):
    data, pesan = periksa_pelanggan(request.get_json(silent=True) or {})
    if pesan:
        return galat(pesan)
    pelanggan_baru = {"id": id_berikutnya(PELANGGAN, "C"), **data}
    PELANGGAN.append(pelanggan_baru)
    return jsonify(pelanggan_baru), 201


@app.put("/api/customers/<id_pelanggan>")
@wajib_login("admin")
def ubah_pelanggan(akun, id_pelanggan):
    pelanggan = cari(PELANGGAN, id_pelanggan)
    if pelanggan is None:
        return galat("Pelanggan tidak ditemukan", 404)
    data, pesan = periksa_pelanggan(request.get_json(silent=True) or {})
    if pesan:
        return galat(pesan)
    pelanggan.update(data)
    return jsonify(pelanggan)


@app.delete("/api/customers/<id_pelanggan>")
@wajib_login("admin")
def hapus_pelanggan(akun, id_pelanggan):
    pelanggan = cari(PELANGGAN, id_pelanggan)
    if pelanggan is None:
        return galat("Pelanggan tidak ditemukan", 404)
    if any(p["customer_id"] == id_pelanggan for p in PESANAN):
        return galat("Pelanggan masih punya pesanan, tidak bisa dihapus", 409)
    PELANGGAN.remove(pelanggan)
    return jsonify({"pesan": "Pelanggan dihapus"})


# ---------------------------------------------------------------
# Pesanan (melibatkan Customer, Product, dan Order)
# ---------------------------------------------------------------
@app.get("/api/orders")
@wajib_login()
def daftar_pesanan(akun):
    semua = PESANAN if akun["role"] == "admin" else \
        [p for p in PESANAN if p["customer_id"] == akun["customer_id"]]
    urut = sorted(semua, key=lambda p: p["id"], reverse=True)
    return jsonify([bacaan_pesanan(p) for p in urut])


@app.get("/api/orders/<id_pesanan>")
@wajib_login()
def detail_pesanan(akun, id_pesanan):
    pesanan = cari(PESANAN, id_pesanan)
    if pesanan is None:
        return galat("Pesanan tidak ditemukan", 404)
    if akun["role"] != "admin" and pesanan["customer_id"] != akun["customer_id"]:
        return galat("Akses ditolak", 403)
    return jsonify(bacaan_pesanan(pesanan))


@app.post("/api/orders")
@wajib_login()
def buat_pesanan(akun):
    isi = request.get_json(silent=True) or {}
    id_pelanggan = akun["customer_id"] if akun["role"] == "pelanggan" else isi.get("customer_id")
    if cari(PELANGGAN, id_pelanggan) is None:
        return galat("Pelanggan tidak valid")

    # gabungkan baris yang produknya sama, lalu cek semua stok sebelum ada yang dikurangi
    permintaan = {}
    for baris in isi.get("items") or []:
        try:
            qty = int(baris.get("qty"))
        except (TypeError, ValueError):
            return galat("Jumlah harus berupa angka")
        if qty <= 0:
            return galat("Jumlah harus lebih dari 0")
        permintaan[baris.get("product_id")] = permintaan.get(baris.get("product_id"), 0) + qty
    if not permintaan:
        return galat("Pesanan harus berisi minimal satu produk")

    rincian, total = [], 0
    for id_produk, qty in permintaan.items():
        produk = cari(PRODUK, id_produk)
        if produk is None:
            return galat(f"Produk {id_produk} tidak ditemukan", 404)
        if produk["stock"] < qty:
            return galat(f"Stok {produk['name']} tidak cukup (tersisa {produk['stock']})", 409)
        subtotal = produk["price"] * qty
        rincian.append({"product_id": id_produk, "qty": qty, "subtotal": subtotal})
        total += subtotal

    for baris in rincian:
        cari(PRODUK, baris["product_id"])["stock"] -= baris["qty"]
    pesanan_baru = {"id": id_berikutnya(PESANAN, "O"), "customer_id": id_pelanggan,
                    "items": rincian, "total": total, "status": "pending",
                    "created_at": date.today().isoformat()}
    PESANAN.append(pesanan_baru)
    return jsonify(bacaan_pesanan(pesanan_baru)), 201


@app.put("/api/orders/<id_pesanan>")
@wajib_login("admin")
def ubah_status_pesanan(akun, id_pesanan):
    pesanan = cari(PESANAN, id_pesanan)
    if pesanan is None:
        return galat("Pesanan tidak ditemukan", 404)
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in STATUS_PESANAN:
        return galat("Status harus pending, diproses, atau selesai")
    pesanan["status"] = status
    return jsonify(bacaan_pesanan(pesanan))


@app.delete("/api/orders/<id_pesanan>")
@wajib_login()
def batalkan_pesanan(akun, id_pesanan):
    pesanan = cari(PESANAN, id_pesanan)
    if pesanan is None:
        return galat("Pesanan tidak ditemukan", 404)
    if akun["role"] != "admin" and pesanan["customer_id"] != akun["customer_id"]:
        return galat("Akses ditolak", 403)
    if pesanan["status"] == "selesai":
        return galat("Pesanan yang sudah selesai tidak bisa dibatalkan", 409)
    for baris in pesanan["items"]:  # kembalikan stok
        produk = cari(PRODUK, baris["product_id"])
        if produk:
            produk["stock"] += baris["qty"]
    PESANAN.remove(pesanan)
    return jsonify({"pesan": "Pesanan dibatalkan"})


# ---------------------------------------------------------------
# Laporan dan dashboard
# ---------------------------------------------------------------
@app.get("/api/reports/sales")
@wajib_login("admin")
def laporan_penjualan(akun):
    selesai = [p for p in PESANAN if p["status"] == "selesai"]
    return jsonify({"total_pendapatan": sum(p["total"] for p in selesai),
                    "jumlah_pesanan_selesai": len(selesai),
                    "produk_terlaris": hitung_terlaris()})


@app.get("/api/dashboard")
@wajib_login("admin")
def ringkasan_dashboard(akun):
    hari_ini = [p for p in PESANAN if p["created_at"] == date.today().isoformat()]
    terbaru = sorted(PESANAN, key=lambda p: p["id"], reverse=True)[:3]
    return jsonify({
        "pesanan_hari_ini": len(hari_ini),
        "pendapatan_hari_ini": sum(p["total"] for p in hari_ini if p["status"] == "selesai"),
        "stok_menipis": len([p for p in PRODUK if p["stock"] < BATAS_STOK_MENIPIS]),
        "pesanan_terbaru": [bacaan_pesanan(p) for p in terbaru],
        "produk_terlaris": hitung_terlaris()[:3],
    })


@app.get("/api/health")
def cek_kesehatan():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    # Host, port, dan debug dikonfigurasi lewat environment (bukan hardcode).
    app.run(host=APP_HOST, port=APP_PORT, debug=APP_DEBUG)
