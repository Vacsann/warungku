const app = document.getElementById("app");

const MENU_ADMIN = [
  ["#/dashboard", "Dashboard"],
  ["#/produk", "Produk"],
  ["#/pelanggan", "Pelanggan"],
  ["#/pesanan", "Pesanan"],
  ["#/laporan", "Laporan"],
  ["#/profil", "Profil Tim"],
];
const MENU_PELANGGAN = [
  ["#/katalog", "Katalog"],
  ["#/buat-pesanan", "Buat Pesanan"],
  ["#/pesanan", "Riwayat Pesanan"],
  ["#/profil", "Profil Tim"],
];

// keranjang disimpan di memori selama halaman belum di-refresh
const keranjang = [];

/* ------------------------- fungsi bantu ------------------------- */

function esc(teks) {
  const pengganti = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(teks ?? "").replace(/[&<>"']/g, (huruf) => pengganti[huruf]);
}

function rupiah(angka) {
  return "Rp " + Number(angka).toLocaleString("id-ID");
}

function badgeStatus(status) {
  return `<span class="badge badge-${esc(status)}">${esc(status)}</span>`;
}

function tampilkanToast(pesan, jenis = "sukses") {
  const wadah = document.getElementById("pemberitahuan");
  const toast = document.createElement("div");
  toast.className = "toast " + jenis;
  toast.textContent = pesan;
  wadah.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function halamanAwal(user) {
  return user.role === "admin" ? "#/dashboard" : "#/katalog";
}

function keluar() {
  panggilApi("/logout", "POST").catch(() => {});
  hapusSesi();
  keranjang.length = 0;
  location.hash = "#/login";
}

function kerangka(isi) {
  const sesi = ambilSesi();
  const menu = sesi.user.role === "admin" ? MENU_ADMIN : MENU_PELANGGAN;
  const aktif = location.hash.split("?")[0];
  const tautan = menu
    .map(([alamat, nama]) => `<a href="${alamat}" class="${alamat === aktif ? "aktif" : ""}">${nama}</a>`)
    .join("");

  app.innerHTML = `
    <header class="navbar">
      <span class="merek">WarungKu</span>
      <nav class="menu">${tautan}</nav>
      <div class="pengguna">${esc(sesi.user.name)} <span>|</span>
        <button id="tombol-keluar">Logout</button></div>
    </header>
    <main class="kontainer">${isi}</main>`;
  document.getElementById("tombol-keluar").addEventListener("click", keluar);
}

function tampilkanGalat(error) {
  kerangka(`<div class="galat">${esc(error.message)}</div>`);
}

/* ------------------------- modal ------------------------- */

function tutupModal() {
  document.getElementById("lapisan-modal").innerHTML = "";
}

function bukaModal({ judul, isi, labelSimpan, labelBatal = "Batal", saatSimpan }) {
  const lapisan = document.getElementById("lapisan-modal");
  const tombolSimpan = labelSimpan ? `<button class="tombol tombol-simpan">${esc(labelSimpan)}</button>` : "";
  lapisan.innerHTML = `
    <div class="modal">
      <h2>${esc(judul)}</h2>
      <form id="form-modal">
        ${isi}
        <div id="galat-modal"></div>
        <div class="tombol-modal">
          <button type="button" class="tombol" id="batal-modal">${esc(labelBatal)}</button>
          ${tombolSimpan}
        </div>
      </form>
    </div>`;

  document.getElementById("batal-modal").addEventListener("click", tutupModal);
  lapisan.onclick = (e) => { if (e.target === lapisan) tutupModal(); };
  document.getElementById("form-modal").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!saatSimpan) return;
    try {
      await saatSimpan(new FormData(e.target));
    } catch (galat) {
      document.getElementById("galat-modal").innerHTML = `<div class="galat">${esc(galat.message)}</div>`;
    }
  });
}

/* ------------------------- login dan register ------------------------- */

