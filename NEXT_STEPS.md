# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: API va ruxsat tekshiruvlarini mustahkamlash

Talablar: [QUALITY_STANDARDS.md](QUALITY_STANDARDS.md), 2-bo'lim. Repo ochiq, shuning uchun aniq ro'yxat bu yerga yozilmaydi: u egasida va Claude'ning lokal xotirasida (`open-security-issues`).

**Tayyor bo'ldi, agar:** ro'yxatdagi har bir band yopilgan va tekshirilgan, admin panel va mini app ishlashda davom etadi, egasi bot tokenini almashtirgan.

## Navbat

1. **Birdaniga yuborilgan epizodlar yo'qoladi.** Bir nechta video bir vaqtda yuborilsa, yangilanishlar parallel ishlanadi va session'lar bir-birini ustidan yozadi (sinovda 3 tadan 1 tasi saqlandi). Hozircha epizodlarni bittalab, javobni kutib yuborish kerak.
2. **HTML escape.** Ism, kino nomi va user xabaridagi `<`, `&` xabar yuborilishini buzadi. Umumiy `escapeHtml` kerak.
3. **Kirillcha qidiruv.** `cleanText` kirill harflarini o'chiradi, bo'sh so'rov butun katalogga mos keladi.
4. **Admin API'da saqlash.** `POST /api/movies` `cleanedName` bermagani uchun validatsiyadan o'tmaydi. `PUT` esa `cleanedName` ni yangilamaydi, yuborilmagan `views` va `accessedBy` ni nolga tushiradi.
5. **Yarim qolgan oqimlar.** "New season" matni feedback bo'lib ketadi (`find_current.js` ulanmagan). Kino so'rovidan keyin `step` tozalanmaydi, keyingi xabarlar ham so'rov bo'lib ketadi.
6. **Testlar.** `node:test` bilan `scheduleParse`, `dailyLimit`, `referral`, captcha.
7. **Tozalash.** Ikki marta ulangan handler'lar, repodagi `.DS_Store` va `.idea`, `example.env` da yo'q `LIMIT`.
8. **Uzun so'rov.** "Send Request" uchun `callback_data` 64 baytdan oshsa (uzun nom), inline qidiruv xato qaytaradi.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
