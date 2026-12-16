import bcrypt from "bcryptjs";
import { sql, sign, readSession, DAYS, score, tg, toAdmin, json } from "./_lib.js";
export const config = { path: "/api/*" };
const ORDER = ["listening", "reading", "writing"];
const TOTAL_DAYS = 30;
const MAX_BODY = 200000;

async function finalize(u, day, section, answers, att) {
  const done = await sql`SELECT 1 FROM attempts WHERE user_id=${u.id} AND day=${day} AND section=${section} AND completed_at IS NOT NULL`;
  if (done.length) return { already: true };
  if (section === "writing") {
    const due = new Date(Date.now() + 2 * 3600e3);
    await sql`UPDATE attempts SET completed_at=now(), answers=${JSON.stringify(answers)}, feedback_due_at=${due} WHERE user_id=${u.id} AND day=${day} AND section='writing'`;
    await toAdmin(`✍️ Writing topshirildi\n${u.full_name} (${u.nickname})\nPractice Day ${day}\nBaholash vaqti: ${due.toISOString()}`);
    return { dueAt: due };
  }
  const sc = score(section, day, answers);
  await sql`UPDATE attempts SET completed_at=now(), answers=${JSON.stringify(answers)}, score=${sc} WHERE user_id=${u.id} AND day=${day} AND section=${section}`;
  const msg = `📊 ${section === "listening" ? "Listening" : "Reading"} natijasi (Practice Day ${day}): ${sc}/40`;
  await tg(u.telegram_id, msg); await toAdmin(`${u.full_name} (${u.nickname})\n${msg}`);
  return { score: sc, key: DAYS[day][section].key };
}

export default async (req) => {
  const url = new URL(req.url); const route = url.pathname.replace(/^\/api\//, "");
  try {
    if (route === "login" && req.method === "POST") {
      const { nickname, password } = await req.json();
      const r = await sql`SELECT * FROM users WHERE lower(nickname)=lower(${String(nickname || "").trim()})`;
      const ok = r[0] ? await bcrypt.compare(String(password || ""), r[0].password_hash) : await bcrypt.compare("x", "$2a$10$7EqJtq98hPqEX7fNZaFWoOhiQh0c1qZ1x0fFh0r5n0aG1sZ0pQ1Gm");
      if (!ok) return json({ error: "Nickname yoki parol noto'g'ri" }, 401);
      return json({ ok: true }, 200, { "Set-Cookie": `pe_session=${sign(r[0].id)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` });
    }
    if (route === "logout") return json({ ok: true }, 200, { "Set-Cookie": "pe_session=; HttpOnly; Secure; Path=/; Max-Age=0" });
    const uid = readSession(req); if (!uid) return json({ error: "auth" }, 401);
    const [u] = await sql`SELECT * FROM users WHERE id=${uid}`; if (!u) return json({ error: "auth" }, 401);
    if (req.method === "POST" && +req.headers.get("content-length") > MAX_BODY) return json({ error: "Juda katta" }, 413);

    if (route === "ping" && req.method === "POST") { await sql`UPDATE users SET active_seconds=active_seconds+60 WHERE id=${uid}`; return json({ ok: true }); }
    if (route === "me") {
      const at = await sql`SELECT day,section,completed_at,score,feedback_due_at,feedback_sent_at FROM attempts WHERE user_id=${uid}`;
      const days = Array.from({ length: TOTAL_DAYS }, (_, i) => ({ day: i + 1, available: !!DAYS[i + 1], attempts: at.filter((a) => a.day === i + 1) }));
      return json({ nickname: u.nickname, fullName: u.full_name, activeSeconds: u.active_seconds, days });
    }
    const body = req.method === "POST" ? await req.json() : {};
    const day = +(body.day || url.searchParams.get("day") || 1);
    if (!DAYS[day]) return json({ error: "Bu Practice Day hali yuklanmoqda" }, 404);
    const rows = await sql`SELECT * FROM attempts WHERE user_id=${uid} AND day=${day}`;
    const by = Object.fromEntries(rows.map((r) => [r.section, r]));
    const lim = DAYS[day].limits;
    const remaining = (a, s) => Math.max(0, lim[s] - Math.floor((Date.now() - new Date(a.started_at)) / 1000));

    if (route === "mock/state") {
      const completed = {}, answers = {}, keys = {};
      for (const s of ORDER) { completed[s] = !!by[s]?.completed_at; answers[s] = by[s]?.answers || {}; if (completed[s] && s !== "writing") keys[s] = DAYS[day][s].key; }
      const w = by.writing;
      return json({ nickname: u.nickname, completed, answers, keys, listening: by.listening?.score, reading: by.reading?.score, dueAt: w?.feedback_due_at });
    }
    const section = body.section; if (!ORDER.includes(section)) return json({ error: "Noto'g'ri bo'lim" }, 400);
    const prev = ORDER[ORDER.indexOf(section) - 1];

    if (route === "mock/start") {
      if (prev && !by[prev]?.completed_at) return json({ error: `Avval ${prev.toUpperCase()} bo'limini yakunlang` }, 403);
      if (by[section]?.completed_at) return json({ error: "Bu bo'lim yakunlangan" }, 409);
      await sql`INSERT INTO attempts(user_id,day,section) VALUES(${uid},${day},${section}) ON CONFLICT DO NOTHING`;
      const [a] = await sql`SELECT * FROM attempts WHERE user_id=${uid} AND day=${day} AND section=${section}`;
      return json({ ok: true, remaining: remaining(a, section), answers: a.answers });
    }
    const a = by[section];
    if (!a) return json({ error: "Bo'lim boshlanmagan" }, 403);
    if (route === "mock/save") {
      if (a.completed_at || remaining(a, section) <= 0) return json({ ok: false }, 409);
      await sql`UPDATE attempts SET answers=${JSON.stringify(body.answers || {})} WHERE user_id=${uid} AND day=${day} AND section=${section}`;
      return json({ ok: true });
    }
    if (route === "mock/complete") {
      const answers = remaining(a, section) <= 0 && !body.answers ? a.answers : (body.answers || a.answers);
      const r = await finalize(u, day, section, answers, a);
      if (r.already) return json({ error: "Allaqachon yakunlangan" }, 409);
      const all = await sql`SELECT section,score FROM attempts WHERE user_id=${uid} AND day=${day}`;
      const g = (s) => all.find((x) => x.section === s)?.score;
      return json({ ok: true, ...r, listening: g("listening"), reading: g("reading") });
    }
    return json({ error: "Not found" }, 404);
  } catch (e) { console.error(e); return json({ error: "Server xatosi" }, 500); }
};
