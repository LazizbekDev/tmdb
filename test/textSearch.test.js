import "./helpers/env.js";
import assert from "node:assert/strict";
import http from "node:http";
import https from "node:https";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { Telegraf, TelegramError } from "telegraf";
import { searchAndReply } from "#controllers/textSearch.js";
import Movie from "#model/MovieModel.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeTelegramApi } from "./helpers/telegram.js";

const USER = 100;

describe("chatdagi qidiruv bitta xabar qoldiradi", needsMongo, () => {
  let stopMongo;
  let api;
  let bot;
  let groq;
  let log;
  let suggestions; // null: Groq xato qaytaradi
  let chat; // message_id → userga ko'rinib turgan matn
  let adminMessages;
  let sentCount;
  let updateId = 0;

  const methods = {
    sendMessage: ({ chat_id: to, text }) => {
      if (String(to) !== String(USER)) {
        adminMessages.push(text);
        return { message_id: 999 };
      }
      chat.set(++sentCount, text);
      return { message_id: sentCount };
    },
    editMessageText: ({ message_id: id, text }) => {
      if (!chat.has(id)) {
        throw new TelegramError({ error_code: 400, description: "Bad Request: message to edit not found" });
      }
      chat.set(id, text);
    },
  };

  const search = async (text) => {
    await bot.handleUpdate({
      update_id: ++updateId,
      message: { message_id: 500, date: 1, from: { id: USER, first_name: "Test" }, chat: { id: USER, type: "private" }, text },
    });
    return [...chat.values()];
  };

  before(async () => {
    stopMongo = await startMongo();
    api = fakeTelegramApi({ methods });
    log = mock.method(console, "error", () => {});
    groq = http.createServer((req, res) => {
      res.statusCode = suggestions ? 200 : 500;
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(suggestions) } }] }));
    });
    await new Promise((resolve) => {
      groq.listen(0, "127.0.0.1", resolve);
    });
    // Groq so'rovi lokal serverga buriladi, api.stop() aslini qaytaradi
    https.request = (url, options) => {
      assert.equal(new URL(url).hostname, "api.groq.com");
      return http.request(`http://127.0.0.1:${groq.address().port}`, { ...options, agent: false });
    };
    await Movie.create({ name: "Dune <2021>", cleanedName: "dune2021", keywords: ["#Adventure"] });

    bot = new Telegraf(process.env.BOT_TOKEN);
    bot.botInfo = { id: 1, is_bot: true, username: "test_bot" };
    bot.on("text", (ctx) => {
      ctx.session = {};
      return searchAndReply(ctx, ctx.message.text);
    });
  });
  after(async () => {
    api?.stop();
    log?.mock.restore();
    groq?.close();
    await stopMongo?.();
  });
  beforeEach(() => {
    suggestions = { titles: [], genres: [] };
    chat = new Map();
    adminMessages = [];
    sentCount = 0;
  });

  it("nom katalogda bor: faqat ro'yxat", async () => {
    const [text, ...rest] = await search("dune");
    assert.deepEqual(rest, []);
    assert.match(text, /^<b>Movies:/);
    assert.equal(sentCount, 1);
  });

  it("AI nomni topdi: holat xabari izohli ro'yxatga aylanadi", async () => {
    suggestions.titles = ["Dune 2021"];
    const [text, ...rest] = await search("Дюна");
    assert.deepEqual(rest, []);
    assert.match(text, /^✨ Closest matches:\n\n<b>Movies:/);
    assert.match(text, /Dune &lt;2021&gt;/);
    assert.equal(sentCount, 1);
  });

  it("faqat janr mos keldi", async () => {
    suggestions = { titles: ["Missing"], genres: ["Adventure"] };
    const [text, ...rest] = await search("missing");
    assert.deepEqual(rest, []);
    assert.match(text, /^🎬 We don't have that title yet[^\n]*\n\n<b>Movies:/);
  });

  it("hech narsa topilmasa yoki Groq ishlamasa, holat xabari osilib qolmaydi", async () => {
    for (const answer of [{ titles: [], genres: [] }, null]) {
      suggestions = answer;
      chat.clear();
      const [text, ...rest] = await search("missing");
      assert.deepEqual(rest, []);
      assert.match(text, /^😔 Nothing found/);
    }
  });

  it("user holat xabarini o'chirgan bo'lsa, natija yangi xabarda keladi", async (t) => {
    suggestions.titles = ["Dune 2021"];
    const { editMessageText } = methods;
    t.mock.method(methods, "editMessageText", (payload) => {
      chat.delete(payload.message_id);
      return editMessageText(payload);
    });
    const [text, ...rest] = await search("Дюна");
    assert.deepEqual(rest, []);
    assert.match(text, /^✨ Closest matches/);
  });

  it("kutilmagan xatoda holat xabari xato matniga almashadi, adminga xabar boradi", async (t) => {
    suggestions.titles = ["Dune 2021"];
    t.mock.method(Movie, "exists", () => {
      throw new Error("baza uzildi");
    });
    const [text, ...rest] = await search("Дюна");
    assert.deepEqual(rest, []);
    assert.match(text, /^Something went wrong/);
    assert.equal(adminMessages.length, 1);
  });
});
