# PRIME EDUCATION — o'rnatish
1. GitHub'ga yuklang → Netlify'da "Import project". Netlify DB (Neon) ni yoqing (NETLIFY_DATABASE_URL avtomatik qo'shiladi).
2. `schema.sql` ni DB'da bir marta ishga tushiring.
3. `.env.example` dagi hamma o'zgaruvchilarni Netlify → Site settings → Environment variables'ga kiriting.
4. `public/config.js` ga bot username'ni yozing; `public/logo.png` ga logotipni qo'ying.
5. Webhook: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<SAYT>/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>`

## Practice Day xaritasi
Day 1 = Mock 45, Day 2 = 44, Day 3 = 42, Day 4 = 41, Day 5 = 40, Day 6 = 39, Day 7 = 37, Day 8 = 36, Day 9 = 35, Day 10 = 34, Day 11 = 33, Day 12 = 32, Day 13 = 31, Day 14 = 30, Day 15 = 29, Day 16 = 28, Day 17 = 27, Day 18 = 26, Day 19 = 25. Day 20–30: "Yuklanmoqda…".
Telegram token FAQAT Netlify Environment variables'da bo'lishi kerak (kodga yozilmaydi).ok
