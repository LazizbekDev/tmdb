// Birinchi import bo'lishi shart. dotenv mavjud qiymatni ustidan yozmaydi, shuning uchun
// biror modul .env ni yuklasa ham testlar haqiqiy token va bazani ko'rmaydi.
Object.assign(process.env, {
  BOT_TOKEN: "1:test",
  BOT_USERNAME: "test_bot",
  CHANNEL_USERNAME: "@test_channel",
  ID: "-100",
  ADMIN_ID: "1",
  DB: "",
  GROQ_API_KEY: "",
  DAILY_LIMIT: "5",
  REFERRAL_BONUS: "1",
  MAX_REFERRALS: "10",
  MAX_REFERRALS_PER_DAY: "3",
});
