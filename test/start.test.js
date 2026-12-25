import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { Telegraf } from "telegraf";
import { handleStart } from "#controllers/handlers/startHandler.js";
import AccessLog from "#model/AccessLog.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { todayKey } from "#utilities/dailyLimit.js";
import { findSimilarToMovie, findSimilarToSeries } from "#utilities/similarContent.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeTelegramApi } from "./helpers/telegram.js";

describe("/start", needsMongo, () => {
  let stopMongo;
  let api;
  let bot;
  let log;
  let session;
  let videos;
  let texts;
  let updateId = 0;
  // A'zolik keshlanadi, shuning uchun har testda yangi ID
  let id = 30000;

  const methods = {
    sendMessage: ({ chat_id: to, text }) => {
      if (String(to) === String(id)) {
        texts.push(text);
      }
      return { message_id: 1 };
    },
    sendVideo: (payload) => {
      videos.push(payload);
      return { message_id: 2 };
    },
    setMessageReaction: () => true,
  };

  const start = (payload = "") =>
    bot.handleUpdate({
      update_id: ++updateId,
      message: {
        message_id: 1,
        date: 1,
        from: { id, first_name: "Test" },
        chat: { id, type: "private" },
        text: `/start ${payload}`.trim(),
        entities: [{ type: "bot_command", offset: 0, length: 6 }],
      },
    });
  const createUser = (fields) => User.create({ telegramId: String(id), captchaVerified: true, ...fields });
  const currentUser = () => User.findOne({ telegramId: String(id) }).lean();
  const createMovie = (name, fields) =>
    Movie.create({ name, cleanedName: name.toLowerCase(), movieUrl: `file-${name}`, ...fields });
  const createSeries = (seasons) => Series.create({ name: "Dark", cleanedName: "dark", series: seasons });
  const joinChannel = () => api.statuses.set(String(id), "member");

  before(async () => {
    stopMongo = await startMongo();
    api = fakeTelegramApi({ methods });
    // Testda Groq yo'q: fondagi AI izohi zaxira javobga o'tadi va log yozadi
    log = mock.method(console, "error", () => {});
    bot = new Telegraf(process.env.BOT_TOKEN);
    bot.botInfo = { id: 1, is_bot: true, username: "test_bot" };
    bot.catch((error) => {
      throw error;
    });
    bot.use((ctx, next) => {
      ctx.session = session;
      return next();
    });
    bot.start(handleStart);
  });
  after(async () => {
    log?.mock.restore();
    api?.stop();
    await stopMongo?.();
  });
  beforeEach(async () => {
    await Promise.all([User, Movie, Series, AccessLog].map((Model) => Model.deleteMany({})));
    id += 1;
    api.statuses.set(String(id), "left");
    session = { step: "old_step" };
    videos = [];
    texts = [];
  });

  it("yangi user captchadan o'tmaguncha kino olmaydi, havola esda qoladi", async () => {
    const movie = await createMovie("Dune");
    await start(movie._id);
    assert.equal(videos.length, 0);
    assert.match(texts[0], /Human check/);
    assert.equal(session.captcha.payload, String(movie._id));
    assert.equal(session.step, undefined);
    assert.equal((await currentUser()).captchaVerified, false);
  });

  it("taklif faqat yangi userga va mavjud boshqa userdan yoziladi", async () => {
    await User.create({ telegramId: "500" });
    await start("ref_500");
    assert.equal((await currentUser()).referredBy, "500");
    assert.equal(session.captcha.payload, undefined);

    for (const payload of ["ref_404404", () => `ref_${id}`]) {
      id += 1;
      await start(typeof payload === "function" ? payload() : payload);
      assert.equal((await currentUser()).referredBy, undefined);
    }

    id += 1;
    await createUser();
    await start("ref_500");
    assert.equal((await currentUser()).referredBy, undefined);
  });

  it("a'zo bo'lmagan user himoyalangan video oladi, bepul limitdan keyin to'xtatiladi", async () => {
    await createUser();
    const movies = await Promise.all(["A", "B", "C"].map((name) => createMovie(name)));
    for (const movie of movies) {
      await start(movie._id);
    }
    assert.deepEqual(videos.map((item) => [item.video, item.protect_content]), [["file-A", true], ["file-B", true]]);
    assert.match(texts.at(-1), /Membership required/);
    assert.equal((await currentUser()).accessCount, 2);
  });

  it("a'zo kinoni qayta ochsa, ko'rish ikki marta sanalmaydi", async () => {
    joinChannel();
    await createUser();
    const movie = await createMovie("Dune");
    await start(movie._id);
    await start(movie._id);
    assert.deepEqual(videos.map((item) => item.protect_content), [false, false]);
    const { views, accessedBy } = await Movie.findById(movie._id).lean();
    assert.deepEqual({ views, accessedBy }, { views: 1, accessedBy: [String(id)] });
    assert.equal(await AccessLog.countDocuments(), 1);
    const user = await currentUser();
    assert.deepEqual(user.accessedMovies, [String(movie._id)]);
    assert.equal(user.accessCount, 0);
  });

  it("serial eng birinchi fasl va epizoddan ochiladi", async () => {
    joinChannel();
    await createUser();
    const episode = (number) => ({ episodeNumber: String(number), fileId: `e${number}` });
    const series = await createSeries([
      { seasonNumber: "10", episodes: [episode(9)] },
      { seasonNumber: "2", episodes: [episode(3), episode(1)] },
    ]);
    await start(series._id);
    assert.equal(videos[0].video, "e1");
    const [seasons, episodes] = videos[0].reply_markup.inline_keyboard;
    assert.deepEqual(seasons.map(({ text }) => text), ["▪️ S2 ▪️", "S10"]);
    assert.deepEqual(episodes.map(({ text }) => text), ["· 1 ·", "2"]);
  });

  it("epizodsiz serial va noto'g'ri havola tushunarli javob beradi", async () => {
    joinChannel();
    await createUser();
    const series = await createSeries([]);
    for (const payload of [series._id, "f".repeat(24), "notogri"]) {
      await start(payload);
    }
    assert.equal(videos.length, 0);
    assert.match(texts[0], /No episodes found/);
    assert.match(texts[1], /CONTENT NOT FOUND/);
    assert.match(texts[2], /CONTENT NOT FOUND/);
    // Video ololmagan userdan hech narsa yechilmaydi
    assert.equal((await currentUser()).dailyContent, undefined);
    assert.equal((await Series.findById(series._id).lean()).views, 0);
    assert.equal(await AccessLog.countDocuments(), 0);
  });

  it("birinchi fasli bo'sh serial epizodi bor fasldan ochiladi", async () => {
    joinChannel();
    await createUser();
    const series = await createSeries([
      { seasonNumber: "1", episodes: [] },
      { seasonNumber: "2", episodes: [{ episodeNumber: "1", fileId: "s2e1" }] },
    ]);
    await start(series._id);
    assert.deepEqual(videos.map(({ video }) => video), ["s2e1"]);
  });

  it("kunlik limit tugagan bo'lsa kontent ochilmaydi va ko'rish sanalmaydi", async () => {
    joinChannel();
    await createUser({ dailyDate: todayKey(), dailyContent: ["1", "2", "3", "4", "5"] });
    const movie = await createMovie("Dune");
    await start(movie._id);
    assert.equal(videos.length, 0);
    assert.match(texts[0], /Daily limit reached/);
    assert.equal((await Movie.findById(movie._id).lean()).views, 0);
  });

  it("o'xshash kinolar: ko'p umumiy teg birinchi, yetmasa boshqalar bilan to'ladi", async (t) => {
    const movie = await createMovie("Main", { keywords: ["#Drama", "#Crime"] });
    await createMovie("One tag", { keywords: ["#Drama"], views: 99 });
    await createMovie("Two tags", { keywords: ["#Drama", "#Crime"], views: 1 });
    await createMovie("Prefix", { keywords: ["#Dramatic"], views: 500 });
    const names = (await findSimilarToMovie(movie)).map(({ name }) => name);
    assert.deepEqual(names, ["Two tags", "One tag", "Prefix"]);

    // "#Dramatic" "#Drama" bilan boshlanadi, lekin umumiy teg emas: u faqat tasodifiy to'ldirishda chiqadi
    t.mock.method(Movie, "aggregate", async () => []);
    assert.deepEqual((await findSimilarToMovie(movie)).map(({ name }) => name), ["Two tags", "One tag"]);
  });

  it("serial uchun faqat tegi mos kinolar, eng ko'p ochilgani birinchi", async () => {
    await createMovie("Low", { keywords: ["#Drama"], views: 1 });
    await createMovie("High", { keywords: ["#Drama"], views: 9 });
    await createMovie("Other", { keywords: ["#Horror"], views: 99 });
    const names = (await findSimilarToSeries({ _id: null, keywords: ["#Drama"] })).map(({ name }) => name);
    assert.deepEqual(names, ["High", "Low"]);
    assert.deepEqual(await findSimilarToSeries({ _id: null, keywords: [] }), []);
  });
});
