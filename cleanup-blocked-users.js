// Botni bloklagan userlarni topib, bazadan o'chiradi. Xabar yubormaydi ("typing" holati bilan tekshiradi).
// Ko'rish (hech narsa o'chmaydi): node cleanup-blocked-users.js
// O'chirish (qaytarib bo'lmaydi):  node cleanup-blocked-users.js --apply
// To'xtatish: Ctrl+C. --apply qayta ishga tushsa, to'xtagan joyidan davom etadi.
// Boshidan boshlash: .cleanup-progress faylini o'chiring.
import fs from "node:fs";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Telegram } from "telegraf";
import User from "#model/User.js";
import { isGoneError, removeBlockedUser } from "#utilities/blockedUsers.js";

dotenv.config();

const PROGRESS_FILE = ".cleanup-progress";
const BATCH_SIZE = 10;
const BATCH_MS = 500; // sekundiga ko'pi bilan 20 ta so'rov (Telegram limiti ~30)

const apply = process.argv.includes("--apply");
const telegram = new Telegram(process.env.BOT_TOKEN);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stats = { gone: 0, failed: 0 };

async function check(telegramId) {
  try {
    await telegram.sendChatAction(telegramId, "typing");
    // yetib borsa: eskirib qolgan bayroqlarni tiklaymiz, yana tavsiya oladi
    if (apply) {
      await User.updateOne({ telegramId }, { $set: { inActive: false, leftTheBot: false } });
    }
  } catch (error) {
    if (isGoneError(error)) {
      stats.gone++;
      if (apply) {
        await removeBlockedUser(telegramId);
      }
      return;
    }
    const retryAfter = error.parameters?.retry_after;
    if (retryAfter) {
      await sleep(retryAfter * 1000);
      return check(telegramId);
    }
    stats.failed++; // noma'lum xato: userga tegilmaydi
  }
}

const formatTime = (seconds) => `${Math.floor(seconds / 60)} daq ${Math.round(seconds % 60)} son`;

await mongoose.connect(process.env.DB, { autoIndex: false, autoCreate: false });
try {
  const lastId = apply && fs.existsSync(PROGRESS_FILE) ? fs.readFileSync(PROGRESS_FILE, "utf8").trim() : "";
  const users = await User.find({ isBlocked: { $ne: true }, ...(lastId && { _id: { $gt: lastId } }) })
    .sort({ _id: 1 })
    .select("telegramId")
    .lean();

  console.log(`${lastId ? "Davom etilmoqda. " : ""}Tekshiriladi: ${users.length} ta user`);
  const startedAt = Date.now();

  for (let i = 0; i < users.length; i += BATCH_SIZE) {
    const batch = users.slice(i, i + BATCH_SIZE);
    await Promise.all([...batch.map((user) => check(user.telegramId)), sleep(BATCH_MS)]);
    if (apply) {
      fs.writeFileSync(PROGRESS_FILE, String(batch.at(-1)._id));
    }

    const done = i + batch.length;
    const left = users.length - done;
    const eta = ((Date.now() - startedAt) / 1000 / done) * left;
    console.log(
      `${done}/${users.length} | qoldi: ${left} (~${formatTime(eta)}) | bloklagan: ${stats.gone} | aniqlanmadi: ${stats.failed}`
    );
  }

  fs.rmSync(PROGRESS_FILE, { force: true });
  console.log(apply ? `Tayyor. ${stats.gone} ta user o'chirildi` : "Tayyor. Hech narsa o'chirilmadi (--apply bilan o'chiriladi)");
} finally {
  await mongoose.disconnect();
}
