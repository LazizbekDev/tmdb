import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import mongoose from "mongoose";
import { Telegram } from "telegraf";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import Feedback from "#model/Feedback.js";
import User from "#model/User.js";
import { checkAdmin } from "#middleware/auth.js";
import { BLOCKED_USER_REPLY, setUserBlocked } from "#utilities/adminUserSearch.js";
import { isGoneError, removeBlockedUser } from "#utilities/blockedUsers.js";
import { parseScheduleInput } from "#utilities/scheduleParse.js";
import { escapeHtml } from "#utilities/text.js";
import { buildContentReport, searchCatalog } from "#utilities/stats/content.js";
import { getDemand, resolveDemand } from "#utilities/stats/demand.js";
import { buildInsights } from "#utilities/stats/insights.js";
import { buildOverview } from "#utilities/stats/overview.js";
import { buildPeopleReport, findPeople, getPerson } from "#utilities/stats/people.js";
import { parseDays } from "#utilities/stats/period.js";

const PANEL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/admin");
const SEND_DELAY_MS = 50;
const MAX_NOTIFY = 500;

// Foydalanuvchiga ko'rsatiladigan xato
class PanelError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const telegram = () => new Telegram(process.env.BOT_TOKEN);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const respond = (handler) => async (req, res) => {
  try {
    res.json(await handler(req));
  } catch (err) {
    if (err instanceof PanelError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(`Panel xatosi (${req.method} ${req.path}):`, err);
    res.status(500).json({ error: "Serverda xato yuz berdi. Qayta urinib ko'ring." });
  }
};

async function findTitle(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new PanelError(400, "Kontent ID'si noto'g'ri.");
  }
  const title = (await Movie.findById(id)) || (await Series.findById(id));
  if (!title) {
    throw new PanelError(404, "Kontent topilmadi.");
  }
  return title;
}

async function sendToUser(id, html, extra) {
  try {
    await telegram().sendMessage(id, html, { parse_mode: "HTML", ...extra });
    return true;
  } catch (err) {
    if (isGoneError(err)) {
      await removeBlockedUser(id);
    } else {
      console.error(`Userga xabar ketmadi (${id}):`, err.message);
    }
    return false;
  }
}

// So'ragan userlarga kino qo'shilganini bildiradi
async function notifyRequesters(ids, title) {
  const users = await User.find({ telegramId: { $in: ids }, isBlocked: { $ne: true }, captchaVerified: true })
    .select("telegramId")
    .limit(MAX_NOTIFY)
    .lean();
  let sent = 0;
  for (const { telegramId } of users) {
    const ok = await sendToUser(telegramId, `🎬 <b>${escapeHtml(title.name)}</b> is here. You asked for it, enjoy!`, {
      reply_markup: {
        inline_keyboard: [[{ text: "▶️ Watch now", url: `https://t.me/${process.env.BOT_USERNAME}?start=${title._id}` }]],
      },
    });
    sent += ok ? 1 : 0;
    await sleep(SEND_DELAY_MS);
  }
  return sent;
}

const actions = {
  async resolveDemand({ body }) {
    const { key, status, contentId, notify } = body;
    if (!key || !["added", "rejected"].includes(status)) {
      throw new PanelError(400, "So'rov ma'lumoti to'liq emas.");
    }
    const title = status === "added" ? await findTitle(contentId) : null;
    const requesters = await resolveDemand(String(key), status);
    return { sent: title && notify ? await notifyRequesters(requesters, title) : 0, requesters: requesters.length };
  },

  // Postni o'zi yubormaydi, vaqtini belgilaydi: yuborishni har daqiqadagi cron bajaradi
  async schedule({ params, body }) {
    const title = await findTitle(params.id);
    const { action, at } = body;
    let publishAt = null;
    if (action === "now") {
      publishAt = new Date();
    } else if (action === "at") {
      publishAt = parseScheduleInput(at);
      if (!publishAt || publishAt <= new Date()) {
        throw new PanelError(400, "Kelajakdagi vaqtni tanlang.");
      }
    } else if (action !== "cancel") {
      throw new PanelError(400, "Noma'lum amal.");
    }
    const update = { channelPublishAt: publishAt, ...(publishAt && { channelPostedAt: null }) };
    await title.constructor.updateOne({ _id: title._id }, { $set: update });
    return { publishAt };
  },

  async person({ params }) {
    const person = await getPerson(params.id);
    if (!person) {
      throw new PanelError(404, "User topilmadi. U botni bloklab, bazadan o'chgan bo'lishi mumkin.");
    }
    return person;
  },

  async block({ params, body }) {
    if (params.id === String(process.env.ADMIN_ID)) {
      throw new PanelError(400, "Adminni bloklab bo'lmaydi.");
    }
    const user = await setUserBlocked(params.id, body.blocked === true);
    if (!user) {
      throw new PanelError(404, "User topilmadi.");
    }
    if (user.isBlocked) {
      await sendToUser(params.id, BLOCKED_USER_REPLY);
    }
    return { blocked: user.isBlocked };
  },

  async message({ params, body }) {
    const text = String(body.text || "").trim();
    if (!text || text.length > 3000) {
      throw new PanelError(400, "Xabar 1 dan 3000 belgigacha bo'lsin.");
    }
    if (!(await sendToUser(params.id, `💬 <b>Admin Message:</b>\n\n${escapeHtml(text)}`))) {
      throw new PanelError(502, "Xabar yetib bormadi. User botni bloklagan bo'lishi mumkin.");
    }
    await markAnswered(params.id);
    return { sent: true };
  },

  async markAnswered({ params }) {
    await markAnswered(params.id);
    return { done: true };
  },

  async insights({ body }) {
    try {
      return await buildInsights(parseDays(body.days), String(body.question || "").trim().slice(0, 300));
    } catch (err) {
      console.error("AI tahlil xatosi:", err.message);
      throw new PanelError(502, "AI hozir javob bermadi. Birozdan keyin qayta urinib ko'ring.");
    }
  },
};

const markAnswered = (id) =>
  /^\d+$/.test(id) ? Feedback.updateMany({ userId: Number(id), replied: false }, { $set: { replied: true } }) : null;

export default function setupAdminRoutes(app) {
  const api = express.Router();
  api.use(checkAdmin);
  api.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  api.get("/overview", respond((req) => buildOverview(parseDays(req.query.days))));
  api.get("/demand", respond(async (req) => {
    const items = await getDemand(parseDays(req.query.days));
    return { total: items.length, items: items.slice(0, 100) };
  }));
  api.post("/demand/resolve", respond(actions.resolveDemand));
  api.get("/content", respond((req) => buildContentReport(parseDays(req.query.days))));
  api.get("/catalog", respond((req) => searchCatalog(req.query.q)));
  api.post("/content/:id/schedule", respond(actions.schedule));
  api.get("/people", respond((req) => buildPeopleReport(parseDays(req.query.days))));
  api.get("/people/search", respond((req) => findPeople(req.query.q)));
  api.get("/people/:id", respond(actions.person));
  api.post("/people/:id/block", respond(actions.block));
  api.post("/people/:id/message", respond(actions.message));
  api.post("/people/:id/answered", respond(actions.markAnswered));
  api.post("/insights", respond(actions.insights));

  app.use("/admin/api", api);
  // Sahifaning o'zida ma'lumot yo'q, hammasi yuqoridagi yopiq API'dan keladi
  app.use("/admin", express.static(PANEL_DIR));
}
