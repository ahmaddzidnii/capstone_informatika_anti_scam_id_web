# Konfigurasi Deployment AntiScamID (Proxmox VE + Docker Compose)

Direktori ini berisi seluruh konfigurasi infrastruktur produksi **AntiScamID** (Bidang Jaringan Komputer & Integrasi Sistem — Kelompok 7 Capstone Informatika UIN Sunan Kalijaga Yogyakarta).

Seluruh file kredensial asli **tidak disimpan di repository**. Gunakan `.env.example` sebagai template dan buat file `.env` privat langsung di server VM.

---

## 1. Diagram Arsitektur Produksi

![Arsitektur Produksi AntiScamID](./docs/arsitektur-antiscamid.png)

Sistem dijalankan secara *stateless* pada QEMU Full VM **Proxmox VE** (`VM 150` — `antiscam-server`, Ubuntu 24.04.5 LTS, 4 vCPU, RAM 3.8 GiB, disk LVM 38 GB) dengan **4 container** yang dipisahkan ke dalam **2 jaringan Docker**:

| Container | Image | Network Docker | Port / Ekspos | Peran |
| --- | --- | --- | --- | --- |
| `antiscam-cloudflared` | `cloudflare/cloudflared:latest` | `frontend-net` | Outbound QUIC saja | Tunnel Zero Trust menuju `antiscamid.ahmadzidni.com` |
| `antiscam-nginx` | `nginx:1.27-alpine` | `frontend-net` (alias `web`) | `127.0.0.1:3000:3000` | Reverse proxy, security headers, dan rate limiting (`HTTP 429`) |
| `antiscam-web` (service `app`) | `ahmadzidni/antiscamid-nextjs:latest` | `frontend-net`, `backend-net` | Privat (`3000/tcp`) | Web Next.js, Admin Panel, tRPC, `/api/health`, dan Webhook Bot Telegram |
| `antiscam-ai` (service `ai`) | `ahmadzidni/antiscam-ai:latest` | `backend-net` (`internal: true`) | Privat (`8000/tcp`) | FastAPI + model `tfidf-lr-v1.0` (terisolasi dari internet, auth `X-API-Key`) |

Data persisten dikelola di luar VM melalui layanan cloud terenkripsi SSL (**Neon PostgreSQL** dan **Backblaze B2 S3**).

---

## 2. Struktur Direktori

```text
deploy/
├── docker-compose.yml            # Orkestrasi 4 container & 2 jaringan Docker
├── .env.example                  # Template variabel environment produksi (tanpa rahasia)
├── nginx/
│   └── default.conf              # Konfigurasi reverse proxy, security headers & rate limiting
├── scripts/
│   ├── health-test.sh            # Skrip monitoring otomatis terjadwal (hardened)
│   └── ufw-setup.sh              # Skrip aktivasi firewall UFW & penguncian izin direktori
├── docs/
│   └── arsitektur-antiscamid.png # Diagram arsitektur produksi 2-network
└── README.md                     # Dokumentasi deployment & hasil pengujian
```

---

## 3. Cara Menjalankan di VM Proxmox (Ubuntu 24.04)

### 3.1 Persiapan VM & Docker
1. Buat QEMU Full VM di Proxmox VE (disarankan bukan LXC), aktifkan **Qemu Agent**, dan set **Options → Start at boot = Yes**.
2. Perluas partisi LVM root (jika installer Ubuntu belum memakai seluruh disk) dan pasang Docker Engine + Docker Compose:
   ```bash
   sudo apt update && sudo apt install -y qemu-guest-agent ufw curl
   sudo systemctl enable --now qemu-guest-agent
   sudo lvextend -l +100%FREE /dev/ubuntu-vg/ubuntu-lv
   sudo resize2fs /dev/ubuntu-vg/ubuntu-lv
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker "$USER"
   ```

### 3.2 Salin Konfigurasi & Isi `.env`
```bash
mkdir -p /home/antiscam/antiscamid
# Salin isi folder deploy/ ke /home/antiscam/antiscamid/
cd /home/antiscam/antiscamid
cp .env.example .env
nano .env
```
Jalankan skrip pengamanan firewall dan izin file:
```bash
chmod +x scripts/ufw-setup.sh scripts/health-test.sh
./scripts/ufw-setup.sh
```

### 3.3 Tarik Image & Jalankan Stack
```bash
docker compose config --quiet
docker compose pull
docker compose up -d --remove-orphans
docker compose ps
docker exec antiscam-nginx nginx -t
```

