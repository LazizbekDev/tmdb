# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: oxirgi tuzatishlarni ishga tushirish

Epizodlar navbati push qilingan. HTML escape, kirillcha qidiruv va kalit so'zdagi maxsus belgilar tayyor. Egasi bajaradi:

- [ ] Push va deploy.
- [ ] Sinov serialiga 5-10 ta videoni birdaniga yuborib, hammasi tartib bilan qo'shilganini tekshirish.
- [ ] Supportga `a < b & c` deb yozib, adminga yetib kelishini tekshirish.
- [ ] Bir nechta eski kinoni ochib, tavsifda `<b>` yoki `&amp;` kabi belgilar ko'rinmasligini tekshirish.
- [ ] Botda `Дюна` deb qidirib ko'rish: inglizcha nomdagi kino yoki "topilmadi" chiqishi kerak, butun katalog emas.
- [ ] "➕ New season" orqali sinov serialiga yangi fasl qo'shib, uni user sifatida ochib ko'rish.
- [ ] Istalgan chatda bot orqali katalogda yo'q uzun nomni qidirib, "Send Request" adminga yetib kelishini tekshirish.
- [ ] Kanalga a'zo va a'zo bo'lmagan akkauntdan havola orqali kino va serial ochib ko'rish.
- [ ] Kinoda "Liked" bosib, uni qayta ochganda ✓ turishini va panelda soni ko'rinishini tekshirish.

## Navbat

Avval bot va mini app.

1. **Teaser pleyeri.** `public/miniapp/index.html` 418 qator, yarmidan ko'pi CSS. Ajratishdan oldin `netlify.toml` ni tuzatish kerak: u hamma faylga `text/html` turini belgilashga mo'ljallangan.
2. **Epizodsiz serial.** Ochilganda video kelmaydi, lekin ko'rish va kunlik limitdan bitta joy sanaladi.

## Keyinroq: sayt

Egasi sayt hozircha muhim emas degan (2026-12-25).

1. **`/api/auth/verify` yo'q.** Sayt admin ekanini shu manzildan so'raydi, server esa 404 qaytaradi.
2. **API'da qismga bog'lash xatosi.** `POST /api/movies` da `prevMovie`/`nextMovie` topilmasa kino saqlanadi, lekin javob 500 bo'ladi: qayta yuborilsa nusxa paydo bo'ladi. Ikkalasi birga yuborilsa, faqat `prevMovie` ikki tomonlama bog'lanadi.
3. **Sayt panelida tekshirish.** Deploy'dan keyin bitta kino nomini o'zgartirib, yangi nom qidiruvda chiqishini va ko'rishlar soni saqlanganini ko'rish.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
