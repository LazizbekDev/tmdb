// Groq ishlamagan davrda saqlangan zaxira reaksiyalarni o'chiradi; keyingi ochilishda qayta yaratiladi.
// Ko'rish (hech narsa o'zgarmaydi): node cleanup-fallback-reactions.js
// O'chirish:                         node cleanup-fallback-reactions.js --apply
import dotenv from "dotenv";
import mongoose from "mongoose";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { DEFAULT_FALLBACK, GENRE_FALLBACKS } from "#utilities/aiReaction.js";

dotenv.config();

const fallbacks = [DEFAULT_FALLBACK, ...Object.values(GENRE_FALLBACKS)];
const filter = {
  $or: fallbacks.map(({ intro, body }) => ({ "aiReaction.intro": intro, "aiReaction.body": body })),
};
const apply = process.argv.includes("--apply");

await mongoose.connect(process.env.DB, { autoIndex: false, autoCreate: false });
try {
  for (const Model of [Movie, Series]) {
    if (apply) {
      const { modifiedCount } = await Model.updateMany(filter, { $unset: { aiReaction: 1 } });
      console.log(`${Model.modelName}: ${modifiedCount} ta tozalandi`);
    } else {
      console.log(`${Model.modelName}: ${await Model.countDocuments(filter)} ta zaxira reaksiya topildi`);
    }
  }
} finally {
  await mongoose.disconnect();
}
