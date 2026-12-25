# Handoff

Loyihaning joriy holati va sessiyalar jurnali. Keyingi ishlar: [NEXT_STEPS.md](NEXT_STEPS.md).

## Joriy holat

**Yangilangan:** 2026-12-25 · **Branch:** `main` · **Oxirgi commit:** `e2587dc` (captcha), undan keyingilari uchun `git log`

- Oxirgi yirik ishlar: kunlik limit va do'st taklif qilish, botni bloklaganlarni tozalash (16-dekabr), captcha (20-dekabr).
- `npm run lint` toza. Avtomatik test, CI va deploy konfiguratsiyasi repoda yo'q.
- Handler xatosi endi botni to'xtatmaydi. Qolgan ma'lum xatolar: NEXT_STEPS.md.

## Kontekst

- **Captcha eski userlarga ham tegishli.** `captchaVerified` maydoni yo'q user o'tmagan hisoblanadi. Eski userlar botga qaytib captchadan o'tmaguncha haftalik tavsiya va watchlist eslatmasini olmaydi.
- **Ikki xil limit bor.** `LIMIT` (sukut 2): kanalga a'zo bo'lmaganlarning jami bepul ochishi. `DAILY_LIMIT` (sukut 5): kunlik limit, har bir hisobga olingan do'st `REFERRAL_BONUS` qo'shadi. Do'stlar kuniga 3, jami 10 tagacha hisoblanadi.
- **Taklif** do'st captchadan o'tib kanalga qo'shilganda tasdiqlanadi, kanaldan chiqsa bekor bo'ladi. Bot kanalda admin bo'lishi kerak.
- **Tavsiyalar** har kuni 13:00 da tekshiriladi, 7 kunda bir yuboriladi (`cronJobs.js` dagi "har 3 kunda" izohi eskirgan). Watchlist eslatmasi `*/3` kunlarda 15:00 da. Cron'da timezone berilmagan, server vaqti ishlatiladi.
- **Kanal posti** `channelPublishAt` bo'yicha har daqiqada tekshiriladi, yuborilgach `channelPostedAt` yoziladi.
- **Ro'yxat keshi** 1 soat: yangi yoki o'chirilgan kontent ro'yxatda kech aks etadi.
- **`setupHandlers`** (`controllers/handler.js`) handler'larni ikkinchi marta ro'yxatdan o'tkazadi. Amalda `setupActions` dagilari ishlaydi.
- **Boshqaruv paneli** shu serverda, `/admin/` manzilida. Admin `/start`, `/stat`, `/admin` yoki menyu tugmasidan ochadi. Faqat `ADMIN_ID` kira oladi.
- **Tashqi qismlar:** sayt va admin panel `tmdbase.netlify.app` (kodi bu repoda yo'q, hamma so'rovga `telegram-init-data` qo'shadi), mini app `public/miniapp/`, server Render'da.
- **Teaser videolari** server orqali uzatiladi, shuning uchun Render trafigini sarflaydi. Serverda `URL` env to'g'ri bo'lishi shart.

## Sessiyalar

Yangisi tepaga yoziladi. Oxirgi 5 tasi qoladi, muhim kontekst yuqoriga ko'chiriladi.

### 2026-12-25: boshqaruv paneli

- **Qilindi:** mini app panel (Holat, Talab, Kontent, Odamlar) va AI tahlil. Admin `/start` menyusi alohida, user tugmalarisiz. `/stat` va `/admin` qisqa xulosa va panel tugmasini beradi, eski `/stat` hisoboti o'chirildi.
- **Yangi yig'iladigan ma'lumot:** topilmagan qidiruvlar (`SearchMiss`, 180 kun), inline so'rovlar, supportga yozilgan matnlar (`Feedback`), botni tark etganlar (`ExitLog`). Bular deploy kunidan to'plana boshlaydi.
- **Qarorlar:** "Hozir chiqarish" postni o'zi yubormaydi, vaqtini belgilaydi, cron yuboradi: ikki marta chiqib ketmaydi. Inline qidiruv talabga yozilmaydi, chunki har harfda ishlaydi. Admin a'zolik tekshiruvi va onboarding'dan ozod.
- **Shu bilan tuzatildi:** kino so'rovidan keyin `step` tozalanadi.
- **Tekshirildi:** lokal MongoDB va soxta Telegram/Groq bilan 36 ta tekshiruv, raqamlar mustaqil hisob bilan solishtirildi; brauzerda telefon, kompyuter, yorug' va qorong'i ko'rinish.
- **Tekshirilmadi:** haqiqiy Telegram ichida, haqiqiy baza va Groq javobining sifati.
- **Qoldi:** deploy.

### 2026-12-25: API va ruxsat tekshiruvlari

- **Qilindi:** teaserlar o'z serverimiz orqali beriladi (`utilities/teaserFile.js`). Ochiq API javobidan user ma'lumoti olib tashlandi. Admin tugmalari bitta joyda tekshiriladi (`utilities/adminGuard.js`), admin aniqlash bitta funksiyaga yig'ildi (`isAdminFrom`). `middleware/auth.js` da initData 24 soat amal qiladi.
- **Qarorlar:** `/api/movies*` yopilmadi, chunki ochiq sayt ham undan foydalanadi. `movieUrl` ochiq javobda boolean: sayt faqat bor-yo'qligini tekshiradi.
- **Tekshirildi:** lint; soxta Telegram va baza bilan 32 ta tekshiruv (API, teaser va Range, tugmalar), oldingi oqimlar qayta.
- **Tekshirilmadi:** haqiqiy bot, sayt, iOS'da teaser va Story'ga ulashish.
- **Qoldi:** deploy, NEXT_STEPS dagi qo'lda qilinadigan qadamlar.

### 2026-12-25: AI orqali kino qo'shish tuzatildi

- **Qilindi:** `actions.js` da matn va media handler'lari `return` qilinadi, session endi to'liq saqlanadi. Groq so'rovlariga 15 soniya timeout qo'yildi (`groqTimeout`).
- **Qarorlar:** user qidiruvi (`searchAndReply`) ataylab kutilmaydi, sekin AI javobi boshqalarni to'xtatib turmasin. Admin AI bilan kontent qo'shayotganda bot eng ko'pi 15 soniya band bo'lishi mumkin.
- **Tekshirildi:** lint; soxta Telegram, baza va Groq bilan AI/qo'lda kino va serial qo'shish, Groq javob bermagan holat.
- **Tekshirilmadi:** haqiqiy bot va Groq.
- **Qoldi:** deploy.

### 2026-12-25: bot to'xtab qolishi tuzatildi

- **Qilindi:** `bot.js` ga `bot.catch` va `unhandledRejection` himoyasi qo'shildi, ikkalasi ham log yozadi va adminga xabar beradi. Inline xabardagi "Send Request", "Opened content", "Chat" tugmalari tuzatildi. `/start` dagi `startMessage` kutiladigan bo'ldi.
- **Qarorlar:** inline tugmada session userning shaxsiy chatidan olinadi (`sessionKey`), shunda "Chat" bosilgach yozilgan xabar ishlaydi. `actions.js` dagi matn/media handler'lariga tegilmadi: bu joriy vazifa.
- **Tekshirildi:** lint; soxta Telegram API va baza bilan eski kod birinchi tugmada to'xtadi, yangisi hamma holatdan o'tdi.
- **Tekshirilmadi:** haqiqiy bot.
- **Qoldi:** deploy.

### 2026-12-25: loyiha hujjatlari

- **Qilindi:** `CLAUDE.md`, `HANDOFF.md`, `QUALITY_STANDARDS.md`, `NEXT_STEPS.md` yaratildi. Kod o'zgarmadi.
- **Tekshirildi:** lint; bot to'xtashi va AI orqali qo'shish xatolari soxta Telegram API bilan takrorlandi.
- **Tekshirilmadi:** haqiqiy bot va baza ishga tushirilmadi.
- **Qoldi:** NEXT_STEPS dagi joriy vazifa.

<!-- Shablon
### YYYY-MM-DD: mavzu
- **Qilindi:**
- **Qarorlar:** (nega)
- **Tekshirildi / tekshirilmadi:**
- **Qoldi:**
-->
