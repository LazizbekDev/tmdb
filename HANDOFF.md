# Handoff

Loyihaning joriy holati va sessiyalar jurnali. Keyingi ishlar: [NEXT_STEPS.md](NEXT_STEPS.md).

## Joriy holat

**Yangilangan:** 2026-12-25 · **Branch:** `main` · **Oxirgi commit:** `e2587dc` (captcha), undan keyingilari uchun `git log`

- Oxirgi yirik ishlar: kunlik limit va do'st taklif qilish, botni bloklaganlarni tozalash (16-dekabr), captcha (20-dekabr).
- `npm run lint` toza. Avtomatik test, CI va deploy konfiguratsiyasi repoda yo'q.
- Xavfsizlik o'zgarishlari va panel deploy qilingan, `BOT_TOKEN` yangilangan, egasi botda sinab ko'rgan (2026-12-25). Refaktor ham deploy qilingan va tekshirilgan. Qolgan ma'lum xatolar: NEXT_STEPS.md.

## Kontekst

- **Captcha eski userlarga ham tegishli.** `captchaVerified` maydoni yo'q user o'tmagan hisoblanadi. Eski userlar botga qaytib captchadan o'tmaguncha haftalik tavsiya va watchlist eslatmasini olmaydi.
- **Ikki xil limit bor.** `LIMIT` (sukut 2): kanalga a'zo bo'lmaganlarning jami bepul ochishi. `DAILY_LIMIT` (sukut 5): kunlik limit, har bir hisobga olingan do'st `REFERRAL_BONUS` qo'shadi. Do'stlar kuniga 3, jami 10 tagacha hisoblanadi.
- **Taklif** do'st captchadan o'tib kanalga qo'shilganda tasdiqlanadi, kanaldan chiqsa bekor bo'ladi. Bot kanalda admin bo'lishi kerak.
- **Tavsiyalar** har kuni 13:00 da tekshiriladi, 7 kunda bir yuboriladi. Watchlist eslatmasi `*/3` kunlarda 15:00 da. Cron'da timezone berilmagan, server vaqti ishlatiladi.
- **Kanal posti** `channelPublishAt` bo'yicha har daqiqada tekshiriladi, yuborilgach `channelPostedAt` yoziladi.
- **Ro'yxat keshi** 1 soat: yangi yoki o'chirilgan kontent ro'yxatda kech aks etadi.
- **Xatolar bitta joyda ushlanadi** (`utilities/errorBoundary.js`). `bot.catch` ga faqat undan tashqaridagi (session, baza) xatolar yetadi.
- **Baza ulanmasa bot ishga tushmaydi:** jarayon xato bilan to'xtaydi. Avval session'siz ishlab ketar edi.
- **Boshqaruv paneli** shu serverda, `/admin/` manzilida. Admin `/start`, `/stat`, `/admin` yoki menyu tugmasidan ochadi. Faqat `ADMIN_ID` kira oladi.
- **Tashqi qismlar:** sayt va admin panel `tmdbase.netlify.app` (kodi bu repoda yo'q, hamma so'rovga `telegram-init-data` qo'shadi), mini app `public/miniapp/`, server Render'da.
- **Teaser videolari** server orqali uzatiladi, shuning uchun Render trafigini sarflaydi. Serverda `URL` env to'g'ri bo'lishi shart.

## Sessiyalar

Yangisi tepaga yoziladi. Oxirgi 5 tasi qoladi, muhim kontekst yuqoriga ko'chiriladi.

### 2026-12-25: HTML escape

- **Qilindi:** HTML xabarlardagi ism, kino nomi, tavsif, kalit so'z, qidiruv va user matni `escapeHtml` dan o'tadi. Avval `<` bo'lsa Telegram xabarni rad etardi.
- **Qarorlar:** escape xabar yig'iladigan joyda qilinadi, bazaga asl matn yoziladi. Shuning uchun tavsifga qo'lda yozilgan HTML teglar endi oddiy matn bo'lib ko'rinadi. Matn avval qisqartiriladi, keyin escape qilinadi.
- **Tekshirildi:** nom, ism va matnlarga `<`, `&` qo'shilgan 1150 ta holat, Telegram'dek qat'iy HTML tekshiruvchi bilan: buzilgan xabar 427 tadan 0 ga tushdi. Oddiy matnli 1131 ta holat o'zgarmadi.
- **Tekshirilmadi:** haqiqiy bot. Bazadagi eski tavsiflarda HTML teg bor-yo'qligi.
- **Qoldi:** commit, deploy.

### 2026-12-25: birdaniga yuborilgan epizodlar

- **Qilindi:** `utilities/userQueue.js`: bitta userning yangilanishlari kelgan tartibida, bittalab ishlanadi. Boshqa userlar kutmaydi.
- **Qarorlar:** oldingi ish osilib qolsa, navbat 60 soniyadan keyin davom etadi. Navbat xotirada, bot bitta nusxada ishlashiga tayanadi.
- **Tekshirildi:** soxta Telegram va lokal MongoDB: 10 ta video birdaniga (eski kodda 2 tasi, yangisida 10 tasi tartib bilan saqlandi), mavjud serialga qo'shish, Telegram 429 xatosi, osilgan ish; oldingi 1131 ta holat qayta.
- **Tekshirilmadi:** haqiqiy bot.
- **Qoldi:** deploy va haqiqiy botda sinash.

### 2026-12-25: kod sifati (refaktor)

- **Qilindi:** 400+ qatorli handler'lar bo'lindi: `actionHandler.js` va `callbackQueryHandler.js` → `controllers/callbacks/`, `textHandler.js` va `mediaHandler.js` dagi `switch` → `controllers/steps/`. Panel JS'i modullarga ajratildi. Takroriy `try/catch` lar o'rniga `errorBoundary` va `route()`. Ikki marta ulangan handler'lar (`controllers/handler.js`) olib tashlandi.
- **O'zgargan xatti-harakat:** xato matni hamma joyda bir xil (userga inglizcha, adminga o'zbekcha) va har bir xato adminga joyi bilan boradi. Noto'g'ri `/start` havolasi "topilmadi" javobini beradi. Eskirgan tugmaga ham javob beriladi. API 500 javobida `details` yo'q. Baza ulanmasa jarayon to'xtaydi. Kino saqlanmay qolsa, vaqtni qayta tanlash mumkin.
- **Qarorlar:** kontent berish mantig'i va eski aralash matnlar o'zgarmadi. Teaser pleyeri bo'linmadi (NEXT_STEPS navbatida).
- **Tekshirildi:** eski va yangi kod soxta Telegram/Groq va lokal MongoDB'da solishtirildi: 1131 ta bot va API holati, 11 ta cron holati, brauzerda panelning 23 holati. Farqlar yuqoridagilardan iborat.
- **Tekshirilmadi:** haqiqiy bot, baza va Telegram ichidagi panel.
- **Qoldi:** yo'q, deploy qilingan.

