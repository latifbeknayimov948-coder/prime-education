import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { sql, tg, toAdmin } from "./_lib.js";
export const config = { path: "/api/telegram" };
const ok = () => new Response("ok");
const rnd = (a, b) => crypto.randomInt(a, b);
const LET = "abcdefghjkmnpqrstuvwxyz";

async function makeNick(full) {
  const base = full.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("").replace(/[^A-Za-z0-9]/g, "") || "User";
  let nick = base;
  while ((await sql`SELECT 1 FROM users WHERE lower(nickname)=lower(${nick})`).length) nick = base + rnd(10, 100);
  return nick;
}
function makePass(full) {
  let p = full.split(/\s+/)[0].replace(/[^A-Za-z]/g, "").slice(0, 5); p = p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : "";
  while (p.length < 3) p += LET[rnd(0, LET.length)];
  return p + String(rnd(100, 1000)).slice(0, 10 - p.length > 3 ? 3 : 10 - p.length); // 5–10 belgi, harf+raqam
}

export default async (req) => {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== process.env.TELEGRAM_WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
  const up = await req.json(); const m = up.message; if (!m) return ok();
  const id = m.from.id, chat = m.chat.id, text = (m.text || "").trim();
  const [existing] = await sql`SELECT * FROM users WHERE telegram_id=${id}`;

  if (text === "/parol" && existing) {
    const pass = makePass(existing.full_name);
    await sql`UPDATE users SET password_hash=${await bcrypt.hash(pass, 10)} WHERE id=${existing.id}`;
    await tg(chat, `Yangi parol:\nNickname: ${existing.nickname}\nParol: ${pass}`); return ok();
  }
  if (existing) { await tg(chat, `Qaytganingiz bilan, ${existing.full_name}!\nNickname: ${existing.nickname}\nParolni unutgan bo'lsangiz /parol yuboring.`); return ok(); }

  if (text.startsWith("/start")) {
    await sql`INSERT INTO tg_sessions(telegram_id,step,data) VALUES(${id},'name','{}') ON CONFLICT (telegram_id) DO UPDATE SET step='name',data='{}'`;
    await tg(chat, "Assalomu alaykum! Ism va familiyangizni yozing.\nMasalan: Davron Ochilov"); return ok();
  }
  const [s] = await sql`SELECT * FROM tg_sessions WHERE telegram_id=${id}`;
  if (!s) { await tg(chat, "Boshlash uchun /start bosing."); return ok(); }
  const data = s.data || {};

  if (s.step === "name") {
    if (!/^[\p{L}'’`-]{2,}\s+[\p{L}'’`\- ]{2,}$/u.test(text)) { await tg(chat, "Iltimos, ism va familiyani to'liq yozing. Masalan: Davron Ochilov"); return ok(); }
    await sql`UPDATE tg_sessions SET step='dob',data=${JSON.stringify({ full: text })} WHERE telegram_id=${id}`;
    await tg(chat, "Tug'ilgan sanangizni yozing.\nMasalan: 08/07/2010"); return ok();
  }
  if (s.step === "dob") {
    const mm = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); const y = mm && +mm[3];
    if (!mm || +mm[1] > 31 || +mm[2] > 12 || y < 1940 || y > new Date().getFullYear()) { await tg(chat, "Format noto'g'ri. Masalan: 08/07/2010"); return ok(); }
    await sql`UPDATE tg_sessions SET step='phone',data=${JSON.stringify({ ...data, dob: text })} WHERE telegram_id=${id}`;
    await tg(chat, "Telefon raqamingizni yozing.\nMasalan: +998901234567"); return ok();
  }
  if (s.step === "phone") {
    const phone = (m.contact?.phone_number || text).replace(/[^\d+]/g, "");
    if (phone.replace(/\D/g, "").length < 9) { await tg(chat, "Telefon raqami noto'g'ri. Masalan: +998901234567"); return ok(); }
    const nick = await makeNick(data.full), pass = makePass(data.full);
    await sql`INSERT INTO users(nickname,full_name,birth_date,phone,password_hash,telegram_id) VALUES(${nick},${data.full},${data.dob},${phone},${await bcrypt.hash(pass, 10)},${id})`;
    await sql`DELETE FROM tg_sessions WHERE telegram_id=${id}`;
    await tg(chat, `Ro'yxatdan o'tish muvaffaqiyatli yakunlandi! Sizning nickname va parolingiz website'ga kirish uchun kerak bo'ladi. Ularni saqlab qo'ying.\n\nNickname: ${nick}\nParol: ${pass}`);
    await toAdmin(`🆕 Yangi foydalanuvchi\nIsm: ${data.full}\nNickname: ${nick}\nSana: ${new Date().toISOString()}`);
  }
  return ok();
};
