import mongoose from "mongoose";

// Botda topilmagan qidiruvlar: katalogga nima yetishmayotganini ko'rsatadi
const searchMissSchema = new mongoose.Schema({
  key: { type: String, required: true, index: true }, // normalizeQuery natijasi, guruhlash uchun
  query: { type: String, required: true },
  userId: { type: String, required: true },
  handled: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, expires: 180 * 24 * 60 * 60 },
});

export default mongoose.model("SearchMiss", searchMissSchema);
