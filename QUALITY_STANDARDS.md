# Sifat standartlari

Yangi va o'zgartirilgan kod uchun majburiy. Eski kod bularning hammasiga hali mos emas: uni faqat vazifa doirasida tuzat.

## 1. Ishonchlilik

- Har bir Promise `await`/`return` qilinadi. Fonda ishlaydigan funksiya xatoni o'zi ushlaydi va yonida sababi yoziladi (namuna: `sendUnlockReaction`).
- Handler xatosi tashqariga chiqmasin: `bot.catch` faqat oxirgi himoya, unda user javobsiz qoladi. `try` handler'ning birinchi qatoridan boshlanadi.
- Xato ushlanganda log yoziladi va user javobsiz qolmaydi. Bo'sh `catch` faqat sababi izohlangan holda.
- Har bir `callback_query` ga `answerCbQuery` bilan bir marta javob beriladi.
- Tashqi so'rov (Groq, Telegram) ishlamay qolsa nima bo'lishi oldindan hal qilinadi.

## 2. Xavfsizlik

- `BOT_TOKEN` va boshqa maxfiy qiymatlar URL, API javobi, log yoki klientga tushmaydi. `initData` ham log qilinmaydi.
- Admin amali serverda tekshiriladi: tugmalar `adminGuard.js` da, buyruqlar va API o'z handler'ida. Yangi joyda `checkIsAdmin` / `isAdminFrom` ishlatiladi, solishtirish qayta yozilmaydi.
- Yangi HTTP endpoint sukut bo'yicha `checkAdmin` bilan yopiq. Ochiq bo'lsa faqat kerakli maydonlar qaytadi, `accessedBy` kabi user ma'lumoti hech qachon.
- `parse_mode: "HTML"` ga tushadigan user, AI va baza matni (`<`, `>`, `&`) escape qilinadi.
- User matni `$regex` ga `cleanText` yoki regex-escape orqali o'tadi. Tozalangandan keyin bo'sh qolsa qidiruv to'xtatiladi: bo'sh regex hamma narsaga mos keladi.
- `callback_data` va deep link qiymatlari tashqi ma'lumot sifatida tekshiriladi.

## 3. Ma'lumotlar bazasi

- Faqat o'qish uchun `.lean()` va `.select()`, ro'yxatlarda `.limit()`.
- Sikl ichida bittalab so'rov o'rniga `$in` yoki `Promise.all`.
- Parallel o'zgarishi mumkin bo'lgan maydon `$set`/`$inc`/`$addToSet` bilan yangilanadi.
- Tez-tez filtrlanadigan maydonga indeks qo'shiladi.
- Yangi maydon eski hujjatlarda yo'qligi hisobga olinadi.
- Ommaviy o'zgartirish skripti sukut bo'yicha faqat ko'rsatadi, `--apply` bilan yozadi (namuna: `cleanup-blocked-users.js`).

## 4. Telegram limitlari

- Ommaviy yuborishda xabarlar orasida kamida 50 ms, 429 da `retry_after` kutiladi.
- Xabar 4096, media caption 1024 belgi, inline javob 50 natija, `callback_data` 64 bayt.

## 5. Kod

- Funksiya bitta ish qiladi. Takror ishlatiladigan mantiq `utilities/` ga chiqadi, uzun matnlar `utilities/messages/` ga.
- 500 qatorga yaqin fayllarga (`actionHandler.js`, `callbackQueryHandler.js`) yangi mantiq emas, faqat chaqiruv qo'shiladi.
- Nomlar inglizcha va tushunarli. Limit va muddatlar nomlangan konstanta yoki env.
- O'lik kod, izohga olingan bloklar va vaqtinchalik `console.log` qoldirilmaydi.
- Yangi paket faqat mavjud vosita yetmasa.

## 6. Commit

`tur: qisqa mazmun` (`feat`, `fix`, `refactor`, `docs`, `chore`). Bitta commit bitta maqsad.

## Tugatishdan oldin

- [ ] `npm run lint` xatosiz.
- [ ] O'zgargan oqim haqiqatan tekshirilgan. Tekshirib bo'lmagan bo'lsa, shu ochiq aytilgan.
- [ ] Kerakli rollar ko'rilgan: yangi user, a'zo bo'lmagan, a'zo, bloklangan, admin.
- [ ] Noto'g'ri kirish, bo'sh natija va tashqi xizmat xatosi ko'rilgan.
- [ ] Session o'zgargan bo'lsa, keyingi qadamda saqlangani tekshirilgan.
- [ ] Diff'da maxfiy qiymat va aloqasiz o'zgarish yo'q.
- [ ] HANDOFF.md va NEXT_STEPS.md yangilangan.

Tekshirish haqiqiy bot yoki bazada emas: alohida test boti va bazasi, yoki soxta `callApi` bilan `bot.handleUpdate(...)`.
