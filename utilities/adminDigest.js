import AccessLog from "#model/AccessLog.js";
import AdminDigest from "#model/AdminDigest.js";
import UserSubmission from "#model/FilmRequest.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import { digestText } from "#utilities/messages/adminMessage.js";
import { adminPanelRow } from "#utilities/publicUrl.js";
import { tashkentParts } from "#utilities/scheduleParse.js";
import { dayKey, notAdmin } from "#utilities/stats/period.js";
import { normalizeQuery } from "#utilities/text.js";

const DIGEST_HOUR = 20; // Toshkent vaqti
const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_CONTENT = 3;

async function collectOpens(range) {
  const match = { createdAt: range, userId: notAdmin() };
  const [total, users, top] = await Promise.all([
    AccessLog.countDocuments(match),
    AccessLog.distinct("userId", match),
    AccessLog.aggregate([
      { $match: match },
      { $group: { _id: "$contentId", opens: { $sum: 1 } } },
      { $sort: { opens: -1, _id: -1 } },
      { $limit: TOP_CONTENT },
    ]),
  ]);

  const byId = { _id: { $in: top.map(({ _id }) => _id) } };
  const found = await Promise.all([Movie, Series].map((Model) => Model.find(byId).select("name").lean()));
  const names = new Map(found.flat().map(({ _id, name }) => [String(_id), name]));
  return {
    total,
    users: users.length,
    // Ochilgandan keyin o'chirilgan kontentning nomi qolmaydi
    top: top.filter(({ _id }) => names.has(String(_id))).map(({ _id, opens }) => ({ name: names.get(String(_id)), opens })),
  };
}

// Bir xil nomni so'raganlar birlashtiriladi, bir userning takror so'rovi bitta hisoblanadi
async function collectRequests(range) {
  const requests = await UserSubmission.find({ timestamp: range, status: null, userId: notAdmin() })
    .select("userId request")
    .lean();
  const groups = new Map();
  for (const { userId, request } of requests) {
    const key = normalizeQuery(request) || request;
    const group = groups.get(key) || { title: request, users: new Set() };
    group.users.add(userId);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ title, users }) => ({ title, users: users.size }))
    .sort((a, b) => b.users - a.users);
}

// Tez-tez chaqiriladi, kuniga bir marta yuboradi. Oxirgi vaqt bazada: server xulosa vaqtida
// qayta ishga tushsa yoki Telegram javob bermasa, u yo'qolmaydi va keyingi chaqiruvda ketadi.
export async function sendAdminDigest(telegram, now = new Date()) {
  if (tashkentParts(now).hour < DIGEST_HOUR) {
    return;
  }
  const last = await AdminDigest.findOne().lean();
  if (last && dayKey(last.sentAt) === dayKey(now)) {
    return;
  }

  const range = { $gt: last?.sentAt || new Date(now.getTime() - DAY_MS), $lte: now };
  const [opens, requests] = await Promise.all([collectOpens(range), collectRequests(range)]);
  if (opens.total || requests.length) {
    await telegram.sendMessage(process.env.ADMIN_ID, digestText({ opens, requests }), {
      parse_mode: "HTML",
      disable_notification: true,
      reply_markup: { inline_keyboard: adminPanelRow() },
    });
  }
  await AdminDigest.updateOne({}, { $set: { sentAt: now } }, { upsert: true });
}
