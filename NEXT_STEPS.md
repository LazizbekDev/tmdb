# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: qidiruv va admin xabarlarini ishga tushirish

Kod push qilingan. Deploy'dan keyin egasi tekshiradi:

- [ ] Botda `Дюна` deb qidirish: bitta xabar chiqadi, u avval "Searching...", keyin ro'yxat bo'ladi.
- [ ] Shu ro'yxatda "Oldest" yoki "Popular" ni bosish: ro'yxat shu xabarning o'zida almashadi.
- [ ] Oddiy akkauntdan kino ochish va so'rov yuborish: adminga darhol xabar kelmaydi, so'rov panelning "Talab" bo'limida ko'rinadi.
- [ ] 20:00 dan keyin (Toshkent) adminga bitta ovozsiz "Kunlik xulosa" kelishi.
- [ ] Supportga yozilgan xabar adminga avvalgidek darhol kelishi.
- [ ] Vercel'dagi eski `tmdb-vert` loyihasi repodan uzilganini tasdiqlash (`tmdb-miniapp` qoladi).

## Navbat

Avval bot va mini app. Hozircha bo'sh: yangi ishni egasi belgilaydi.

## Keyinroq: sayt

Egasi sayt hozircha muhim emas degan (2026-12-25).

1. **`/api/auth/verify` yo'q.** Sayt admin ekanini shu manzildan so'raydi, server esa 404 qaytaradi.
2. **API'da qismga bog'lash xatosi.** `POST /api/movies` da `prevMovie`/`nextMovie` topilmasa kino saqlanadi, lekin javob 500 bo'ladi: qayta yuborilsa nusxa paydo bo'ladi. Ikkalasi birga yuborilsa, faqat `prevMovie` ikki tomonlama bog'lanadi.
3. **Sayt panelida tekshirish.** Deploy'dan keyin bitta kino nomini o'zgartirib, yangi nom qidiruvda chiqishini va ko'rishlar soni saqlanganini ko'rish.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
