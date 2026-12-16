import { sql, tg, toAdmin, DAYS } from "./_lib.js";
const SYS = `You are a certified IELTS Writing examiner. Assess strictly by the official IELTS Writing band descriptors (public version).
Task 1 (Academic): Task Achievement. Task 2: Task Response. Plus Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy.
Rules: score each criterion separately in 0.5 steps for EACH task; Task 2 counts double in the overall band (overall = (T1+2*T2)/3, round to nearest 0.5).
List EVERY real grammar error: quote the ORIGINAL sentence exactly as written, give the corrected sentence, and explain the rule in 1 sentence. Never invent errors and never quote text that is not in the essay.
List vocabulary problems with better alternatives. Comment concretely on paragraphing, coherence and task response (e.g. missing overview, unsupported ideas, under word count).
If a task is empty or under the minimum word count, say so and apply the penalty. Write feedback in Uzbek (keep quoted sentences in English). Return ONLY JSON:
{"task1":{"ta":n,"cc":n,"lr":n,"gra":n,"band":n,"grammar":[{"original":"","corrected":"","why":""}],"vocabulary":[{"original":"","better":"","why":""}],"structure":"","task_response":""},"task2":{...same...},"overall":n,"summary":""}`;
export default async (req) => {
  if (req.headers.get("x-internal") !== process.env.INTERNAL_SECRET) return new Response("no", { status: 403 });
  const { user_id, day } = await req.json();
  const [a] = await sql`SELECT * FROM attempts WHERE user_id=${user_id} AND day=${day} AND section='writing'`;
  const [u] = await sql`SELECT * FROM users WHERE id=${user_id}`;
  const w = DAYS[day].writing, ans = a.answers || {};
  const content = [];
  if (w.task1.image) content.push({ type: "image", source: { type: "url", url: w.task1.image.startsWith("/") ? (process.env.URL || "") + w.task1.image : w.task1.image } });
  content.push({ type: "text", text: `TASK 1 PROMPT:\n${w.task1.text}\n\nSTUDENT TASK 1:\n${ans[1] || "(empty)"}\n\nTASK 2 PROMPT:\n${w.task2.text}\n\nSTUDENT TASK 2:\n${ans[2] || "(empty)"}` });
  let res = await call(content);
  if (!res.ok) res = await call(content.slice(1)); // rasm ochilmasa, matn bilan
  const j = await res.json(); const raw = j.content?.map((c) => c.text || "").join("") || "";
  let r; try { r = JSON.parse(raw.replace(/```json|```/g, "").trim()); } catch { await sql`UPDATE attempts SET assessing_at=NULL WHERE user_id=${user_id} AND day=${day} AND section='writing'`; return new Response("retry"); }
  const t = (n, x) => `━━ ${n} — Band ${x.band} ━━\nTA/TR ${x.ta} | CC ${x.cc} | LR ${x.lr} | GRA ${x.gra}\n\n${x.task_response}\n\nStruktura/Coherence: ${x.structure}\n\n❗ Grammatika xatolari:\n${(x.grammar || []).map((g, i) => `${i + 1}) ❌ ${g.original}\n   ✅ ${g.corrected}\n   💡 ${g.why}`).join("\n") || "Aniq xato topilmadi."}\n\n📚 Lug'at:\n${(x.vocabulary || []).map((v, i) => `${i + 1}) ${v.original} → ${v.better} (${v.why})`).join("\n") || "—"}`;
  const msg = `📝 Writing natijasi — Practice Day ${day}\nOverall Writing: Band ${r.overall}\n\n${t("TASK 1", r.task1)}\n\n${t("TASK 2", r.task2)}\n\n${r.summary || ""}`;
  await sql`UPDATE attempts SET assessment=${JSON.stringify(r)}, feedback_sent_at=now() WHERE user_id=${user_id} AND day=${day} AND section='writing'`;
  await tg(u.telegram_id, msg); await toAdmin(`${u.full_name} (${u.nickname})\n${msg}`);
  return new Response("sent");
};
const call = (content) => fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 6000, system: SYS, messages: [{ role: "user", content }] }) });
