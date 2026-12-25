import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { Telegraf, TelegramError } from "telegraf";
import registerPlayback from "#controllers/callbacks/playback.js";
import registerReactions from "#controllers/callbacks/reactions.js";
import { suggestMovie } from "#controllers/suggestion.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { buildContentReport } from "#utilities/stats/content.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeTelegramApi } from "./helpers/telegram.js";

const USER = 100;

describe("Liked va Not for me", needsMongo, () => {
  let stopMongo;
  let api;
  let bot;
  let movie;
  let keyboard; // Telegram'dagi xabarning joriy tugmalari
  let answers;
  let videos;
  let updateId = 0;

  const methods = {
    answerCallbackQuery: ({ text }) => answers.push(text),
    editMessageReplyMarkup: ({ reply_markup: markup }) => {
      if (JSON.stringify(markup.inline_keyboard) === JSON.stringify(keyboard)) {
        throw new TelegramError({ error_code: 400, description: "Bad Request: message is not modified" });
      }
      keyboard = markup.inline_keyboard;
    },
    editMessageMedia: ({ reply_markup: markup }) => {
      keyboard = markup.inline_keyboard;
    },
    sendVideo: ({ video }) => videos.push(video),
  };

  const press = (data) =>
    bot.handleUpdate({
      update_id: ++updateId,
      callback_query: {
        id: "1",
        from: { id: USER, first_name: "Test" },
        chat_instance: "1",
        data,
        message: { message_id: 1, date: 1, chat: { id: USER, type: "private" }, reply_markup: { inline_keyboard: keyboard } },
      },
    });
  const like = (item = movie) => press(`reaction_liked_${item._id}`);
  const reject = (item = movie) => press(`reaction_not_me_${item._id}`);
  const selected = () => keyboard.flat().filter((button) => button.text.endsWith("✓")).map((button) => button.text);
  const lists = async () => {
    const { likedMovies = [], rejectedMovies, savedMovies } = await User.findOne({ telegramId: String(USER) }).lean();
    return { likedMovies, rejectedMovies, savedMovies };
  };
  const createMovie = (name, fields) => Movie.create({ name, cleanedName: name.toLowerCase(), ...fields });

  before(async () => {
    stopMongo = await startMongo();
    api = fakeTelegramApi({ methods });
    bot = new Telegraf(process.env.BOT_TOKEN);
    bot.botInfo = { id: 1, is_bot: true, username: "test_bot" };
    // Telegraf'ning standart ushlagichi testlar o'tsa ham jarayonni xato kodi bilan tugatadi
    bot.catch((error) => {
      throw error;
    });
    registerReactions(bot);
    registerPlayback(bot);
  });
  after(async () => {
    api?.stop();
    await stopMongo?.();
  });
  beforeEach(async () => {
    await Promise.all([User, Movie, Series].map((Model) => Model.deleteMany({})));
    keyboard = [];
    answers = [];
    videos = [];
    movie = await createMovie("Dune");
    await User.create({ telegramId: String(USER), captchaVerified: true });
  });

  it("Liked saqlanadi, takror bosish xato bermaydi va ikki marta yozilmaydi", async () => {
    await like();
    await like();
    assert.deepEqual((await lists()).likedMovies, [String(movie._id)]);
    assert.deepEqual(selected(), ["👍 Liked ✓"]);
    assert.equal(answers.length, 2);
  });

  it("baho almashsa eskisi o'chadi", async () => {
    const id = String(movie._id);
    await User.updateOne({}, { $set: { savedMovies: [id] } });
    await like();
    assert.deepEqual(await lists(), { likedMovies: [id], rejectedMovies: [], savedMovies: [id] });
    await reject();
    assert.deepEqual(await lists(), { likedMovies: [], rejectedMovies: [id], savedMovies: [] });
    assert.deepEqual(selected(), ["👎 Not for me ✓"]);
    await like();
    assert.deepEqual(await lists(), { likedMovies: [id], rejectedMovies: [], savedMovies: [] });
  });

  it("o'chirilgan kontentga baho yozilmaydi", async () => {
    await Movie.deleteMany({});
    await like();
    assert.deepEqual((await lists()).likedMovies, []);
    assert.deepEqual(answers, ["Content not found."]);
  });

  it("boshqa Telegram xatosi yashirilmaydi", async (t) => {
    t.mock.method(methods, "editMessageReplyMarkup", () => {
      throw new TelegramError({ error_code: 400, description: "Bad Request: message to edit not found" });
    });
    await assert.rejects(like(), /message to edit not found/);
    assert.deepEqual((await lists()).likedMovies, [String(movie._id)]);
  });

  it("serialning boshqa epizodi ochilganda ham baho ko'rinadi", async () => {
    const episodes = [{ episodeNumber: "1", fileId: "a" }, { episodeNumber: "2", fileId: "b" }];
    const series = await Series.create({ name: "Dark", cleanedName: "dark", series: [{ seasonNumber: "1", episodes }] });
    await like(series);
    await press(`ser_${series._id}_1_2`);
    assert.deepEqual(selected(), ["👍 Liked ✓"]);
  });

  it("yoqqan janr ko'p ochilgan boshqa janrlar orasida yo'qolib ketmaydi", async () => {
    // Tavsiya eng kuchli 5 ta janrdan tanlanadi, bu yerda ular 6 ta
    const genres = ["Drama", "Action", "Comedy", "Crime", "Romance"];
    const opened = await Promise.all(genres.map((genre) => createMovie(genre, { keywords: [`#${genre}`] })));
    const liked = await createMovie("Liked", { keywords: ["#Horror"] });
    await createMovie("New Horror", { keywords: ["#Horror"], teaser: "horror", views: 1 });
    await createMovie("Popular", { keywords: ["#Western"], teaser: "western", views: 99 });
    await User.updateOne({}, { $set: { accessedMovies: [...opened, liked].map(({ _id }) => String(_id)) } });

    await like(liked);
    await suggestMovie(bot, String(USER));
    assert.deepEqual(videos, ["horror"]);
  });

  it("panel yoqtirganlarni sanaydi, admin bahosi kirmaydi", async () => {
    const likedMovies = [String(movie._id)];
    await User.create({ telegramId: process.env.ADMIN_ID, likedMovies });
    await like();
    assert.deepEqual((await buildContentReport(30)).liked, []);

    await User.create({ telegramId: "101", likedMovies });
    const { liked } = await buildContentReport(30);
    assert.deepEqual(liked.map(({ name, likes }) => [name, likes]), [["Dune", 2]]);
  });
});