function tampilLogin() {
  app.innerHTML = `
    <div class="halaman-masuk"><div class="kotak-masuk">
      <div class="kepala">WarungKu</div>
      <div class="badan">
        <h1>Halaman Login</h1>
        <form id="form-login">
          <label for="email">Email</label>
          <input type="email" id="email" placeholder="nama@email.com" required>
          <label for="password">Password</label>
          <input type="password" id="password" placeholder="Password" required>
          <div id="pesan-galat"></div>
          <button class="tombol tombol-simpan tombol-lebar" style="margin-top:22px">Masuk</button>
        </form>
        <p class="tautan-bawah">Belum punya akun? <a href="#/register">Daftar di sini</a></p>
        <p class="catatan">Admin → Dashboard pengelola<br>Pelanggan → Katalog produk</p>
        <p class="tautan-bawah"><a href="#/profil">Lihat Profil Tim Pengembang</a></p>
      </div>
    </div></div>`;

  document.getElementById("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const hasil = await panggilApi("/login", "POST", {
        email: document.getElementById("email").value,
        password: document.getElementById("password").value,
      });
      simpanSesi(hasil);
      location.hash = halamanAwal(hasil.user);
    } catch (galat) {
      document.getElementById("pesan-galat").innerHTML = `<div class="galat">${esc(galat.message)}</div>`;
    }
  });
}

function tampilRegister() {
  app.innerHTML = `
    <div class="halaman-masuk"><div class="kotak-masuk">
      <div class="kepala">WarungKu</div>
      <div class="badan">
        <h1>Halaman Register</h1>
        <form id="form-register">
          <label for="nama">Nama Lengkap</label>
          <input id="nama" placeholder="Nama lengkap" required>
          <label for="email">Email</label>
          <input type="email" id="email" placeholder="nama@email.com" required>
          <label for="password">Password</label>
          <input type="password" id="password" placeholder="Minimal 6 karakter" minlength="6" required>
          <label for="konfirmasi">Konfirmasi Password</label>
          <input type="password" id="konfirmasi" placeholder="Ulangi password" required>
          <div id="pesan-galat"></div>
          <button class="tombol tombol-simpan tombol-lebar" style="margin-top:22px">Daftar</button>
        </form>
        <p class="tautan-bawah">Sudah punya akun? <a href="#/login">Masuk</a></p>
      </div>
    </div></div>`;

  document.getElementById("form-register").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tampilGalat = (teks) => {
      document.getElementById("pesan-galat").innerHTML = `<div class="galat">${esc(teks)}</div>`;
    };
    const sandi = document.getElementById("password").value;
    if (sandi !== document.getElementById("konfirmasi").value) {
      tampilGalat("Konfirmasi password tidak sama");
      return;
    }
    try {
      await panggilApi("/register", "POST", {
        name: document.getElementById("nama").value,
        email: document.getElementById("email").value,
        password: sandi,
      });
      location.hash = "#/login";
      tampilkanToast("Pendaftaran berhasil, silakan login");
    } catch (galat) {
      tampilGalat(galat.message);
    }
  });
}

/* ------------------------- dashboard admin ------------------------- */

