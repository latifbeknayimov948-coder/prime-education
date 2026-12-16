import { sql } from "./_lib.js";
export const config = { schedule: "* * * * *" };
export default async () => {
  // 60 daqiqa tugagan, topshirilmagan Writing'larni avtomatik topshirish (foydalanuvchi sayt'ni yopgan bo'lsa ham)
  const exp = await sql`SELECT user_id,day,answers FROM attempts WHERE section='writing' AND completed_at IS NULL AND started_at < now() - interval '60 minutes'`;
  for (const e of exp) await sql`UPDATE attempts SET completed_at=now(), feedback_due_at=started_at + interval '3 hours' WHERE user_id=${e.user_id} AND day=${e.day} AND section='writing' AND completed_at IS NULL`;
  // vaqti kelgan baholashlarni background funksiyaga berish (ikki marta yuborilmasligi uchun "claim")
  const due = await sql`UPDATE attempts SET assessing_at=now() WHERE section='writing' AND completed_at IS NOT NULL AND feedback_sent_at IS NULL AND feedback_due_at<=now() AND (assessing_at IS NULL OR assessing_at < now() - interval '20 minutes') RETURNING user_id,day`;
  const base = process.env.URL || "https://prime-education.netlify.app";
  for (const d of due) await fetch(`${base}/.netlify/functions/assess-background`, { method: "POST", headers: { "x-internal": process.env.INTERNAL_SECRET }, body: JSON.stringify(d) }).catch(() => {});
};
