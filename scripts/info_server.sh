#!/bin/bash
# info_server.sh
# Menampilkan ringkasan kapasitas server (CPU, RAM, disk) dan menyimpannya ke file log.
# Cara pakai:  chmod +x info_server.sh && ./info_server.sh

BERKAS_LOG="$HOME/laporan_server.log"
BATAS_DISK=80   # peringatan jika pemakaian disk melebihi 80%
garis="------------------------------------------------------------"

tampilkan_laporan() {
  echo "$garis"
  echo " RINGKASAN SERVER - $(date '+%d-%m-%Y %H:%M:%S')"
  echo "$garis"
  echo "Hostname       : $(hostname)"
  echo "Sistem operasi : $(. /etc/os-release && echo "$PRETTY_NAME")"
  echo "Kernel         : $(uname -r)"
  echo "Uptime         : $(uptime -p)"
  echo "Jumlah vCPU    : $(nproc)"
  echo "Alamat IP      : $(hostname -I | awk '{print $1}')"

  echo
  echo "[Memori]"
  free -h | awk 'NR==1 || NR==2'

  echo
  echo "[Disk]"
  df -h / | awk 'NR==1 || NR==2'

  pakai=$(df / | awk 'NR==2 {gsub("%", "", $5); print $5}')
  echo
  if [ "$pakai" -ge "$BATAS_DISK" ]; then
    echo "PERINGATAN: pemakaian disk ${pakai}% (batas ${BATAS_DISK}%)"
  else
    echo "Pemakaian disk ${pakai}% masih di bawah batas ${BATAS_DISK}%"
  fi

  echo
  echo "[5 proses dengan memori terbesar]"
  ps -eo pid,comm,%mem --sort=-%mem | head -n 6
  echo "$garis"
}

tampilkan_laporan | tee -a "$BERKAS_LOG"
echo "Laporan juga disimpan di $BERKAS_LOG"
