import User from "#model/User.js";
import ExitLog from "#model/ExitLog.js";

// Faqat aniq "bloklagan / akkaunt o'chirilgan" xatolari; boshqa 403'lar userni o'chirmaydi
export const isGoneError = (error) =>
  error?.code === 403 && /blocked by the user|user is deactivated/i.test(error.description || error.message || "");

// Botni bloklagan userni bazadan o'chiradi.
// Admin bloklagan user o'chirilmaydi, aks holda qayta kirib blokdan qutulib ketardi.
export async function removeBlockedUser(telegramId) {
  const id = String(telegramId);
  const removed = await User.findOneAndDelete({ telegramId: id, isBlocked: { $ne: true } }).select("_id").lean();
  if (!removed) {
    await User.updateOne({ telegramId: id }, { $set: { leftTheBot: true, inActive: true } });
    return false;
  }
  await ExitLog.create({ joinedAt: removed._id.getTimestamp() });
  return true;
}
