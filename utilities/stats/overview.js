import User from "#model/User.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import AccessLog from "#model/AccessLog.js";
import ExitLog from "#model/ExitLog.js";
import Feedback from "#model/Feedback.js";
import { getDemand } from "#utilities/stats/demand.js";
import { TZ, change, dayKey, getPeriod, notAdmin, objectIdAt, percent } from "#utilities/stats/period.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const INBOX_DAYS = 30;

const noTeaser = { $or: [{ teaser: null }, { teaser: "" }] };

export const openInboxFilter = () => ({
  replied: false,
  date: { $gte: new Date(Date.now() - INBOX_DAYS * DAY_MS) },
});

const inRange = (from, to) => ({ $gte: from, $lte: to });

async function activity(period) {
  const rows = await AccessLog.aggregate([
    {
      $match: {
        userId: notAdmin(),
        $or: [
          { createdAt: inRange(period.start, period.end) },
          { createdAt: inRange(period.prevStart, period.prevEnd) },
        ],
      },
    },
    {
      $group: {
        _id: { day: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: TZ } }, user: "$userId" },
        opens: { $sum: 1 },
      },
    },
  ]);

  const users = { current: new Set(), previous: new Set() };
  const byDay = new Map();
  const firstDay = period.dayKeys[0];
  for (const { _id, opens } of rows) {
    (_id.day >= firstDay ? users.current : users.previous).add(_id.user);
    const day = byDay.get(_id.day) || { active: 0, opens: 0 };
    day.active += 1;
    day.opens += opens;
    byDay.set(_id.day, day);
  }
  return { users, byDay };
}

async function growth(period) {
  const [users, exits, firstExit] = await Promise.all([
    User.find({ _id: { $gte: objectIdAt(period.prevStart) }, telegramId: notAdmin() })
      .select("telegramId captchaVerified isSubscribed")
      .lean(),
    ExitLog.find({ $or: [{ joinedAt: { $gte: period.prevStart } }, { leftAt: { $gte: period.start } }] })
      .select("joinedAt leftAt")
      .lean(),
    ExitLog.findOne().sort({ leftAt: 1 }).select("leftAt").lean(),
  ]);

  const joined = users.map((user) => ({ ...user, at: user._id.getTimestamp() }));
  // O'chirilgan userlar ham o'sha kuni qo'shilgan edi
  const joinDates = [...joined.map((user) => user.at), ...exits.map((exit) => exit.joinedAt)];
  const between = (from, to) => joinDates.filter((date) => date >= from && date <= to);

  const byDay = new Map();
  for (const date of [...between(period.prevStart, period.prevEnd), ...between(period.start, period.end)]) {
    const key = dayKey(date);
    byDay.set(key, (byDay.get(key) || 0) + 1);
  }

  return {
    byDay,
    cohort: joined.filter((user) => user.at >= period.start),
    current: between(period.start, period.end).length,
    previous: between(period.prevStart, period.prevEnd).length,
    exits: {
      count: exits.filter((exit) => exit.leftAt >= period.start).length,
      trackedSince: firstExit?.leftAt || null,
    },
  };
}

function metric(period, byDay, pick, current, previous) {
  const read = (key) => pick(byDay.get(key)) || 0;
  return {
    current,
    previous,
    change: change(current, previous),
    series: period.dayKeys.map(read),
    previousSeries: period.prevDayKeys.map(read),
  };
}

