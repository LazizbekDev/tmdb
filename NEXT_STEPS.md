# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: oxirgi tuzatishlarni ishga tushirish

Epizodlar navbati push qilingan. HTML escape, kirillcha qidiruv va kalit so'zdagi maxsus belgilar tayyor. Egasi bajaradi:

- [ ] Push va deploy.
- [ ] Sinov serialiga 5-10 ta videoni birdaniga yuborib, hammasi tartib bilan qo'shilganini tekshirish.
- [ ] Supportga `a < b & c` deb yozib, adminga yetib kelishini tekshirish.
- [ ] Bir nechta eski kinoni ochib, tavsifda `<b>` yoki `&amp;` kabi belgilar ko'rinmasligini tekshirish.
- [ ] Botda `Дюна` deb qidirib ko'rish: inglizcha nomdagi kino yoki "topilmadi" chiqishi kerak, butun katalog emas.
- [ ] Sayt panelida bitta kino nomini o'zgartirib, yangi nom qidiruvda chiqishini va ko'rishlar soni saqlanganini tekshirish.
- [ ] "➕ New season" orqali sinov serialiga yangi fasl qo'shib, uni user sifatida ochib ko'rish.

## Navbat

1. **Mavjud bo'lmagan sana.** Kanal posti vaqtiga `31.02 18:00` yozilsa, bot 3-martga rejalashtiradi, `2026-13-45` esa xato beradi. `parseScheduleInput` `null` qaytarishi kerak, keyin `test/scheduleParse.test.js` dagi `todo` olib tashlanadi.
2. **Tozalash.** Hech joyda ishlatilmaydigan eski fayllar (`add_new/info.js`, `add_new/teaser.js`, `series/title.js`, `series/teaser.js`), repodagi `.DS_Store` va `.idea`, `example.env` da yo'q `LIMIT`.
3. **Uzun so'rov.** "Send Request" uchun `callback_data` 64 baytdan oshsa (uzun nom), inline qidiruv xato qaytaradi.
4. **`/api/auth/verify` yo'q.** Sayt admin ekanini shu manzildan so'raydi, server esa 404 qaytaradi.
5. **A'zolik so'rovi.** `controllers/start.js` dagi `getChatMember` ni Telegraf mijoziga o'tkazish: xato matni xavfsiz bo'ladi.
6. **"Liked" tugmasi hech narsa saqlamaydi.** Saqlansa, panelda kontent sifatini baholash mumkin bo'ladi.
7. **`startHandler.js` ni bo'lish.** Kino va serial yuborish funksiyalari uzun va bir-birini takrorlaydi.
8. **Teaser pleyeri.** `public/miniapp/index.html` 418 qator, yarmidan ko'pi CSS. Ajratishdan oldin `netlify.toml` ni tuzatish kerak: u hamma faylga `text/html` turini belgilashga mo'ljallangan.
9. **API'da qismga bog'lash xatosi.** `POST /api/movies` da `prevMovie`/`nextMovie` topilmasa kino saqlanadi, lekin javob 500 bo'ladi: qayta yuborilsa nusxa paydo bo'ladi. Ikkalasi birga yuborilsa, faqat `prevMovie` ikki tomonlama bog'lanadi.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
