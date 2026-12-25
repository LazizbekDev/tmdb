# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: epizodlar navbatini ishga tushirish

Kod tayyor (`utilities/userQueue.js`). Egasi bajaradi:

- [ ] Commit, push va deploy.
- [ ] Sinov serialiga 5-10 ta videoni birdaniga yuborib, hammasi tartib bilan qo'shilganini tekshirish.

## Navbat

1. **HTML escape.** Ism, kino nomi va user xabaridagi `<`, `&` xabar yuborilishini buzadi. `utilities/text.js` dagi `escapeHtml` ni eski xabarlarda ham ishlatish kerak.
2. **Kirillcha qidiruv.** `cleanText` kirill harflarini o'chiradi, bo'sh so'rov butun katalogga mos keladi.
3. **Admin API'da saqlash.** `POST /api/movies` `cleanedName` bermagani uchun validatsiyadan o'tmaydi. `PUT` esa `cleanedName` ni yangilamaydi, yuborilmagan `views` va `accessedBy` ni nolga tushiradi.
4. **Yarim qolgan oqimlar.** "New season" matni feedback bo'lib ketadi (`find_current.js` ulanmagan).
5. **Testlar.** `node:test` bilan `scheduleParse`, `dailyLimit`, `referral`, captcha.
6. **Tozalash.** Hech joyda ishlatilmaydigan eski fayllar (`add_new/info.js`, `add_new/teaser.js`, `series/title.js`, `series/teaser.js`), repodagi `.DS_Store` va `.idea`, `example.env` da yo'q `LIMIT`.
7. **Uzun so'rov.** "Send Request" uchun `callback_data` 64 baytdan oshsa (uzun nom), inline qidiruv xato qaytaradi.
8. **`/api/auth/verify` yo'q.** Sayt admin ekanini shu manzildan so'raydi, server esa 404 qaytaradi.
9. **A'zolik so'rovi.** `controllers/start.js` dagi `getChatMember` ni Telegraf mijoziga o'tkazish: xato matni xavfsiz bo'ladi.
10. **"Liked" tugmasi hech narsa saqlamaydi.** Saqlansa, panelda kontent sifatini baholash mumkin bo'ladi.
11. **`startHandler.js` ni bo'lish.** Kino va serial yuborish funksiyalari uzun va bir-birini takrorlaydi.
12. **Teaser pleyeri.** `public/miniapp/index.html` 418 qator, yarmidan ko'pi CSS. Ajratishdan oldin `netlify.toml` ni tuzatish kerak: u hamma faylga `text/html` turini belgilashga mo'ljallangan.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
