import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";
import search from "#controllers/search.js";
import { truncateBytes } from "#utilities/text.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeTelegramApi } from "./helpers/telegram.js";

const bytes = (text) => Buffer.byteLength(text);

describe("truncateBytes", () => {
  it("sig'gan matn o'zgarmaydi", () => {
    assert.equal(truncateBytes("Dune 2", 6), "Dune 2");
    assert.equal(truncateBytes("", 6), "");
  });

  it("butun so'zda to'xtaydi", () => {
    assert.equal(truncateBytes("one two three", 10), "one two");
    assert.equal(truncateBytes("one two three", 7), "one two");
  });

  it("bitta uzun so'zni belgini buzmasdan kesadi", () => {
    assert.equal(truncateBytes("Дюна", 5), "Дю");
    assert.equal(truncateBytes("🎬🎬", 7), "🎬");
  });
});

describe("inline qidiruvda topilmagan nom", needsMongo, () => {
  let stopMongo;
  let api;

  // Groq so'rovi testda xato beradi: AI ishlamay qolgan holat ham shu yerda tekshiriladi
  async function searchMissing(query) {
    const answers = [];
    const log = mock.method(console, "error", () => {});
    await search({
      from: { id: 100, first_name: "Test" },
      inlineQuery: { query },
      answerInlineQuery: async (results) => answers.push(results),
    });
    log.mock.restore();
    assert.equal(answers.length, 1);
    assert.equal(answers[0].length, 1);
    const [result] = answers[0];
    return { result, callback: result.reply_markup.inline_keyboard[0][0].callback_data };
  }

  before(async () => {
    stopMongo = await startMongo();
    api = await fakeTelegramApi();
  });
  after(async () => {
    await api?.stop();
    await stopMongo?.();
  });

  it("qisqa nom tugmaga to'liq yoziladi", async () => {
    assert.equal((await searchMissing("Dune 2")).callback, "request_Dune 2");
    const longest = "a".repeat(56);
    assert.equal((await searchMissing(longest)).callback, `request_${longest}`);
  });

  it("uzun nomda ham tugma va id Telegram chegarasidan oshmaydi", async () => {
    const queries = [
      "a".repeat(57),
      "The Lord of the Rings: The Fellowship of the Ring extended edition",
      "Властелин колец: Братство кольца",
      "🎬".repeat(60),
      "x ".repeat(128),
    ];
    for (const query of queries) {
      const { result, callback } = await searchMissing(query);
      assert.ok(bytes(callback) <= 64, `callback: ${callback}`);
      assert.ok(bytes(result.id) <= 64, `id: ${result.id}`);
      assert.ok(query.startsWith(callback.slice("request_".length)));
      assert.match(callback, /^request_\S/);
      assert.ok(result.title.includes(query), "userga to'liq nom ko'rinadi");
    }
  });
});
