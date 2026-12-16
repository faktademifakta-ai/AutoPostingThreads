import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CSV_PATH = path.join(__dirname, "produk.csv");
const ENV_PATH = path.join(__dirname, ".env");
const API_BASE = "https://graph.threads.net/v1.0";

// Auto-load .env if present (zero external dependencies)
if (fs.existsSync(ENV_PATH)) {
  for (const raw of fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

const isDryRun = process.argv.includes("--dry-run");
const REPLY_DELAY_MS = Number(process.env.REPLY_DELAY_MS || 20000); // default 20 detik jeda aman

// --- CSV Parser & Serializer (mendukung tanda kutip dan koma di dalam teks) ---
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        if (ch === "\r") i++;
        row.push(field);
        if (row.some((cell) => cell.trim() !== "")) rows.push(row);
        row = [];
        field = "";
      } else if (ch !== "\r") {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? "").trim();
    });
    return obj;
  });
}

function escapeCSVField(value) {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCSV(headers, records) {
  const lines = [headers.join(",")];
  for (const rec of records) {
    lines.push(headers.map((h) => escapeCSVField(rec[h] ?? "")).join(","));
  }
  fs.writeFileSync(CSV_PATH, lines.join("\n") + "\n", "utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Meta Threads API Helpers ---
async function threadsRequest(endpoint, params, token) {
  const url = new URL(`${API_BASE}${endpoint}`);
  const body = new URLSearchParams({ ...params, access_token: token });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(
      `Threads API Error (${res.status}): ${JSON.stringify(data.error || data)}`
    );
  }
  return data;
}

async function publishThread({ userId, token, text, imageUrl, replyToId }) {
  const createParams = {
    media_type: imageUrl ? "IMAGE" : "TEXT",
    text,
  };
  if (imageUrl) createParams.image_url = imageUrl;
  if (replyToId) createParams.reply_to_id = replyToId;

  // Langkah 1: Buat Media Container
  const container = await threadsRequest(`/${userId}/threads`, createParams, token);
  const creationId = container.id;

  // Tunggu sebentar agar container media (terutama gambar) siap dipublish
  await sleep(imageUrl ? 5000 : 2000);

  // Langkah 2: Publish Container
  const published = await threadsRequest(
    `/${userId}/threads_publish`,
    { creation_id: creationId },
    token
  );
  return published.id;
}

// --- Main ---
async function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error("File produk.csv tidak ditemukan di:", CSV_PATH);
    process.exit(1);
  }

  const raw = fs.readFileSync(CSV_PATH, "utf8");
  const headers = [
    "id",
    "status",
    "caption_utama",
    "image_url",
    "reply_link_shopee",
    "posted_at",
    "thread_id",
  ];
  const records = parseCSV(raw);
  const target = records.find((r) => r.status.toUpperCase() === "READY");

  if (!target) {
    console.log("Tidak ada baris berstatus READY di produk.csv. Selesai.");
    return;
  }

  console.log(`\n[Target Post ID #${target.id}]`);
  console.log("Caption Utama :", target.caption_utama);
  console.log("Image URL     :", target.image_url || "(tanpa gambar - TEXT only)");
  console.log("Auto-Reply    :", target.reply_link_shopee || "(tanpa reply)");

  if (isDryRun) {
    console.log("\n[DRY-RUN] Validasi berhasil! Payload siap dikirim ke Threads API:");
    console.log(
      JSON.stringify(
        {
          step1_main_post: {
            media_type: target.image_url ? "IMAGE" : "TEXT",
            text: target.caption_utama,
            ...(target.image_url ? { image_url: target.image_url } : {}),
          },
          step2_delay_ms: REPLY_DELAY_MS,
          step3_auto_reply: target.reply_link_shopee
            ? {
                media_type: "TEXT",
                text: target.reply_link_shopee,
                reply_to_id: "<MAIN_THREAD_ID>",
              }
            : null,
        },
        null,
        2
      )
    );
    console.log("\nTidak ada data yang diposting atau diubah karena mode --dry-run.");
    return;
  }

  const userId = process.env.THREADS_USER_ID;
  const token = process.env.THREADS_ACCESS_TOKEN;

  if (!userId || !token) {
    console.error(
      "ERROR: Set environment variable THREADS_USER_ID dan THREADS_ACCESS_TOKEN terlebih dahulu (lihat README.md)."
    );
    process.exit(1);
  }

  console.log("\nMengirim post utama ke Threads...");
  const mainThreadId = await publishThread({
    userId,
    token,
    text: target.caption_utama,
    imageUrl: target.image_url || undefined,
  });
  console.log("Berhasil publish post utama! Thread ID:", mainThreadId);

  if (target.reply_link_shopee) {
    console.log(
      `Menunggu ${Math.round(REPLY_DELAY_MS / 1000)} detik sebelum mengirim auto-reply link...`
    );
    await sleep(REPLY_DELAY_MS);
    const replyId = await publishThread({
      userId,
      token,
      text: target.reply_link_shopee,
      replyToId: mainThreadId,
    });
    console.log("Berhasil publish auto-reply link! Reply ID:", replyId);
  }

  // Fetch official public Threads permalink for competition reporting
  let permalink = "";
  try {
    const pRes = await fetch(
      `${API_BASE}/${encodeURIComponent(mainThreadId)}?fields=id,permalink&access_token=${encodeURIComponent(token)}`
    );
    const pData = await pRes.json();
    if (pRes.ok && pData.permalink) {
      permalink = pData.permalink;
      console.log("Link Threads (untuk report):", permalink);
    }
  } catch (e) {
    console.warn("Gagal mengambil permalink Threads:", e.message);
  }

  if (!headers.includes("thread_url")) {
    headers.push("thread_url");
  }
  target.status = "POSTED";
  target.posted_at = new Date().toISOString();
  target.thread_id = mainThreadId;
  target.thread_url = permalink;
  writeCSV(headers, records);

  if (permalink) {
    const reportPath = path.join(__dirname, "report-links.txt");
    const wibDate = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date());
    fs.appendFileSync(reportPath, `[TH-${String(target.id).padStart(3, "0")} | ${wibDate} WIB] ${permalink}\n`, "utf8");
    console.log("Link ditambahkan ke report-links.txt");
  }
  console.log("produk.csv diperbarui: status diubah menjadi POSTED.");
}

main().catch((err) => {
  console.error("Gagal menjalankan script:", err.message);
  process.exit(1);
});