### 2026-12-25: boshqaruv paneli

- **Qilindi:** mini app panel (Holat, Talab, Kontent, Odamlar) va AI tahlil. Admin `/start` menyusi alohida, user tugmalarisiz. `/stat` va `/admin` qisqa xulosa va panel tugmasini beradi, eski `/stat` hisoboti o'chirildi.
- **Yangi yig'iladigan ma'lumot:** topilmagan qidiruvlar (`SearchMiss`, 180 kun), inline so'rovlar, supportga yozilgan matnlar (`Feedback`), botni tark etganlar (`ExitLog`). Bular deploy kunidan to'plana boshlaydi.
- **Qarorlar:** "Hozir chiqarish" postni o'zi yubormaydi, vaqtini belgilaydi, cron yuboradi: ikki marta chiqib ketmaydi. Inline qidiruv talabga yozilmaydi, chunki har harfda ishlaydi. Admin a'zolik tekshiruvi va onboarding'dan ozod.
- **Shu bilan tuzatildi:** kino so'rovidan keyin `step` tozalanadi.
- **Tekshirildi:** lokal MongoDB va soxta Telegram/Groq bilan 36 ta tekshiruv, raqamlar mustaqil hisob bilan solishtirildi; brauzerda telefon, kompyuter, yorug' va qorong'i ko'rinish.
- **Tekshirilmadi:** haqiqiy Telegram ichida, haqiqiy baza va Groq javobining sifati.
- **Qoldi:** yo'q, deploy qilingan.

### 2026-12-25: API va ruxsat tekshiruvlari

- **Qilindi:** teaserlar o'z serverimiz orqali beriladi (`utilities/teaserFile.js`). Ochiq API javobidan user ma'lumoti olib tashlandi. Admin tugmalari bitta joyda tekshiriladi (`utilities/adminGuard.js`), admin aniqlash bitta funksiyaga yig'ildi (`isAdminFrom`). `middleware/auth.js` da initData 24 soat amal qiladi.
- **Qarorlar:** `/api/movies*` yopilmadi, chunki ochiq sayt ham undan foydalanadi. `movieUrl` ochiq javobda boolean: sayt faqat bor-yo'qligini tekshiradi.
- **Tekshirildi:** lint; soxta Telegram va baza bilan 32 ta tekshiruv (API, teaser va Range, tugmalar), oldingi oqimlar qayta.
- **Tekshirilmadi:** haqiqiy bot, sayt, iOS'da teaser va Story'ga ulashish.
- **Qoldi:** yo'q, deploy qilingan.
