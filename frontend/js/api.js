// Alamat backend Flask. Ganti kalau backend dijalankan di VM lain,
// misalnya "http://20.10.5.8:5000/api".
const ALAMAT_API = "http://localhost:5000/api";

const KUNCI_SESI = "warungku_sesi";

function ambilSesi() {
  try {
    return JSON.parse(localStorage.getItem(KUNCI_SESI));
  } catch (galat) {
    return null;
  }
}

function simpanSesi(sesi) {
  localStorage.setItem(KUNCI_SESI, JSON.stringify(sesi));
}

function hapusSesi() {
  localStorage.removeItem(KUNCI_SESI);
}

// Semua komunikasi ke backend lewat fungsi ini (HTTP + JSON).
async function panggilApi(jalur, metode = "GET", isi = null) {
  const header = { "Content-Type": "application/json" };
  const sesi = ambilSesi();
  if (sesi) header["Authorization"] = "Bearer " + sesi.token;

  const opsi = { method: metode, headers: header };
  if (isi !== null) opsi.body = JSON.stringify(isi);

  let respons;
  try {
    respons = await fetch(ALAMAT_API + jalur, opsi);
  } catch (galat) {
    throw new Error("Tidak bisa terhubung ke server. Pastikan backend sudah berjalan.");
  }

  const data = await respons.json().catch(() => ({}));
  if (respons.status === 401 && sesi) {
    hapusSesi();
    location.hash = "#/login";
  }
  if (!respons.ok) throw new Error(data.error || "Terjadi kesalahan");
  return data;
}