async function tampilDashboard() {
  kerangka(`<p class="kosong">Memuat dashboard...</p>`);
  try {
    const d = await panggilApi("/dashboard");
    const terbanyak = Math.max(1, ...d.produk_terlaris.map((p) => p.terjual));

    const barisPesanan = d.pesanan_terbaru.map((p) => `
      <tr><td>${esc(p.id)}</td><td>${esc(p.customer_name)}</td>
          <td>${rupiah(p.total)}</td><td>${badgeStatus(p.status)}</td></tr>`).join("");
    const batang = d.produk_terlaris.length
      ? d.produk_terlaris.map((p) => `
          <div class="baris-batang"><span>${esc(p.name)}</span>
            <div class="batang" style="width:${(p.terjual / terbanyak) * 100}%"></div>
            <span>${p.terjual}</span></div>`).join("")
      : `<p class="kosong">Belum ada penjualan selesai</p>`;

    kerangka(`
      <div class="judul-halaman"><h1>Dashboard</h1></div>
      <div class="grid-3">
        <div class="kartu statistik"><div class="label">Pesanan Hari Ini</div><div class="nilai">${d.pesanan_hari_ini}</div></div>
        <div class="kartu statistik"><div class="label">Pendapatan Hari Ini</div><div class="nilai">${rupiah(d.pendapatan_hari_ini)}</div></div>
        <div class="kartu statistik peringatan"><div class="label">Stok Menipis</div><div class="nilai">${d.stok_menipis} produk</div></div>
      </div>
      <div class="dua-kolom">
        <div>
          <h2 style="font-size:17px;margin-bottom:10px">Pesanan Terbaru</h2>
          <div class="tabel-bungkus"><table>
            <thead><tr><th>ID</th><th>Pelanggan</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>${barisPesanan}</tbody>
          </table></div>
        </div>
        <div class="kartu"><h2 style="font-size:17px">Produk Terlaris</h2>${batang}</div>
      </div>`);
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- katalog (pelanggan) ------------------------- */

function tambahKeKeranjang(produk, qty = 1) {
  const ada = keranjang.find((baris) => baris.product_id === produk.id);
  const sudah = ada ? ada.qty : 0;
  if (sudah + qty > produk.stock) {
    tampilkanToast(`Stok ${produk.name} hanya ${produk.stock}`, "gagal");
    return false;
  }
  if (ada) ada.qty += qty;
  else keranjang.push({ product_id: produk.id, name: produk.name, price: produk.price, qty });
  return true;
}

async function tampilKatalog() {
  kerangka(`<p class="kosong">Memuat katalog...</p>`);
  try {
    const semuaProduk = await panggilApi("/products");

    const gambarKartu = (daftar) => daftar.map((p) => `
      <div class="kartu">
        <span class="badge badge-kategori">${esc(p.category)}</span>
        <h3 style="font-size:16px;margin:10px 0 4px">${esc(p.name)}</h3>
        <div style="font-weight:600;color:var(--biru)">${rupiah(p.price)}</div>
        <div class="${p.stock < 10 ? "stok-sedikit" : ""}" style="font-size:13px;margin:6px 0 14px">Stok: ${p.stock}</div>
        <button class="tombol tombol-biasa" data-id="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>+ Keranjang</button>
      </div>`).join("") || `<p class="kosong">Produk tidak ditemukan</p>`;

    kerangka(`
      <div class="judul-halaman"><h1>Katalog Produk</h1>
        <input class="pencarian" id="cari" placeholder="Cari produk..."></div>
      <div class="grid-produk" id="daftar-kartu">${gambarKartu(semuaProduk)}</div>`);

    const wadah = document.getElementById("daftar-kartu");
    document.getElementById("cari").addEventListener("input", (e) => {
      const kata = e.target.value.toLowerCase();
      wadah.innerHTML = gambarKartu(semuaProduk.filter((p) =>
        p.name.toLowerCase().includes(kata) || p.category.toLowerCase().includes(kata)));
    });
    wadah.addEventListener("click", (e) => {
      const tombol = e.target.closest("button[data-id]");
      if (!tombol) return;
      const produk = semuaProduk.find((p) => p.id === tombol.dataset.id);
      if (tambahKeKeranjang(produk)) tampilkanToast(`${produk.name} masuk keranjang`);
    });
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- kelola produk ------------------------- */

function formProduk(p = {}) {
  return `
    <label>Nama Produk</label><input name="name" value="${esc(p.name)}" required>
    <label>Harga (Rp)</label><input name="price" type="number" min="1" value="${esc(p.price)}" required>
    <label>Stok</label><input name="stock" type="number" min="0" value="${esc(p.stock)}" required>
    <label>Kategori</label>
    <input name="category" list="daftar-kategori" value="${esc(p.category)}" required>
    <datalist id="daftar-kategori"><option>Makanan</option><option>Minuman</option><option>Snack</option></datalist>`;
}

async function tampilProduk() {
  kerangka(`<p class="kosong">Memuat produk...</p>`);
  try {
    const semuaProduk = await panggilApi("/products");

    const gambarBaris = (daftar) => daftar.map((p) => `
      <tr><td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${rupiah(p.price)}</td>
        <td class="${p.stock < 10 ? "stok-sedikit" : ""}">${p.stock}</td>
        <td><span class="badge badge-kategori">${esc(p.category)}</span></td>
        <td class="aksi">
          <button class="tombol tombol-edit" data-edit="${esc(p.id)}">Edit</button>
          <button class="tombol tombol-hapus" data-hapus="${esc(p.id)}">Hapus</button>
        </td></tr>`).join("") || `<tr><td colspan="6" class="kosong">Produk tidak ditemukan</td></tr>`;

    kerangka(`
      <div class="judul-halaman"><h1>Halaman Kelola Produk</h1></div>
      <div class="judul-halaman">
        <button class="tombol tombol-simpan" id="tambah">+ Tambah Produk</button>
        <input class="pencarian" id="cari" placeholder="Cari produk...">
      </div>
      <div class="tabel-bungkus"><table>
        <thead><tr><th>ID</th><th>Nama Produk</th><th>Harga</th><th>Stok</th><th>Kategori</th><th>Aksi</th></tr></thead>
        <tbody id="isi-tabel">${gambarBaris(semuaProduk)}</tbody>
      </table></div>`);

    const isiTabel = document.getElementById("isi-tabel");
    document.getElementById("cari").addEventListener("input", (e) => {
      const kata = e.target.value.toLowerCase();
      isiTabel.innerHTML = gambarBaris(semuaProduk.filter((p) =>
        p.name.toLowerCase().includes(kata) || p.category.toLowerCase().includes(kata)));
    });

    const dataDariForm = (f) => ({
      name: f.get("name"), price: f.get("price"), stock: f.get("stock"), category: f.get("category"),
    });

    document.getElementById("tambah").addEventListener("click", () => {
      bukaModal({
        judul: "Tambah Produk", isi: formProduk(), labelSimpan: "Simpan",
        saatSimpan: async (f) => {
          await panggilApi("/products", "POST", dataDariForm(f));
          tutupModal(); tampilkanToast("Produk ditambahkan"); tampilProduk();
        },
      });
    });

    isiTabel.addEventListener("click", async (e) => {
      const idEdit = e.target.dataset.edit;
      const idHapus = e.target.dataset.hapus;
      if (idEdit) {
        const produk = semuaProduk.find((p) => p.id === idEdit);
        bukaModal({
          judul: "Edit Produk " + idEdit, isi: formProduk(produk), labelSimpan: "Simpan Perubahan",
          saatSimpan: async (f) => {
            await panggilApi("/products/" + idEdit, "PUT", dataDariForm(f));
            tutupModal(); tampilkanToast("Produk diperbarui"); tampilProduk();
          },
        });
      }
      if (idHapus && confirm("Hapus produk " + idHapus + "?")) {
        try {
          await panggilApi("/products/" + idHapus, "DELETE");
          tampilkanToast("Produk dihapus"); tampilProduk();
        } catch (galat) {
          tampilkanToast(galat.message, "gagal");
        }
      }
    });
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- kelola pelanggan ------------------------- */

function formPelanggan(p = {}) {
  return `
    <label>Nama</label><input name="name" value="${esc(p.name)}" required>
    <label>No. Telepon</label><input name="phone" value="${esc(p.phone)}">
    <label>Alamat</label><input name="address" value="${esc(p.address)}">`;
}

async function tampilPelanggan() {
  kerangka(`<p class="kosong">Memuat pelanggan...</p>`);
  try {
    const semuaPelanggan = await panggilApi("/customers");
    const baris = semuaPelanggan.map((p) => `
      <tr><td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${esc(p.phone)}</td><td>${esc(p.address)}</td>
        <td class="aksi">
          <button class="tombol tombol-biasa" style="padding:4px 14px" data-riwayat="${esc(p.id)}">Riwayat</button>
          <button class="tombol tombol-edit" data-edit="${esc(p.id)}">Edit</button>
          <button class="tombol tombol-hapus" data-hapus="${esc(p.id)}">Hapus</button>
        </td></tr>`).join("");

    kerangka(`
      <div class="judul-halaman"><h1>Halaman Kelola Pelanggan</h1>
        <button class="tombol tombol-simpan" id="tambah">+ Tambah Pelanggan</button></div>
      <div class="tabel-bungkus"><table>
        <thead><tr><th>ID</th><th>Nama</th><th>Telepon</th><th>Alamat</th><th>Aksi</th></tr></thead>
        <tbody id="isi-tabel">${baris}</tbody>
      </table></div>`);

    const dataDariForm = (f) => ({ name: f.get("name"), phone: f.get("phone"), address: f.get("address") });

    document.getElementById("tambah").addEventListener("click", () => {
      bukaModal({
        judul: "Tambah Pelanggan", isi: formPelanggan(), labelSimpan: "Simpan",
        saatSimpan: async (f) => {
          await panggilApi("/customers", "POST", dataDariForm(f));
          tutupModal(); tampilkanToast("Pelanggan ditambahkan"); tampilPelanggan();
        },
      });
    });

    document.getElementById("isi-tabel").addEventListener("click", async (e) => {
      const { edit, hapus, riwayat } = e.target.dataset;
      if (edit) {
        const pelanggan = semuaPelanggan.find((p) => p.id === edit);
        bukaModal({
          judul: "Edit Pelanggan " + edit, isi: formPelanggan(pelanggan), labelSimpan: "Simpan Perubahan",
          saatSimpan: async (f) => {
            await panggilApi("/customers/" + edit, "PUT", dataDariForm(f));
            tutupModal(); tampilkanToast("Pelanggan diperbarui"); tampilPelanggan();
          },
        });
      }
      if (hapus && confirm("Hapus pelanggan " + hapus + "?")) {
        try {
          await panggilApi("/customers/" + hapus, "DELETE");
          tampilkanToast("Pelanggan dihapus"); tampilPelanggan();
        } catch (galat) {
          tampilkanToast(galat.message, "gagal");
        }
      }
      if (riwayat) {
        try {
          const daftar = await panggilApi(`/customers/${riwayat}/orders`);
          const isi = daftar.length ? daftar.map((p) => `
            <div class="kartu" style="margin-top:12px;padding:12px 14px">
              <div style="display:flex;justify-content:space-between"><strong>${esc(p.id)}</strong>
                <span>${esc(p.created_at)} ${badgeStatus(p.status)}</span></div>
              ${p.items.map((i) => `<div class="baris-ringkasan"><span>${i.qty} x ${esc(i.name)}</span><span>${rupiah(i.subtotal)}</span></div>`).join("")}
              <div class="baris-ringkasan"><strong>Total</strong><strong>${rupiah(p.total)}</strong></div>
            </div>`).join("") : `<p class="kosong">Belum ada pesanan</p>`;
          bukaModal({ judul: "Riwayat Pesanan " + riwayat, isi, labelBatal: "Tutup" });
        } catch (galat) {
          tampilkanToast(galat.message, "gagal");
        }
      }
    });
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- daftar pesanan ------------------------- */

async function tampilPesanan() {
  kerangka(`<p class="kosong">Memuat pesanan...</p>`);
  try {
    const sesi = ambilSesi();
    const admin = sesi.user.role === "admin";
    const daftar = await panggilApi("/orders");

    const baris = daftar.map((p) => {
      const kolomStatus = admin
        ? `<select data-status="${esc(p.id)}" style="padding:4px 8px;width:auto">
             ${["pending", "diproses", "selesai"].map((s) =>
               `<option ${s === p.status ? "selected" : ""}>${s}</option>`).join("")}
           </select>`
        : badgeStatus(p.status);
      return `<tr><td>${esc(p.id)}</td>${admin ? `<td>${esc(p.customer_name)}</td>` : ""}
        <td>${esc(p.created_at)}</td><td>${rupiah(p.total)}</td><td>${kolomStatus}</td>
        <td class="aksi">
          <button class="tombol tombol-biasa" style="padding:4px 14px" data-detail="${esc(p.id)}">Detail</button>
          ${p.status !== "selesai" ? `<button class="tombol tombol-hapus" data-batal="${esc(p.id)}">Batalkan</button>` : ""}
        </td></tr>`;
    }).join("") || `<tr><td colspan="6" class="kosong">Belum ada pesanan</td></tr>`;

    kerangka(`
      <div class="judul-halaman"><h1>${admin ? "Halaman Kelola Pesanan" : "Riwayat Pesanan"}</h1>
        <a class="tombol tombol-simpan" href="#/buat-pesanan">+ Buat Pesanan</a></div>
      <div class="tabel-bungkus"><table>
        <thead><tr><th>ID</th>${admin ? "<th>Pelanggan</th>" : ""}<th>Tanggal</th><th>Total</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody id="isi-tabel">${baris}</tbody>
      </table></div>`);

    const isiTabel = document.getElementById("isi-tabel");
    isiTabel.addEventListener("change", async (e) => {
      const id = e.target.dataset.status;
      if (!id) return;
      try {
        await panggilApi("/orders/" + id, "PUT", { status: e.target.value });
        tampilkanToast(`Status ${id} menjadi ${e.target.value}`);
        tampilPesanan();
      } catch (galat) {
        tampilkanToast(galat.message, "gagal");
      }
    });
    isiTabel.addEventListener("click", async (e) => {
      const { detail, batal } = e.target.dataset;
      if (detail) {
        const pesanan = daftar.find((p) => p.id === detail);
        const isi = `
          <p style="color:var(--teks-redup);margin:4px 0 10px">${esc(pesanan.customer_name)} · ${esc(pesanan.created_at)} ${badgeStatus(pesanan.status)}</p>
          ${pesanan.items.map((i) => `<div class="baris-ringkasan"><span>${i.qty} x ${esc(i.name)}</span><span>${rupiah(i.subtotal)}</span></div>`).join("")}
          <div class="total-ringkasan"><span>Total</span><span>${rupiah(pesanan.total)}</span></div>`;
        bukaModal({ judul: "Detail Pesanan " + detail, isi, labelBatal: "Tutup" });
      }
      if (batal && confirm("Batalkan pesanan " + batal + "? Stok akan dikembalikan.")) {
        try {
          await panggilApi("/orders/" + batal, "DELETE");
          tampilkanToast("Pesanan dibatalkan"); tampilPesanan();
        } catch (galat) {
          tampilkanToast(galat.message, "gagal");
        }
      }
    });
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- buat pesanan ------------------------- */

async function tampilBuatPesanan() {
  kerangka(`<p class="kosong">Memuat form pesanan...</p>`);
  try {
    const sesi = ambilSesi();
    const admin = sesi.user.role === "admin";
    const semuaProduk = await panggilApi("/products");
    const semuaPelanggan = admin ? await panggilApi("/customers") : [];

    const kolomPelanggan = admin
      ? `<label>Pelanggan</label><select id="pilih-pelanggan">
           <option value="">Pilih pelanggan</option>
           ${semuaPelanggan.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}
         </select>`
      : `<label>Pelanggan</label><input value="${esc(sesi.user.name)}" disabled>`;

    kerangka(`
      <div class="judul-halaman"><h1>Halaman Buat Pesanan</h1></div>
      <div class="dua-kolom">
        <div class="kartu">
          ${kolomPelanggan}
          <label>Produk</label>
          <select id="pilih-produk">
            <option value="">Pilih produk</option>
            ${semuaProduk.map((p) => `<option value="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>${esc(p.name)} (stok ${p.stock})</option>`).join("")}
          </select>
          <label>Jumlah</label>
          <div style="display:flex;gap:12px">
            <input id="jumlah" type="number" min="1" value="1" style="width:110px">
            <button class="tombol tombol-biasa" id="tambah-keranjang" style="flex:1">+ Keranjang</button>
          </div>
        </div>
        <div class="ringkasan" id="ringkasan"></div>
      </div>`);

    const gambarRingkasan = () => {
      const total = keranjang.reduce((jumlah, b) => jumlah + b.price * b.qty, 0);
      const isi = keranjang.length ? keranjang.map((b, urutan) => `
        <div class="baris-ringkasan"><span>${b.qty} x ${esc(b.name)}
          <button class="tombol-hapus-kecil" data-buang="${urutan}">hapus</button></span>
          <span>${rupiah(b.price * b.qty)}</span></div>`).join("")
        : `<p style="color:var(--teks-redup);font-size:14px">Keranjang masih kosong</p>`;
      document.getElementById("ringkasan").innerHTML = `
        <h3>Ringkasan Pesanan</h3>${isi}
        <div class="total-ringkasan"><span>Total</span><span>${rupiah(total)}</span></div>
        <button class="tombol tombol-simpan tombol-lebar" id="simpan-pesanan" ${keranjang.length ? "" : "disabled"}>Simpan Pesanan</button>`;
    };
    gambarRingkasan();

    document.getElementById("tambah-keranjang").addEventListener("click", () => {
      const produk = semuaProduk.find((p) => p.id === document.getElementById("pilih-produk").value);
      const qty = parseInt(document.getElementById("jumlah").value, 10);
      if (!produk) return tampilkanToast("Pilih produk terlebih dahulu", "gagal");
      if (!(qty > 0)) return tampilkanToast("Jumlah harus lebih dari 0", "gagal");
      if (tambahKeKeranjang(produk, qty)) gambarRingkasan();
    });

    document.getElementById("ringkasan").addEventListener("click", async (e) => {
      if (e.target.dataset.buang !== undefined) {
        keranjang.splice(Number(e.target.dataset.buang), 1);
        gambarRingkasan();
      }
      if (e.target.id === "simpan-pesanan") {
        const idPelanggan = admin ? document.getElementById("pilih-pelanggan").value : null;
        if (admin && !idPelanggan) return tampilkanToast("Pilih pelanggan terlebih dahulu", "gagal");
        try {
          await panggilApi("/orders", "POST", {
            customer_id: idPelanggan,
            items: keranjang.map((b) => ({ product_id: b.product_id, qty: b.qty })),
          });
          keranjang.length = 0;
          tampilkanToast("Pesanan tersimpan, stok diperbarui");
          location.hash = "#/pesanan";
        } catch (galat) {
          tampilkanToast(galat.message, "gagal");
        }
      }
    });
  } catch (galat) {
    tampilkanGalat(galat);
  }
}

/* ------------------------- laporan ------------------------- */

async function tampilLaporan() {
  kerangka(`<p class="kosong">Memuat laporan...</p>`);
  try {
    const l = await panggilApi("/reports/sales");
    const baris = l.produk_terlaris.map((p, urutan) => `
      <tr><td>${urutan + 1}</td><td>${esc(p.name)}</td><td>${p.terjual}</td></tr>`).join("")
      || `<tr><td colspan="3" class="kosong">Belum ada pesanan selesai</td></tr>`;

    kerangka(`
      <div class="judul-halaman"><h1>Laporan Penjualan</h1></div>
      <div class="grid-3" style="grid-template-columns:repeat(2,1fr)">
        <div class="kartu statistik"><div class="label">Total Pendapatan (pesanan selesai)</div><div class="nilai">${rupiah(l.total_pendapatan)}</div></div>
        <div class="kartu statistik"><div class="label">Jumlah Pesanan Selesai</div><div class="nilai">${l.jumlah_pesanan_selesai}</div></div>
      </div>
      <h2 style="font-size:17px;margin-bottom:10px">Produk Terlaris</h2>
      <div class="tabel-bungkus"><table>
        <thead><tr><th>#</th><th>Produk</th><th>Terjual</th></tr></thead>
        <tbody>${baris}</tbody>
      </table></div>`);
  } catch (galat) {
    tampilkanGalat(galat);
  }
}


/* ------------------------- profil anggota (Tugas 12) ------------------------- */

function tampilProfilAnggota() {
  const anggota = [
    {
      inisial: "SN",
      warna: "#2F5C9E",
      nama: "Salsabilla Nurul Hassanah",
      nim: "103112430256",
      kontribusi: ["Perancangan frontend & wireframe", "Dokumentasi dan presentasi"],
    },
    {
      inisial: "IS",
      warna: "#2E7D32",
      nama: "Muhammad Ihsan Sinaga",
      nim: "103112430219",
      kontribusi: ["Backend Flask & API REST", "Integrasi data hardcoded"],
    },
    {
      inisial: "RP",
      warna: "#E07B00",
      nama: "Rafly Adinata Prayoga",
      nim: "103112430235",
      kontribusi: ["Arsitektur cloud & deployment", "Load balancing & scaling"],
    },
    {
      inisial: "AM",
      warna: "#6A1B9A",
      nama: "M. Afriza Marantika",
      nim: "103112403271",
      kontribusi: ["Subnetting & jaringan", "Pengujian dan dokumentasi"],
    },
  ];

  const kartu = anggota.map((a) => `
    <article class="kartu" style="text-align:center">
      <div style="width:72px;height:72px;border-radius:50%;background:${a.warna};color:#fff;font-weight:700;font-size:22px;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-family:Poppins,sans-serif">${a.inisial}</div>
      <h2 style="font-size:16px;margin-bottom:4px">${esc(a.nama)}</h2>
      <p style="color:var(--teks-redup);font-size:13px;margin-bottom:6px">NIM: ${esc(a.nim)}</p>
      <span class="badge badge-pending" style="margin-bottom:12px">Anggota Kelompok</span>
      <ul style="list-style:none;text-align:left;font-size:13px;color:var(--teks-redup);border-top:1px solid var(--garis);padding-top:10px;margin-top:8px">
        ${a.kontribusi.map((k) => `<li style="padding:3px 0 3px 12px;position:relative"><span style="position:absolute;left:0;color:var(--biru)">•</span>${esc(k)}</li>`).join("")}
      </ul>
    </article>`).join("");

  const sesi = ambilSesi();
  const isi = `
    <div class="judul-halaman">
      <h1>Profil Anggota Kelompok</h1>
      <p style="color:var(--teks-redup);font-size:14px;margin-top:4px">Kelompok <strong>Bobo Ciang</strong> — Kelas IF-12-07 | Komputasi Awan dan Terdistribusi</p>
    </div>
    <div class="grid-3" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-bottom:20px">
      ${kartu}
    </div>
    <div class="kartu" style="border-left:4px solid var(--biru)">
      <h2 style="font-size:16px;color:var(--biru);margin-bottom:8px">Tentang Proyek WarungKu</h2>
      <p style="font-size:14px;color:var(--teks-redup);line-height:1.55">
        WarungKu adalah aplikasi web pemesanan dan pengelolaan stok untuk UMKM kuliner.
        Frontend (HTML/CSS/JS) dan backend (Python Flask) dengan data hardcoded (JSON/dict), tanpa database.
        Rangkaian tugas: perancangan (Tugas 9), arsitektur cloud (Tugas 10), IaaS (Tugas 11), dan deploy frontend ke PaaS Vercel (Tugas 12).
      </p>
    </div>
    ${sesi ? "" : `<p class="tautan-bawah" style="margin-top:18px"><a href="#/login">Kembali ke Login</a></p>`}`;

  if (sesi) {
    kerangka(isi);
  } else {
    app.innerHTML = `
      <header class="navbar">
        <span class="merek">WarungKu</span>
        <nav class="menu"><a href="#/profil" class="aktif">Profil Tim</a><a href="#/login">Login</a></nav>
      </header>
      <main class="kontainer">${isi}</main>`;
  }
}

/* ------------------------- router ------------------------- */

const RUTE = {
  "#/login": { tampil: tampilLogin, publik: true },
  "#/register": { tampil: tampilRegister, publik: true },
  "#/profil": { tampil: tampilProfilAnggota, publik: true },
  "#/dashboard": { tampil: tampilDashboard, peran: "admin" },
  "#/katalog": { tampil: tampilKatalog },
  "#/produk": { tampil: tampilProduk, peran: "admin" },
  "#/pelanggan": { tampil: tampilPelanggan, peran: "admin" },
  "#/pesanan": { tampil: tampilPesanan },
  "#/buat-pesanan": { tampil: tampilBuatPesanan },
  "#/laporan": { tampil: tampilLaporan, peran: "admin" },
};

function arahkan() {
  tutupModal();
  const sesi = ambilSesi();
  const hash = location.hash.split("?")[0] || "";
  const rute = RUTE[hash];
  if (!rute) {
    location.hash = sesi ? halamanAwal(sesi.user) : "#/login";
    return;
  }
  if (!rute.publik && !sesi) { location.hash = "#/login"; return; }
  // Login/Register saja yang dialihkan jika sudah masuk; halaman publik lain (profil) tetap boleh dibuka
  if ((hash === "#/login" || hash === "#/register") && sesi) {
    location.hash = halamanAwal(sesi.user);
    return;
  }
  if (rute.peran && (!sesi || sesi.user.role !== rute.peran)) {
    location.hash = sesi ? halamanAwal(sesi.user) : "#/login";
    return;
  }
  rute.tampil();
}

window.addEventListener("hashchange", arahkan);
arahkan();
