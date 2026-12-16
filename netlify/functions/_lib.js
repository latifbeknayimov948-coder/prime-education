import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
export const sql = neon(process.env.NETLIFY_DATABASE_URL);
const b64 = (b) => Buffer.from(b).toString("base64url");
export const sign = (uid) => { const p = b64(JSON.stringify({ uid, exp: Date.now() + 30 * 864e5 })); return p + "." + crypto.createHmac("sha256", process.env.SESSION_SECRET).update(p).digest("base64url"); };
export function readSession(req) {
  const c = (req.headers.get("cookie") || "").match(/pe_session=([^;]+)/); if (!c) return null;
  const [p, s] = c[1].split("."); if (!p || !s) return null;
  const good = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(p).digest("base64url");
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp > Date.now() ? d.uid : null;
}
const DIR = new URL("./data/", import.meta.url);
export const DAYS = Object.fromEntries(readdirSync(DIR).filter((f) => /^day\d+\.json$/.test(f)).map((f) => [+f.match(/\d+/)[0], JSON.parse(readFileSync(new URL(f, DIR), "utf8"))]));
const norm = (v) => { let s = String(v ?? "").trim().toLowerCase().replace(/[£$]/g, "").replace(/[–—-]/g, " ").replace(/,/g, "").replace(/\s+/g, " ").replace(/^the\s+/, ""); return /^-?\d+(?:[.:]\d+)?$/.test(s) ? s.replace(":", ".") : s; };
const variants = (c) => (Array.isArray(c) ? c : [c]).map(norm);
export function score(section, day, answers) {
  const { key, multi } = DAYS[day][section]; let n = 0; const A = answers || {};
  for (const q of Object.keys(key)) {
    const c = key[q];
    if (c && c.pair) { const u = Array.isArray(A[q]) ? A[q] : []; if (c.pair.every((o, i) => variants(o).includes(norm(u[i])))) n++; continue; }
    const g = multi.find((x) => x.includes(+q));
    if (g) {
      const u = norm(A[q]); if (!u) continue;
      if (g.map((x) => norm(A[x])).filter(Boolean).filter((v) => v === u).length > 1) continue;
      if (g.flatMap((x) => variants(key[x])).includes(u)) n++;
    } else if (variants(c).includes(norm(A[q]))) n++;
  }
  return n;
}
export async function tg(chatId, text) {
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  for (let i = 0; i < text.length; i += 3900)
    await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: text.slice(i, i + 3900) }) }).catch(() => {});
}
export const toAdmin = (t) => tg(process.env.ADMIN_CHAT_ID, t);
export const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...h } });
