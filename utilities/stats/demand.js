import SearchMiss from "#model/SearchMiss.js";
import UserSubmission from "#model/FilmRequest.js";
import { normalizeQuery } from "#utilities/text.js";
import { getPeriod, notAdmin } from "#utilities/stats/period.js";

// Fonda chaqiriladi: xato qidiruvga xalaqit bermasin
export async function recordSearchMiss(userId, query) {
  const key = normalizeQuery(query);
  // Bitta harf yoki uzun matn kino nomi emas
  if (key.length < 2 || String(query).length > 80) {
    return;
  }
  try {
    await SearchMiss.create({ key, query, userId: String(userId) });
  } catch (error) {
    console.error("Topilmagan qidiruvni yozishda xato:", error.message);
  }
}

// So'rovlar va topilmagan qidiruvlarni nomi bo'yicha birlashtiradi
export async function getDemand(days) {
  const { start } = getPeriod(days);
  const [requests, misses] = await Promise.all([
    UserSubmission.find({ timestamp: { $gte: start }, status: null, userId: notAdmin() })
      .sort({ timestamp: -1 })
      .select("userId request timestamp")
      .lean(),
    SearchMiss.find({ createdAt: { $gte: start }, handled: { $ne: true }, userId: notAdmin() })
      .sort({ createdAt: -1 })
      .select("userId query key createdAt")
      .lean(),
  ]);

  const groups = new Map();
  const collect = (key, title, userId, at, kind) => {
    if (!key) {
      return;
    }
    const group = groups.get(key) || { key, title, lastAt: at, all: new Set(), requesters: new Set(), searchers: new Set() };
    group.all.add(userId);
    group[kind].add(userId);
    group.lastAt = at > group.lastAt ? at : group.lastAt;
    groups.set(key, group);
  };
  requests.forEach((doc) => collect(normalizeQuery(doc.request), doc.request, doc.userId, doc.timestamp, "requesters"));
  misses.forEach((doc) => collect(doc.key, doc.query, doc.userId, doc.createdAt, "searchers"));

  return [...groups.values()]
    .map(({ key, title, lastAt, all, requesters, searchers }) => ({
      key,
      title: title.slice(0, 120),
      lastAt,
      users: all.size,
      requests: requesters.size,
      searches: searchers.size,
    }))
    .sort((a, b) => b.users - a.users || b.requests - a.requests || b.lastAt - a.lastAt);
}

// Guruhni yopadi va so'rov yuborganlarning ID'larini qaytaradi
export async function resolveDemand(key, status) {
  const open = await UserSubmission.find({ status: null }).select("userId request").lean();
  const matched = open.filter((doc) => normalizeQuery(doc.request) === key);

  await Promise.all([
    UserSubmission.updateMany(
      { _id: { $in: matched.map((doc) => doc._id) } },
      { $set: { status, handledAt: new Date() } }
    ),
    SearchMiss.updateMany({ key }, { $set: { handled: true } }),
  ]);
  return [...new Set(matched.map((doc) => doc.userId))];
}
