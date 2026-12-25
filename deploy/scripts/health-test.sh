#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

BASE_DIR="${ANTISCAM_DIR:-/home/antiscam/antiscamid}"
PUBLIC_URL="${PUBLIC_URL:-https://antiscamid.ahmadzidni.com}"
LOG_DIR="${BASE_DIR}/logs"
LOG_FILE="${LOG_DIR}/health.log"
LOCK_FILE="${LOG_DIR}/.health.lock"

mkdir -p "${LOG_DIR}"
chmod 700 "${LOG_DIR}"

exec 9>"${LOCK_FILE}"
flock -n 9 || { echo "health-test.sh already running, skipping."; exit 0; }

# Batasi ukuran log agar disk tidak penuh (simpan 1.000 baris terakhir bila > 2.000 baris)
if [ -f "${LOG_FILE}" ] && [ "$(wc -l < "${LOG_FILE}")" -gt 2000 ]; then
  TMP_LOG="$(mktemp "${LOG_DIR}/.health.log.XXXXXX")"
  chmod 600 "${TMP_LOG}"
  tail -n 1000 "${LOG_FILE}" > "${TMP_LOG}"
  mv "${TMP_LOG}" "${LOG_FILE}"
fi

echo "=========================================="
echo "Health Check: $(date '+%Y-%m-%d %H:%M:%S %Z')"
echo "=========================================="

echo "[1] Status Container:"
docker compose -f "${BASE_DIR}/docker-compose.yml" ps --format "table {{.Name}}\t{{.Status}}"

echo "[2] Akses Publik HTTPS & /api/health:"
curl -sS --max-time 10 -o /dev/null -w "GET ${PUBLIC_URL}/ -> HTTP %{http_code} (%{time_total}s)\n" "${PUBLIC_URL}/"
curl -sS --max-time 10 -w "GET ${PUBLIC_URL}/api/health -> HTTP %{http_code} (%{time_total}s) " "${PUBLIC_URL}/api/health"
echo ""

echo "[3] Akses Web Lokal VM (via Nginx):"
curl -sS --max-time 10 -o /dev/null -w "GET http://127.0.0.1:3000/ -> HTTP %{http_code} (%{time_total}s)\n" "http://127.0.0.1:3000/"

echo "[4] Komunikasi Internal web -> ai (Latensi & Prediksi):"
docker exec antiscam-web node -e '
(async () => {
  const t0 = performance.now();
  const h = await fetch("http://ai:8000/health", { signal: AbortSignal.timeout(10000) });
  const t1 = performance.now();
  const p = await fetch("http://ai:8000/predict", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", "X-API-Key": process.env.AI_API_KEY || "" },
    body: JSON.stringify({ text: "Selamat anda menang undian 50 juta klik bit.ly/hadiah" })
  });
  const pj = await p.json();
  const t2 = performance.now();
  console.log("AI /health :", h.status, (t1 - t0).toFixed(1) + "ms");
  console.log("AI /predict:", p.status, (t2 - t1).toFixed(1) + "ms", "label=" + pj.label, "prob=" + pj.prob_penipuan);
  if (h.status !== 200 || p.status !== 200) process.exit(1);
})().catch((err) => { console.error("AI check error:", err.message); process.exit(1); });
'

echo "[5] Status Webhook Telegram:"
ENV_PATH="${BASE_DIR}/.env" python3 - << 'PYEOF'
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

env_path = Path(os.environ["ENV_PATH"])
token = None
for line in env_path.read_text(encoding="utf-8").splitlines():
    s = line.strip()
    if not s or s.startswith("#") or "=" not in s:
        continue
    k, v = s.split("=", 1)
    if k.strip() == "TELEGRAM_BOT_TOKEN":
        token = v.strip().strip('"').strip("'")
        break

if not token:
    print("ERROR: TELEGRAM_BOT_TOKEN not found in .env")
    sys.exit(1)

req = urllib.request.Request(f"https://api.telegram.org/bot{token}/getWebhookInfo", method="GET")
try:
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
except urllib.error.HTTPError as e:
    print(f"Telegram HTTP error: {e.code} {e.reason}")
    sys.exit(1)
except Exception as e:
    print(f"Telegram check failed: {type(e).__name__}")
    sys.exit(1)

if not data.get("ok"):
    print("Telegram API returned ok=false")
    sys.exit(1)

r = data.get("result", {})
err_msg = r.get("last_error_message") or "None"
print(f"URL: {r.get('url')} | Pending: {r.get('pending_update_count')} | Error: {err_msg}")
if r.get("last_error_message"):
    sys.exit(1)
PYEOF

echo "[6] Resource VM:"
free -h | awk 'NR==1 || NR==2'
df -h / | awk 'NR==1 || NR==2'
