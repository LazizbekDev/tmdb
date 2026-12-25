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
- [ ] Istalgan chatda bot orqali katalogda yo'q uzun nomni qidirib, "Send Request" adminga yetib kelishini tekshirish.

## Navbat

1. **`/api/auth/verify` yo'q.** Sayt admin ekanini shu manzildan so'raydi, server esa 404 qaytaradi.
2. **A'zolik so'rovi.** `controllers/start.js` dagi `getChatMember` ni Telegraf mijoziga o'tkazish: xato matni xavfsiz bo'ladi.
3. **"Liked" tugmasi hech narsa saqlamaydi.** Saqlansa, panelda kontent sifatini baholash mumkin bo'ladi.
4. **`startHandler.js` ni bo'lish.** Kino va serial yuborish funksiyalari uzun va bir-birini takrorlaydi.
5. **Teaser pleyeri.** `public/miniapp/index.html` 418 qator, yarmidan ko'pi CSS. Ajratishdan oldin `netlify.toml` ni tuzatish kerak: u hamma faylga `text/html` turini belgilashga mo'ljallangan.
6. **API'da qismga bog'lash xatosi.** `POST /api/movies` da `prevMovie`/`nextMovie` topilmasa kino saqlanadi, lekin javob 500 bo'ladi: qayta yuborilsa nusxa paydo bo'ladi. Ikkalasi birga yuborilsa, faqat `prevMovie` ikki tomonlama bog'lanadi.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
