# Handoff

Loyihaning joriy holati va sessiyalar jurnali. Keyingi ishlar: [NEXT_STEPS.md](NEXT_STEPS.md).

## Joriy holat

**Yangilangan:** 2026-12-25 · **Branch:** `main` · **Oxirgi commit:** `e2587dc` (captcha), undan keyingilari uchun `git log`

- Oxirgi yirik ishlar: kunlik limit va do'st taklif qilish, botni bloklaganlarni tozalash (16-dekabr), captcha (20-dekabr).
- `npm run lint` toza. `npm test` limit, taklif, captcha va vaqt hisobini tekshiradi. CI va deploy konfiguratsiyasi repoda yo'q.
- Xavfsizlik o'zgarishlari va panel deploy qilingan, `BOT_TOKEN` yangilangan, egasi botda sinab ko'rgan (2026-12-25). Refaktor ham deploy qilingan va tekshirilgan. Qolgan ma'lum xatolar: NEXT_STEPS.md.

## Kontekst

- **Captcha eski userlarga ham tegishli.** `captchaVerified` maydoni yo'q user o'tmagan hisoblanadi. Eski userlar botga qaytib captchadan o'tmaguncha haftalik tavsiya va watchlist eslatmasini olmaydi.
- **Ikki xil limit bor.** `LIMIT` (sukut 2): kanalga a'zo bo'lmaganlarning jami bepul ochishi. `DAILY_LIMIT` (sukut 5): kunlik limit, har bir hisobga olingan do'st `REFERRAL_BONUS` qo'shadi. Do'stlar kuniga 3, jami 10 tagacha hisoblanadi.
- **Taklif** do'st captchadan o'tib kanalga qo'shilganda tasdiqlanadi, kanaldan chiqsa bekor bo'ladi. Bot kanalda admin bo'lishi kerak.
- **Tavsiyalar** har kuni 13:00 da tekshiriladi, 7 kunda bir yuboriladi. Watchlist eslatmasi `*/3` kunlarda 15:00 da. Cron'da timezone berilmagan, server vaqti ishlatiladi.
- **Kanal posti** `channelPublishAt` bo'yicha har daqiqada tekshiriladi, yuborilgach `channelPostedAt` yoziladi.
- **Ro'yxat keshi** 1 soat: yangi yoki o'chirilgan kontent ro'yxatda kech aks etadi.
- **Userlar navbati** (`utilities/userQueue.js`) xotirada: bot bitta nusxada ishlashiga tayanadi. Oldingi ish osilib qolsa, navbat 60 soniyadan keyin davom etadi.
- **Xatolar bitta joyda ushlanadi** (`utilities/errorBoundary.js`). `bot.catch` ga faqat undan tashqaridagi (session, baza) xatolar yetadi.
- **Baza ulanmasa bot ishga tushmaydi:** jarayon xato bilan to'xtaydi. Avval session'siz ishlab ketar edi.
- **Boshqaruv paneli** shu serverda, `/admin/` manzilida. Admin `/start`, `/stat`, `/admin` yoki menyu tugmasidan ochadi. Faqat `ADMIN_ID` kira oladi.
- **Tashqi qismlar:** sayt va admin panel `tmdbase.netlify.app` (kodi bu repoda yo'q, hamma so'rovga `telegram-init-data` qo'shadi), mini app `public/miniapp/`, server Render'da.
- **Teaser videolari** server orqali uzatiladi, shuning uchun Render trafigini sarflaydi. Serverda `URL` env to'g'ri bo'lishi shart.

## Sessiyalar

Yangisi tepaga yoziladi. Oxirgi 5 tasi qoladi, muhim kontekst yuqoriga ko'chiriladi.

### 2026-12-25: avtomatik testlar

- **Qilindi:** `npm test` (`node:test`): `scheduleParse`, `dailyLimit`, `referral`, `captcha` uchun 43 ta test. Bot kodi o'zgarmadi.
- **Qarorlar:** yangi paket qo'shilmadi. Bazali testlar kompyuterdagi `mongod` ni vaqtinchalik papkada ochadi, chunki limit va taklif atomar so'rovlarga tayanadi. Testda Telegram javobi soxta, boshqa https so'rov xato beradi.
- **Tekshirildi:** kod nusxasiga 21 ta xato ataylab kiritildi, hammasini testlar ushladi. 10 marta ketma-ket va `mongod` siz ham ishga tushirildi.
- **Topildi:** mavjud bo'lmagan sana (`31.02`) qabul qilinadi. Testda `todo`, tuzatish NEXT_STEPS navbatida.
- **Qoldi:** yo'q.

### 2026-12-25: "New season" oqimi

- **Qilindi:** admin serial nomini yozadi, ro'yxatdan tanlaydi (`new_season_<id>`) va epizodlarni yuboradi. Fasl raqami avtomatik. Avval nom feedback bo'lib ketardi.
- **Qarorlar:** epizodlar mavjud "Add a new episode" qadami orqali darhol bazaga yoziladi. Ulanmagan `controllers/series/seasons/` o'chirildi: u epizodlarni faqat session'da saqlardi va birinchi topilgan serialni so'ramay tanlardi. Oxirgi fasl bo'sh bo'lsa, yangisi ochilmaydi, o'sha to'ldiriladi.
- **Tekshirildi:** soxta Telegram va lokal MongoDB: 5 ta video birdaniga, 10+ fasl, fasli yo'q va oxirgi fasli bo'sh serial, topilmagan nom, bekor qilish, o'chirilgan serial, oddiy user, eski "Add a new episode".
- **Tekshirilmadi:** haqiqiy bot.
- **Qoldi:** deploy.

### 2026-12-25: admin API'da saqlash

- **Qilindi:** `POST /api/movies` ishlaydi (avval har doim 500 berardi). `PUT` da `cleanedName` va `cleanedKeywords` yangilanadi, yuborilmagan ixtiyoriy maydonlar (`views`, `accessedBy`, `keywords`, `teaser` va h.k.) o'zgarmaydi.
- **Qarorlar:** maydonni tozalash uchun bo'sh qiymat ochiq yuboriladi. Lotin harfi ham, raqami ham yo'q nom 400 qaytaradi: qidiruv nomi bo'sh qolib, kino keyin saqlanmay qolardi.
- **Tekshirildi:** eski va yangi kod lokal MongoDB'da HTTP orqali: yaratish, qisman yangilash, tozalash, bog'lash, eski hujjat, noto'g'ri nom va ruxsatsiz so'rov.
- **Tekshirilmadi:** haqiqiy sayt panelidan saqlash (kodi bu repoda yo'q).
- **Qoldi:** deploy.

### 2026-12-25: kalit so'zdagi maxsus belgilar

- **Qilindi:** `utilities/text.js` ga `escapeRegex` qo'shildi. Kino va serial ochish, tavsiya, `/api/recommendations`, "Link sequel" va admin user qidiruvi shundan foydalanadi. Avval `#Sci-Fi(` kabi kalit so'z xato berardi, `#A|B` kabisi esa noto'g'ri kinolarni topardi.
- **Tekshirildi:** 9 xil belgi 5 ta joyda, eski va yangi kod lokal MongoDB'da; oldingi 1131 ta holat.
- **Tekshirilmadi:** haqiqiy bot.
- **Qoldi:** deploy.

### 2026-12-25: kirillcha qidiruv

- **Qilindi:** kirillcha so'rov to'g'ridan-to'g'ri AI'ga boradi, u inglizcha nomni qaytaradi. Tozalangandan keyin bo'sh qoladigan so'rov (masalan emoji) endi butun katalogni chiqarmaydi. Chatda ham, inline'da ham.
- **Qarorlar:** transliteratsiya qo'shilmadi: katalog faqat inglizcha, kirillcha qidiruv kam. Groq ishlamasa kirillcha so'rov "topilmadi" beradi.
- **Tekshirildi:** soxta Telegram/Groq bilan 6 xil so'rov chat va inline'da, eski va yangi kod; oldingi 1131 ta holat.
- **Tekshirilmadi:** haqiqiy Groq inglizcha nom qaytarishi.
- **Qoldi:** deploy.
