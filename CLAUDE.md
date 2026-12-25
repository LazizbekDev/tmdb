# CLAUDE.md

Telegram orqali kino va seriallar tarqatadigan bot. Node.js (ESM), Telegraf 4, Express, MongoDB (Mongoose 8), Groq AI.

@NEXT_STEPS.md
@HANDOFF.md
@QUALITY_STANDARDS.md

## Ish tartibi

1. Ishni [NEXT_STEPS.md](NEXT_STEPS.md) dagi joriy vazifadan boshla. Foydalanuvchi boshqa narsa so'rasa, uning so'rovi ustun.
2. Faqat so'ralgan narsani o'zgartir. Yo'lda topilgan boshqa muammoni tuzatma, NEXT_STEPS.md navbatiga yoz.
3. Tugatishdan oldin [QUALITY_STANDARDS.md](QUALITY_STANDARDS.md) dagi tekshiruv ro'yxatidan o't.
4. Sessiya oxirida HANDOFF.md va NEXT_STEPS.md ni yangila.

## Buyruqlar

```bash
npm install
npm run lint        # xatosiz o'tishi shart
npm run lint:fix
npm test            # xatosiz o'tishi shart. .env, haqiqiy bot va bazaga tegmaydi
npm start           # node --watch index.js: haqiqiy bot va bazaga ulanadi
```

Build bosqichi yo'q. Testlar `test/` da (`node:test`). Bazali testlar vaqtinchalik lokal `mongod` ochadi, u topilmasa o'tkazib yuboriladi. Yangi test faylida birinchi import `./helpers/env.js` bo'ladi.

## Ruxsatsiz qilinmaydi

- `npm start`: `.env` dagi token va bazaga ulanadi, cron'lar userlarga xabar va kanalga post yuborishi mumkin. Shu token bilan ikkinchi nusxa ishlasa, polling to'qnashadi.
- Bazani o'zgartiradigan skriptlar: `migrate.js`, `migrate-personalization.js`, `updatePaths.js`, `cleanup-*.js --apply`.
- `git commit`, `git push`, yangi paket qo'shish.
- `.env` qiymatlarini ko'rsatish yoki biror joyga yozish. Repo **ochiq (public)**: maxfiy ma'lumot va tuzatilmagan zaiflik tafsiloti faylga ham, commit'ga ham yozilmaydi.

## Tuzilma

| Joy | Vazifasi |
| :-- | :-- |
| `index.js` | Express, baza, bot va cron'larni ishga tushiradi |
| `bot.js` | Session, so'ng handler'larni ulaydi |
| `controllers/actions.js` | Middleware'lar va handler'lar tartibi (asosiy kirish nuqtasi) |
| `controllers/handlers/` | start, havoladan kontent ochish (`sharedContent.js`), buyruq, matn, media, a'zolik, onboarding |
| `controllers/callbacks/` | Tugmalar, mavzu bo'yicha. `index.js` hammasini ulaydi |
| `controllers/steps/` | `session.step` bo'yicha matn va media qadamlari. `index.js` qadamni topadi |
| `controllers/textSearch.js`, `controllers/search.js` | Chatdagi va inline qidiruv |
| `controllers/add_new/`, `controllers/series/` | Admin kontent qo'shishi |
| `utilities/` | Limit, taklif, captcha, AI, kanal posti, statistika |
| `utilities/messages/` | Foydalanuvchiga ko'rinadigan matn va klaviaturalar |
| `model/` | Mongoose modellari |
| `routes/movies.js` | Sayt va eski katalog paneli uchun API |
| `routes/admin.js`, `public/admin/` | Boshqaruv paneli (mini app): yopiq API va build'siz sahifa. Bo'limlar `views/` da |
| `utilities/stats/` | Panel hisob-kitoblari, talab va AI tahlil |
| `middleware/auth.js` | Admin so'rovini initData orqali tekshirish |
| `cronJobs.js` | Kanal postlari, tavsiyalar, watchlist eslatmasi, adminga kunlik xulosa |
| `public/miniapp/` | Vercel'dagi teaser pleyeri (build'siz: `index.html`, `style.css`, `app.js`) |
| `test/` | Avtomatik testlar, `helpers/` da soxta Telegram va vaqtinchalik baza |

Yangilanish yo'li: `userQueue` → session → `errorBoundary` → blok tekshiruvi → captcha → `/start` → buyruqlar → inline qidiruv → media/matn → tugmalar.

## Kod qoidalari

