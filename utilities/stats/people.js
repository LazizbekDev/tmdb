import User from "#model/User.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import AccessLog from "#model/AccessLog.js";
import Feedback from "#model/Feedback.js";
import UserSubmission from "#model/FilmRequest.js";
import { searchUsersForAdmin } from "#utilities/adminUserSearch.js";
import { openInboxFilter } from "#utilities/stats/overview.js";
import { getPeriod } from "#utilities/stats/period.js";

const present = (user) => ({
  id: user.telegramId,
  name: user.firstName || "User",
  username: user.username || "",
  joinedAt: user._id.getTimestamp(),
  verified: user.captchaVerified === true,
  subscribed: Boolean(user.isSubscribed),
  blocked: Boolean(user.isBlocked),
  left: Boolean(user.leftTheBot),
});

const usersById = async (ids) => {
  const users = await User.find({ telegramId: { $in: ids } }).lean();
  return new Map(users.map((user) => [user.telegramId, present(user)]));
};

export async function buildPeopleReport(days) {
  const { start } = getPeriod(days);
  const [messages, inviters, blocked] = await Promise.all([
    Feedback.find(openInboxFilter()).sort({ date: 1 }).limit(100).lean(),
    User.aggregate([
      { $match: { referralConfirmed: true, referralConfirmedAt: { $gte: start } } },
      { $group: { _id: "$referredBy", friends: { $sum: 1 } } },
      { $sort: { friends: -1 } },
      { $limit: 5 },
    ]),
    User.countDocuments({ isBlocked: true }),
  ]);

  const people = await usersById([...messages.map((doc) => String(doc.userId)), ...inviters.map((row) => row._id)]);
  const nameOf = (id, fallback) => people.get(id) || { id, name: fallback || "User", username: "" };

  const inbox = new Map();
  for (const doc of messages) {
    const id = String(doc.userId);
    const thread = inbox.get(id) || { user: nameOf(id, doc.username), messages: [] };
    thread.messages.push({ text: doc.message, date: doc.date });
    inbox.set(id, thread);
  }

  return {
    days,
    blocked,
    inbox: [...inbox.values()],
    inviters: inviters.map((row) => ({ user: nameOf(row._id), friends: row.friends })),
  };
}

export const findPeople = async (query) =>
  (await searchUsersForAdmin(String(query || "").trim().replace(/^@/, ""), 20)).map(present);

export async function getPerson(telegramId) {
  const user = await User.findOne({ telegramId: String(telegramId) }).lean();
  if (!user) {
    return null;
  }

  const [opens, recent, friends, requests] = await Promise.all([
    AccessLog.countDocuments({ userId: user.telegramId }),
    AccessLog.find({ userId: user.telegramId }).sort({ createdAt: -1 }).limit(5).lean(),
    User.countDocuments({ referredBy: user.telegramId, referralConfirmed: true }),
    UserSubmission.find({ userId: user.telegramId }).sort({ timestamp: -1 }).limit(5).select("request timestamp status").lean(),
  ]);

  const ids = recent.map((log) => log.contentId);
  const found = await Promise.all([Movie, Series].map((Model) => Model.find({ _id: { $in: ids } }).select("name").lean()));
  const names = new Map(found.flat().map((doc) => [String(doc._id), doc.name]));

  return {
    ...present(user),
    opens,
    friends,
    saved: user.savedMovies?.length || 0,
    genres: user.favoriteGenres || [],
    recent: recent.map((log) => ({ name: names.get(String(log.contentId)) || "O'chirilgan kontent", date: log.createdAt })),
    requests: requests.map((doc) => ({ text: doc.request, date: doc.timestamp, status: doc.status || "open" })),
  };
}