### 3.4 Cloudflare Tunnel & Webhook Telegram
1. Pada **Cloudflare Zero Trust**, arahkan Public Hostname subdomain (misal `antiscamid.ahmadzidni.com`) ke target `HTTP` **`web:3000`** (mengarah ke alias DNS `antiscam-nginx`).
2. Daftarkan callback URI `https://<subdomain>/api/auth/callback/google` pada **Google Cloud Console**.
3. Daftarkan webhook Telegram ke `https://<subdomain>/api/telegram/webhook` disertai `TELEGRAM_WEBHOOK_SECRET`.

### 3.5 Pasang Monitoring Otomatis (`cron`)
```bash
(crontab -l 2>/dev/null | grep -v 'health-test\.sh' || true; echo "0 * * * * /home/antiscam/antiscamid/scripts/health-test.sh >> /home/antiscam/antiscamid/logs/health.log 2>&1") | crontab -
```
Skrip `health-test.sh` memakai `flock` (anti-overlap), `umask 077`, timeout 10 detik, auto-trim log (maks. 2.000 baris), serta membaca `TELEGRAM_BOT_TOKEN` langsung di dalam Python tanpa `source .env` maupun argumen CLI.

---

## 4. Lapisan Keamanan yang Diterapkan

- **Segmentasi 2 Network Docker:** `backend-net` berstatus `internal: true`, sehingga `antiscam-ai` tidak dapat mengakses internet maupun diakses dari `antiscam-cloudflared`.
- **Pembatasan Port Host:** Port AI (`8000`) tidak di-publish ke host; port Nginx (`3000`) hanya terikat ke `127.0.0.1:3000`.
- **Firewall UFW:** Kebijakan default `deny incoming`, hanya membuka `22/tcp`, `80/tcp`, dan `443/tcp`.
- **Autentikasi Antar Layanan:** Endpoint `/predict` pada layanan AI dilindungi header `X-API-Key`.
- **Hardening Nginx:** `server_tokens off`, header `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, serta rate limiting per IP asli pengunjung (`CF-Connecting-IP`).
- **Pengelolaan Rahasia:** Seluruh kredensial hanya berada di `/home/antiscam/antiscamid/.env` (`chmod 600`).

---

## 5. Ringkasan Hasil Pengujian Produksi (16 Desember 2026)

| Aspek Pengujian | Hasil Terverifikasi |
| --- | --- |
| Isolasi Internet `backend-net` | `Internal=true`; akses keluar dari `antiscam-ai` gagal (`[Errno 101] Network is unreachable`) |
| Blokir Port AI (`8000`) di Host | Tidak listen di `ss -tulpn`; akses dari host ditolak (`connection refused`, `exit=7`) |
| Autentikasi API AI (`X-API-Key`) | Request tanpa key dan key salah ditolak `HTTP 401 Unauthorized` |
| Security Headers Nginx | `HTTP/2 200`; `nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` aktif; versi Nginx disembunyikan |
| Rate Limiting Nginx (`/api/health`) | Uji 20 request burst paralel: **6 lolos `HTTP 200`**, **14 ditolak `HTTP 429`**; pulih `HTTP 200` setelah 3 detik |
| Failover Saat AI Dihentikan | `GET /api/health` tetap responsif dengan `HTTP 503` (`status: "degraded"`) |
| Auto-Recovery Pasca Crash (`kill -9`) | Docker `restart: unless-stopped` menyalakan ulang container; pulih ke `HTTP 200` dalam **6,30 detik** |
| Success Rate & Latensi Web (30x) | **30/30 (`100,0%`)** — Min `31,9 ms` · Avg `34,0 ms` · P95 `35,8 ms` · Max `61,7 ms` |
| Success Rate & Latensi AI (30x) | **30/30 (`100,0%`)** — Min `7,0 ms` · Avg `11,4 ms` · P95 `12,3 ms` · Max `77,1 ms` |
| Webhook & Link Telegram Bot | `https://t.me/antiscamid_dev_bot` (0 `dummy_bot`); webhook `Pending: 0`, `Error: None` |
| Konsumsi Resource VM (4 Container) | RAM `999 MiB / 3,8 GiB` (`ai` `266,2 MiB`, `web` `156,1 MiB`, `cloudflared` `16,9 MiB`, `nginx` `4,71 MiB`), Disk `8,8 GB / 38 GB` |
