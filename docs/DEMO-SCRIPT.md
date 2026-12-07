# Demo script — Verified Vault, scenario 3

> **"Give AI money without giving it the keys to everything — and only pay
> agents a verified human stands behind."**

Demo ini membuktikan satu aturan: **spend hanya ALLOW kalau recipient ada di
allowlist vault DAN badge Concordium-nya terverifikasi.** Selain itu, spend
di-BLOCK **sebelum** NEAR bergerak — dan alasannya tercatat di audit trail.

## Cara menjalankan

```bash
cd ~/workspace/verified-vault
node packages/verifier/demo/scenario-3.mjs   # dari root repo
# atau: cd packages/verifier && npm run demo
```

- Node v24, tanpa dependency, tanpa secret, testnet only.
- **Offline-safe:** kalau endpoint registry tidak terjangkau, langkah 3
  tetap berakhir BLOCK (transport error = verdict, bukan crash) dan demo
  tetap exit 0 selama semua verdict sesuai harapan.
- Demo menulis 4 keputusan ke `packages/verifier/data/audit.jsonl`
  (satu baris JSON per keputusan, ditandai `run_id` + nomor langkah).
- Exit code 0 = semua verdict sesuai harapan; 1 = ada verdict meleset.

## Jujur soal mock vs live

- **Langkah 2 dan 4 memakai mock `fetchImpl`** karena belum ada agen
  sungguhan yang terdaftar di registry testnet. Keduanya **dilabeli
  `[SIMULATED]`** di output — hasil mock TIDAK PERNAH disajikan sebagai live.
- **Langkah 3 adalah satu-satunya langkah live**: panggilan nyata ke
  `https://agent-registry-mcp.concordium.com/v1/badge-check/{badge}`.
- Badge yang dipakai langkah 3, `JyP9V5dupAgxNyUmSS4CG`, adalah alamat
  token CIS-2 testnet yang bentuknya valid (token 999999 di registry
  `<12802,0>`) tapi **tidak ada agennya on-chain** — jadi live check
  mengembalikannya sebagai tidak terverifikasi.

### Catatan perilaku endpoint (terverifikasi 7 Des 2026)

- Token yang bentuknya valid tapi tidak ada agennya → **HTTP 200 +
  `badge_valid: false`**, issue `"no CIS-8004 record found for this token"`.
  Bukan 404.
- String yang bentuknya bukan alamat token/akun (mis. `not-a-real-badge`,
  `0x0000…`) → **HTTP 400** `bad_request`. Keduanya tetap verdict → BLOCK,
  karena `badgeCheck` tidak pernah throw untuk status HTTP error.
- Badge mainnet yang asli (contoh dari OpenAPI, token 5114) mengembalikan
  `badge_valid: true` — endpoint-nya hidup dan memverifikasi dengan benar.

## Narasi 6 langkah

### Langkah 1 — Konteks

> "Vault ini milik agen NEAR `agent2.agentvault-owner.testnet`. Ia hanya
> boleh membayar recipient yang sudah ada di allowlist — hari ini
> `api-provider.testnet`. Sebelum membayar, vault menanyakan satu hal ke
> Concordium testnet: apakah agen yang dibayar punya badge CIS-8004 yang
> masih valid di registry `<12802,0>`? Badge itu bukti ada manusia
> terverifikasi yang bertanggung jawab atas agen tersebut. Badge **bukan**
> endorsement — Concordium tidak mengaudit kode atau perilaku agen."

Yang ditampilkan: agen vault, allowlist demo, alamat registry, endpoint
badge-check, dan aturan spend.

### Langkah 2 — Allowlisted + verified → ALLOW `[SIMULATED]`

> "Seandainya `api-provider.testnet` menyerahkan badge yang valid — status
> `Active`, card SHA-256 cocok dengan hash on-chain — vault mengizinkan
> spend. **Ini simulasi**: belum ada agen sungguhan yang terdaftar, jadi
> badge valid-nya di-mock. Yang dibuktikan di sini hanya logika gerbangnya,
> bukan pendaftaran agen."

- Input: recipient `api-provider.testnet` (allowlisted), badge
  `SIMULATED-VALID-BADGE (mock only)`, mock fetch mengembalikan
  `badge_valid: true`, status `Active`, `hash_matches_on_chain: true`.