- Importlar `#` orqali va `.js` bilan: `import User from "#model/User.js"`.
- Aylanma importlar bor (masalan `model` ↔ `utilities.js`). Import qilingan qiymatni modul yuklanayotganda ishlatma, faqat funksiya ichida. Mavjud `await import()` larni sababini bilmay almashtirma.
- `process.env` ni funksiya ichida o'qi: `.env` importlardan keyin yuklanadi.
- Izohlar o'zbekcha va faqat "nega"ni tushuntiradi.
- Oddiy userga matn inglizcha, admin oqimida o'zbekcha. Eski aralash matnlarni so'ralmasa o'zgartirma.
- Yangi env o'zgaruvchi `example.env` ga ham qo'shiladi.

## Bilish shart bo'lgan tuzoqlar

**Session**
- Bitta userning yangilanishlari `utilities/userQueue.js` orqali bittalab ishlanadi, u session'dan oldin turishi shart. Handler'da uzoq kutish shu userning keyingi xabarlarini ham to'xtatadi.
- Session handler tugagach saqlanadi. `ctx.session` ni o'zgartiradigan ish `await` yoki `return` qilinishi shart, aks holda o'zgarish yo'qoladi.
- Inline xabar tugmasida `ctx.callbackQuery.message` va `ctx.chat` bo'lmaydi, `ctx.reply` ishlamaydi. Session userning shaxsiy chatidan olinadi (`sessionKey`).
- Oqim holati `ctx.session.step` da. Oqim tugaganda yoki bekor qilinganda tozala.

**Callback**
- `callback_data` 64 baytdan oshmasin.
- Yangi `bot.action(/.../)` da `^` va `$` ishlat, ID uchun `[a-f0-9]{24}`: `save_` va `save_later_` kabi prefikslar shunda to'qnashmaydi. Hech biriga tushmagan tugmaga `callbacks/index.js` bo'sh javob beradi.
- Tugma ko'rinmasligi himoya emas. `controllers/callbacks/` dagi admin tugmalarini faqat `adminCallbackGuard` tekshiradi. Yangi admin tugmasi `utilities/adminGuard.js` dagi ro'yxatga qo'shiladi. Admin buyruqlari `checkIsAdmin(ctx)` bilan tekshiriladi.

**Xatolar**
- Handler'da umumiy `try/catch` yozilmaydi: xatoni `utilities/errorBoundary.js` ushlaydi, log yozadi, userga javob va adminga xabar beradi.
- `await` qilinmagan (fondagi) ish `errorBoundary` ga yetmaydi, u xatoni o'zi ushlashi shart.

**Baza**
- `telegramId` string. ID ro'yxatlari (`savedMovies`, `accessedBy` va h.k.) ham string.
- Yangi Movie/Series yaratganda `cleanedName` ni o'zing ber: validatsiya `pre("save")` hook'idan oldin ishlaydi.
- `findByIdAndUpdate` va `updateOne` hook'larni chaqirmaydi. Nom yoki kalit so'z o'zgarsa `save()` ishlat.
- Hisoblagich va limitlar atomar yangilanadi (namuna: `reserveDailySlot`, `confirmReferral`).

**API va fayllar**
- `/api/movies*` ochiq saytga ham xizmat qiladi: javob `toPublic`/`forRequest` orqali beriladi.
- Telegram fayl havolasida token bor. Tashqariga faqat `teaserUrl()` beriladi, videoni `/api/teaser/:fileId` uzatadi.

**Statistika**
- `AccessLog` faqat birinchi ochishni yozadi, qayta ko'rish yo'q. Panelda bu ochiq aytiladi.
- Botni bloklagan user bazadan o'chadi, izi faqat `ExitLog` da (sana, kimligi yo'q).
- Davr va kun hisobi `utilities/stats/period.js` orqali, admin `notAdmin()` bilan chiqarib tashlanadi.
- Groq'ga faqat yig'ma raqamlar ketadi: user ID, ismi va xabari yuborilmaydi.
- Panelda matn `textContent` orqali chiqadi, `innerHTML` ishlatilmaydi.

**Biznes qoidalari**
- `captchaVerified === true` bo'lmagan user kontent, tavsiya va eslatma olmaydi, taklif sifatida ham hisoblanmaydi.
- Kontent beradigan yangi yo'l a'zolik (`checkUserMembership`) va kunlik limitdan (`allowContent`) o'tishi kerak.
- Kun chegarasi va rejalashtirish Toshkent vaqtida: `utilities/scheduleParse.js` dagi funksiyalarni ishlat.
- Admin bloklagan user bazadan o'chirilmaydi. Botni bloklaganlar uchun `isGoneError` va `removeBlockedUser` ishlat.
- Adminga darhol faqat javob kutayotgan odam (support) va xato haqida yoziladi. Qolgani kunlik xulosaga (`utilities/adminDigest.js`) yoki panelga boradi.
- Groq ishlamasa bot ishlashda davom etadi. Zaxira reaksiya bazaga yozilmaydi.