// Admin bajarishi mumkin bo'lgan ishlar, muhimligi bo'yicha
function buildAttention({ overduePosts, inbox, demand, captchaWaiting, missingTeaser, lastAdded, active }) {
  const items = [];
  const add = (level, tab, title, detail) => items.push({ level, tab, title, detail });

  if (overduePosts) {
    add("critical", "content", `${overduePosts} ta kanal posti chiqmay qoldi`, "Vaqti o'tgan, lekin yuborilmagan. Bot kanalda adminligini tekshiring.");
  }
  if (inbox.count) {
    const hours = Math.floor((Date.now() - inbox.oldest) / HOUR_MS);
    const wait = hours >= 24 ? `${Math.floor(hours / 24)} kun` : `${hours} soat`;
    add(hours >= 24 ? "critical" : "warning", "people", `${inbox.count} kishi javob kutmoqda`, `Eng eskisi ${wait} oldin yozilgan.`);
  }
  if (active.change !== null && active.change <= -20) {
    add("warning", "content", `Faol userlar ${Math.abs(active.change)}% kamaydi`, `${active.previous} edi, ${active.current} bo'ldi.`);
  }
  const popular = demand.filter((item) => item.users >= 2);
  if (popular.length) {
    add("warning", "demand", `${popular.length} ta kinoni bir necha kishi so'ragan`, `Eng ko'pi: ${popular[0].title}, ${popular[0].users} kishi.`);
  } else if (demand.length) {
    add("info", "demand", `${demand.length} ta ochiq so'rov bor`, "Har birini bittadan odam so'ragan.");
  }
  const idleDays = lastAdded ? Math.floor((Date.now() - lastAdded) / DAY_MS) : null;
  if (idleDays >= 7) {
    add("warning", "content", `${idleDays} kundan beri yangi kontent yo'q`, "Oxirgi film yoki serial shuncha oldin qo'shilgan.");
  }
  if (captchaWaiting) {
    add("info", null, `${captchaWaiting} user captchadan o'tmagan`, "Ular tavsiya va eslatma olmaydi.");
  }
  if (missingTeaser) {
    add("info", "content", `${missingTeaser} ta kontentda teaser yo'q`, "Ular haftalik tavsiyaga chiqmaydi.");
  }
  return items;
}

export async function buildOverview(days) {
  const period = getPeriod(days);
  const notified = { isBlocked: { $ne: true }, inActive: { $ne: true }, notificationsEnabled: { $ne: false } };
  const overdue = { channelPublishAt: { $lte: new Date(Date.now() - 5 * 60 * 1000) }, channelPostedAt: null };
  const newest = (Model) => Model.findOne().sort({ _id: -1 }).select("_id").lean();

  const [
    { users, byDay }, joins, demand, totalUsers, reachable, captchaWaiting,
    movies, series, noTeaserMovies, noTeaserSeries, overdueMovies, overdueSeries,
    inboxUsers, oldestInbox, newestMovie, newestSeries,
  ] = await Promise.all([
    activity(period),
    growth(period),
    getDemand(days),
    User.countDocuments(),
    User.countDocuments({ ...notified, captchaVerified: true }),
    User.countDocuments({ isBlocked: { $ne: true }, captchaVerified: { $ne: true } }),
    Movie.countDocuments(),
    Series.countDocuments(),
    Movie.countDocuments(noTeaser),
    Series.countDocuments(noTeaser),
    Movie.countDocuments(overdue),
    Series.countDocuments(overdue),
    Feedback.distinct("userId", openInboxFilter()),
    Feedback.findOne(openInboxFilter()).sort({ date: 1 }).select("date").lean(),
    newest(Movie),
    newest(Series),
  ]);

  const sum = (keys) => keys.reduce((total, key) => total + (byDay.get(key)?.opens || 0), 0);
  const active = metric(period, byDay, (day) => day?.active, users.current.size, users.previous.size);
  const opens = metric(period, byDay, (day) => day?.opens, sum(period.dayKeys), sum(period.prevDayKeys));
  const joined = metric(period, joins.byDay, (count) => count, joins.current, joins.previous);

  const returned = [...users.previous].filter((id) => users.current.has(id)).length;
  const cohort = joins.cohort;
  const lastAdded = Math.max(...[newestMovie, newestSeries].map((doc) => doc?._id.getTimestamp().getTime() || 0));

  return {
    days,
    generatedAt: new Date(),
    dayKeys: period.dayKeys,
    metrics: { active, opens, joined },
    returning: { returned, base: users.previous.size, rate: percent(returned, users.previous.size) },
    exits: joins.exits,
    cohort: {
      joined: cohort.length,
      verified: cohort.filter((user) => user.captchaVerified === true).length,
      opened: cohort.filter((user) => users.current.has(user.telegramId)).length,
      subscribed: cohort.filter((user) => user.isSubscribed).length,
    },
    totals: { users: totalUsers, reachable, captchaWaiting, movies, series },
    attention: buildAttention({
      overduePosts: overdueMovies + overdueSeries,
      inbox: { count: inboxUsers.length, oldest: oldestInbox?.date },
      demand,
      captchaWaiting,
      missingTeaser: noTeaserMovies + noTeaserSeries,
      lastAdded,
      active,
    }),
  };
}
