# Keyingi qadamlar

Joriy vazifa bitta bo'ladi. Tugagach o'chiriladi, natijasi HANDOFF.md ga yoziladi va navbatdagi birinchi ish joriy bo'ladi.

## Joriy vazifa: AI orqali kino qo'shish oxiriga yetsin

**Muammo.** `controllers/actions.js` da `handleTextInput` va `handleVideoOrDocument` `await` qilinmagan. Session handler tugashini kutmay saqlanadi, AI javobidan keyingi o'zgarishlar yo'qoladi. Natijada vaqt tanlanganda "Saqlash sessiyasi tugagan" chiqadi.

**Qilish kerak**

- [ ] Ikkala chaqiruvni `return` qilish.
- [ ] Groq so'rovlariga timeout qo'yish. Telegraf keyingi yangilanishlarni joriylari tugagach oladi, ya'ni `await` dan keyin sekin AI javobi hamma userni kuttiradi.
- [ ] `utilities/searchState.js` dagi "await qilinmagani uchun" izohini yangilash.

**Tayyor bo'ldi, agar:** AI va qo'lda kino/serial qo'shish vaqt tanlashgacha borib saqlanadi, Groq javob bermasa ham bot boshqa userlarga javob beradi.

## Navbat

1. **API va ruxsat tekshiruvlarini mustahkamlash.** Talablar: QUALITY_STANDARDS.md, 2-bo'lim. Repo ochiq, tafsilot bu yerga yozilmaydi.
2. **HTML escape.** Ism, kino nomi va user xabaridagi `<`, `&` xabar yuborilishini buzadi. Umumiy `escapeHtml` kerak.
3. **Kirillcha qidiruv.** `cleanText` kirill harflarini o'chiradi, bo'sh so'rov butun katalogga mos keladi.
4. **Admin API'da saqlash.** `POST /api/movies` `cleanedName` bermagani uchun validatsiyadan o'tmaydi. `PUT` esa `cleanedName` ni yangilamaydi, yuborilmagan `views` va `accessedBy` ni nolga tushiradi.
5. **Yarim qolgan oqimlar.** "New season" matni feedback bo'lib ketadi (`find_current.js` ulanmagan). Kino so'rovidan keyin `step` tozalanmaydi, keyingi xabarlar ham so'rov bo'lib ketadi.
6. **Testlar.** `node:test` bilan `scheduleParse`, `dailyLimit`, `referral`, captcha.
7. **Tozalash.** Ikki marta ulangan handler'lar, repodagi `.DS_Store` va `.idea`, `example.env` da yo'q `LIMIT`.
8. **Uzun so'rov.** "Send Request" uchun `callback_data` 64 baytdan oshsa (uzun nom), inline qidiruv xato qaytaradi.

## Egasi hal qiladi

- Eski userlarga captchadan o'tish haqida bir martalik xabar yuborilsinmi? Hozir ular qaytmaguncha tavsiya olmaydi.
