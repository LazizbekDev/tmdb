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
- **Kunlik xulosa** adminga 20:00 dan keyin (Toshkent) ovozsiz boradi, yangilik bo'lmasa yuborilmaydi. Oxirgi vaqt `AdminDigest` da: server o'sha payt o'chiq bo'lsa, keyingi 15 daqiqalik tekshiruvda ketadi.
- **Userlar navbati** (`utilities/userQueue.js`) xotirada: bot bitta nusxada ishlashiga tayanadi. Oldingi ish osilib qolsa, navbat 60 soniyadan keyin davom etadi.
- **Xatolar bitta joyda ushlanadi** (`utilities/errorBoundary.js`). `bot.catch` ga faqat undan tashqaridagi (session, baza) xatolar yetadi.
- **Baza ulanmasa bot ishga tushmaydi:** jarayon xato bilan to'xtaydi. Avval session'siz ishlab ketar edi.
- **Boshqaruv paneli** shu serverda, `/admin/` manzilida. Admin `/start`, `/stat`, `/admin` yoki menyu tugmasidan ochadi. Faqat `ADMIN_ID` kira oladi.
- **Tashqi qismlar:** sayt va admin panel `tmdbase.netlify.app` (kodi bu repoda yo'q, hamma so'rovga `telegram-init-data` qo'shadi), mini app `public/miniapp/`, server Render'da.
- **Deploy:** `main` ga push qilinsa, ikkalasi o'zi yangilanadi: server Render'da, mini app (`public/miniapp/`) Vercel'da, `tmdb-miniapp.vercel.app` (2026-12-25 da tekshirilgan). Repoga ulangan eski Vercel loyihasi (`tmdb-vert`) 16-dekabrdan beri yiqiladi, u kerak emas: bot polling va cron bilan ishlaydi, unga doimiy server kerak.
- **Teaser videolari** server orqali uzatiladi, shuning uchun Render trafigini sarflaydi. Serverda `URL` env to'g'ri bo'lishi shart.

## Sessiyalar

Yangisi tepaga yoziladi. Oxirgi 5 tasi qoladi, muhim kontekst yuqoriga ko'chiriladi.

### 2026-12-25: adminga kelayotgan spam

- **Qilindi:** har bir kontent ochilishi va kino so'rovi uchun alohida admin xabari olib tashlandi, o'rniga kunlik xulosa (`utilities/adminDigest.js`). Bir xil xato soatiga bir marta boradi, keyingisida takrorlar soni yoziladi. Kanal posti haqidagi xabar ovozsiz.
- **Qarorlar:** ma'lumot yo'qolmaydi: ochishlar `AccessLog` da, so'rovlar panelda. Support xabarlari darhol boradi, chunki odam javob kutadi. Xatolar hisobi xotirada, qayta ishga tushganda nolga tushadi.
- **Tekshirildi:** `npm test` (`test/adminNotifications.test.js`), soxta Telegram va vaqtinchalik baza bilan.
- **Tekshirilmadi:** haqiqiy bot, cron'ning o'zi.
- **Qoldi:** push qilingan, egasi botda tekshiradi (NEXT_STEPS.md).

### 2026-12-25: qidiruv bitta xabarda

- **Qilindi:** chatdagi qidiruv uchta o'rniga bitta xabar qoldiradi: "🔍 Searching..." o'rniga natija, "topilmadi" yoki xato matni yoziladi. Izoh ro'yxatning tepasida turadi, matnlar qisqardi. `handlePagination` ga `reply` parametri qo'shildi.
- **Qarorlar:** AI nom topganda "aynan siz qidirgani yo'q" deyilmaydi: `Дюна` ga Dune topilganda bu noto'g'ri edi. Izoh saralash yoki sahifa almashganda yo'qoladi. User holat xabarini o'chirgan bo'lsa, natija yangi xabarda keladi.
- **Tekshirildi:** `npm test` (`test/textSearch.test.js`), soxta Telegram va Groq bilan. Egasi oldingi o'zgarishlarni haqiqiy botda sinab, hammasi ishlaganini aytdi.
- **Tekshirilmadi:** haqiqiy bot.
- **Qoldi:** push qilingan, egasi botda tekshiradi (NEXT_STEPS.md).

### 2026-12-25: teaser pleyeri, epizodsiz serial, jsconfig

- **Qilindi:** `public/miniapp/index.html` dan `style.css` va `app.js` ajratildi. Nomida `%` bor kino teaseri ochiladi (nom ikki marta dekod qilinardi). Epizodi yo'q serial endi kunlik limitdan yemaydi va ko'rish deb sanalmaydi. Birinchi fasli bo'sh serial epizodi bor birinchi fasldan ochiladi. `jsconfig.json` TypeScript 6 ga moslandi.
- **Qarorlar:** `netlify.toml` o'chirildi: formati noto'g'ri edi va kuchga kirsa, CSS va JS ham `text/html` bo'lib ketardi. HTML turini Netlify o'zi to'g'ri beradi.
- **Tekshirildi:** pleyer brauzerda eski nusxa bilan 5 holatda; serial 304 holatda (faqat epizodsiz seriallar o'zgardi); `npm test`; `jsconfig` VS Code va Cursor'dagi TypeScript bilan.
- **Tekshirilmadi:** haqiqiy botda epizodsiz serial. Teaser va "Share to Story" Telegram ichida ishladi (egasi tekshirdi).
- **Qoldi:** botdagi "Watch Teaser" manzili Netlify'dan Vercel'ga o'zgartirildi. Eski xabarlardagi tugmalar Netlify'ga olib boradi, u o'chirilmasin.

### 2026-12-25: `startHandler.js` bo'lindi

- **Qilindi:** 272 qatorli fayl to'rtga ajratildi: `startHandler.js` (user, captcha, limit), `sharedContent.js` (kino va serialni bitta yo'l bilan yuborish), `utilities/similarContent.js`, `utilities/messages/contentMessage.js`. Xatti-harakat o'zgarmadi.
- **Qarorlar:** kino va serial orasidagi eski farqlar ataylab saqlandi: a'zo bo'lmagan userga serial doim himoyalangan, kino faqat birinchi ochishda; o'xshash kontent har xil tanlanadi; serial `accessedMovies` ga yozilmaydi.
- **Tekshirildi:** eski va yangi kod 304 holatda (16 xil user, 19 xil havola): xabarlar, session va baza bir xil. `npm test` (`test/start.test.js`).
- **Qoldi:** yo'q, deploy qilingan va egasi botda sinagan.

### 2026-12-25: "Liked" tugmasi

- **Qilindi:** "Liked" `User.likedMovies` ga yoziladi, "Not for me" bilan bir-birini almashtiradi. Kontent qayta ochilganda tanlangan tugmada ✓ turadi. Yoqqan kontent janri tavsiyada 2 hisoblanadi (ochilgani 1, tanlangan sevimli janr 3). Panelda "Ko'pchilikka yoqqan" ro'yxati va kontent oynasida "Yoqtirganlar" bor, AI tahlilga ham yig'ma soni boradi.
- **O'zgargan xatti-harakat:** belgilangan tugma qayta bosilsa, xato chiqmaydi. Panelda saqlash va baholar sonidan admin chiqarib tashlandi.
- **Qarorlar:** ro'yxatga kamida 2 kishi baholagan kontent tushadi. Oldingi "Liked" bosishlar saqlanmagan, hisob deploy'dan boshlanadi. Migratsiya kerak emas.
- **Tekshirildi:** `npm test` (`test/reactions.test.js`), soxta Telegram bilan `/start` oqimi (kino, serial, maydoni yo'q eski user), brauzerda panel.
- **Qoldi:** yo'q, deploy qilingan va egasi botda sinagan.