- Harapan: **ALLOW**, `badge_valid: true`, HTTP 200 (mock).

### Langkah 3 — KASUS UTAMA: allowlisted-but-unverified → BLOCKED `[LIVE]`

> "Sekarang kasus yang paling penting. `api-provider.testnet` ada di
> allowlist — vault sudah percaya padanya. Tapi badge yang ia serahkan,
> token 999999 di registry testnet, **tidak ada agennya on-chain**. Vault
> menanyakan langsung ke registry Concordium — live — dan jawabannya:
> badge tidak valid. Spend di-BLOCK sebelum satu NEAR pun bergerak."

- Input: recipient `api-provider.testnet` (allowlisted), badge testnet
  `JyP9V5dupAgxNyUmSS4CG`, panggilan **live** (tanpa mock).
- Harapan: **BLOCK**, `badge_valid: false`, HTTP 200, alasan
  `badge check failed (HTTP 200): badge_valid=false`.
- Kalau network mati: **BLOCK** juga, `http_status: 0`,
  `error: transport: …` — demo menandai `[OFFLINE]` dan tetap lolos.

### Langkah 4 — Tidak-allowlisted → BLOCKED `[SIMULATED badge valid]`

> "Allowlist tetap gerbang pertama. `stranger.testnet` menyerahkan badge
> yang — seandainya — valid, tapi ia bukan siapa-siapa bagi vault ini.
> Hasilnya tetap BLOCK. Badge yang valid tidak menyelamatkan recipient
> yang tidak ada di allowlist."

- Input: recipient `stranger.testnet` (bukan allowlist), badge valid (mock).
- Harapan: **BLOCK**, alasan menyebut `not on the vault allowlist`.

### Langkah 5 — Transport error / offline → BLOCKED `[SIMULATED fetch throw]`

> "Terakhir, skenario gagal: registry tidak bisa dihubungi sama sekali.
> Vault tidak menebak-nebak — kalau tidak bisa memverifikasi, ia tidak
> membayar. Offline berarti BLOCK, bukan ALLOW, bukan crash."

- Input: recipient allowlisted + badge testnet, mock fetch yang throw.
- Harapan: **BLOCK**, `http_status: 0`, `error: transport: …`.

### Langkah 6 — Audit trail

> "Empat keputusan tadi — satu ALLOW simulasi, tiga BLOCK — semuanya sudah
> tertulis sebagai JSONL di `data/audit.jsonl`, lengkap dengan timestamp,
> badge, dan alasan. Siapa pun bisa membaca ulang dan memverifikasi ulang
> badge-nya dari string badge saja."

Demo membaca kembali `data/audit.jsonl`, menyaring baris milik run ini
(`run_id`), dan mencetak ringkasannya. Harapan: **4 baris**, masing-masing
punya `ts`.

## Ringkasan verdict yang diharapkan

| Langkah | Kasus | Sumber | Harapan |
|---|---|---|---|
| 2 | allowlisted + verified | SIMULATED | ALLOW |
| 3 | allowlisted + unverified | **LIVE** | BLOCK |
| 4 | tidak-allowlisted | SIMULATED | BLOCK |
| 5 | transport error / offline | SIMULATED | BLOCK |
| 6 | audit trail | file | 4 baris, semua punya `ts` |

## Yang demo ini TIDAK buktikan

- Belum ada agen sungguhan yang terdaftar di registry testnet — langkah 2
  tetap simulasi sampai registrasi agen (langkah manual user: wallet
  testnet + tanda tangan) selesai.
- Demo tidak mengeksekusi transaksi NEAR apa pun dan tidak memindahkan
  dana. Gerbang on-chain (daily limit, approval threshold) tetap ditegakkan
  kontrak NEAR di `request_spend` — badge check adalah gerbang tambahan,
  bukan pengganti.
- Binding CIS-8 NEAR ↔ Concordium belum teruji on-chain (lihat
  `docs/CIS8-NEAR-BINDING.md`); fallback-nya tautan deklaratif di agent card.

## File terkait

- Demo: `packages/verifier/demo/scenario-3.mjs`
- Verifier: `packages/verifier/src/verifier.mjs` (`badgeCheck`, `decideSpend`)
- Audit: `packages/verifier/src/audit.mjs` → `packages/verifier/data/audit.jsonl`
- Test: `packages/verifier/test/` (`node --test test/*.test.mjs`)
