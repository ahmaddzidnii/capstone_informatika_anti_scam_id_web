#!/usr/bin/env bash
set -euo pipefail

BASE_DIR="${ANTISCAM_DIR:-/home/antiscam/antiscamid}"

echo "[1] Mengonfigurasi firewall UFW (hanya izinkan 22, 80, 443)..."
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose

echo "[2] Mengunci izin file rahasia, skrip, dan log..."
mkdir -p "${BASE_DIR}/scripts" "${BASE_DIR}/logs"
chmod 700 "${BASE_DIR}/scripts" "${BASE_DIR}/logs"

if [ -f "${BASE_DIR}/.env" ]; then
  chmod 600 "${BASE_DIR}/.env"
fi

if [ -f "${BASE_DIR}/scripts/health-test.sh" ]; then
  chmod 700 "${BASE_DIR}/scripts/health-test.sh"
fi

touch "${BASE_DIR}/logs/health.log"
chmod 600 "${BASE_DIR}/logs/health.log"

echo "Hardening UFW & izin direktori selesai."
