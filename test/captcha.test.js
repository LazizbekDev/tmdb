import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import User from "#model/User.js";
import {
  CAPTCHA_PREFIX,
  handleCaptchaCallback,
  isUnverified,
  rememberStartPayload,
  sendCaptcha,
} from "#utilities/captcha.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeCtx, fakeTelegramApi } from "./helpers/telegram.js";

const buttonsOf = ([, options]) => options.reply_markup.inline_keyboard.flat();

describe("captcha savoli", () => {
  it("faqat captchaVerified === true o'tgan hisoblanadi", () => {
    assert.equal(isUnverified({ captchaVerified: true }), false);
    for (const user of [null, undefined, {}, { captchaVerified: false }, { captchaVerified: "true" }]) {
      assert.equal(isUnverified(user), true);
    }
  });

  it("4 xil variant chiqadi, to'g'risi ular ichida", async () => {
    // Savol tasodifiy, shuning uchun ko'p marta
    for (let i = 0; i < 50; i++) {
      const ctx = fakeCtx();
      await sendCaptcha(ctx);
      const data = buttonsOf(ctx.callsTo("reply")[0]).map((button) => button.callback_data);
      assert.equal(new Set(data).size, 4);
      assert.ok(data.includes(CAPTCHA_PREFIX + ctx.session.captcha.answer));
    }
  });

  it("/start payload yangi savolda ham saqlanadi", async () => {
    const ctx = fakeCtx();
    rememberStartPayload(ctx, "ref_5");
    await sendCaptcha(ctx);
    await sendCaptcha(ctx);
    assert.equal(ctx.session.captcha.payload, "ref_5");
  });
});

describe("captcha javobi (baza)", needsMongo, () => {
  let stopMongo;
  let api;
  let nextId = 9000;
  let id;

  const press = (data, captcha) => fakeCtx({ id, data: CAPTCHA_PREFIX + data, session: { captcha } });
  const question = (fields) => ({ answer: "🐶", expiresAt: Date.now() + 60_000, attempts: 0, ...fields });
  const createUser = (fields) => User.create({ telegramId: String(id), ...fields });
  const isVerified = async (telegramId = id) =>
    (await User.findOne({ telegramId: String(telegramId) }).lean())?.captchaVerified === true;

  before(async () => {
    stopMongo = await startMongo();
    api = await fakeTelegramApi();
    await User.init();
  });
  after(async () => {
    await api?.stop();
    await stopMongo?.();
  });
  beforeEach(async () => {
    await User.deleteMany({});
    id = nextId++;
  });

  it("noto'g'ri javob: o'tmaydi, urinish sanaladi, yangi savol chiqadi", async () => {
    await createUser();
    const ctx = press("🐱", question({ payload: "movie1" }));
    await handleCaptchaCallback(ctx);
    assert.equal(await isVerified(), false);
    assert.equal(ctx.session.captcha.attempts, 1);
    assert.equal(ctx.session.captcha.payload, "movie1");
    assert.match(ctx.callsTo("reply")[0][0], /Wrong answer/);
    assert.equal(ctx.callsTo("answerCbQuery").length, 1);
  });

  it("muddati o'tgan yoki session'siz to'g'ri javob ham qabul qilinmaydi", async () => {
    await createUser();
    for (const captcha of [question({ expiresAt: Date.now() - 1 }), undefined]) {
      const ctx = press("🐶", captcha);
      await handleCaptchaCallback(ctx);
      assert.equal(await isVerified(), false);
      assert.ok(ctx.session.captcha.expiresAt > Date.now());
      assert.equal(ctx.callsTo("reply").length, 1);
    }
  });

  it("to'g'ri javob: o'tadi va saqlangan havola qaytariladi", async () => {
    await createUser();
    const ctx = press("🐶", question({ payload: "movie1" }));
    await handleCaptchaCallback(ctx);
    assert.equal(await isVerified(), true);
    assert.equal(ctx.session.captcha, undefined);
    assert.equal(buttonsOf(ctx.callsTo("reply")[0])[0].url, "https://t.me/test_bot?start=movie1");
  });

  it("payload bo'lmasa yangi user janr tanlashga o'tadi", async () => {
    await createUser();
    const ctx = press("🐶", question());
    await handleCaptchaCallback(ctx);
    const data = buttonsOf(ctx.callsTo("reply")[0]).map((button) => button.callback_data);
    assert.ok(data.some((item) => item?.startsWith("onboard_")));
  });

  it("taklif faqat captchadan o'tgan kanal a'zosi uchun tasdiqlanadi", async () => {
    for (const [status, expected] of [["member", true], ["left", undefined]]) {
      id = nextId++;
      await createUser({ referredBy: "77" });
      api.statuses.set(String(id), status);

      await handleCaptchaCallback(press("🐱", question()));
      assert.equal((await User.findOne({ telegramId: String(id) }).lean()).referralConfirmed, undefined);

      await handleCaptchaCallback(press("🐶", question()));
      assert.equal((await User.findOne({ telegramId: String(id) }).lean()).referralConfirmed, expected, status);
    }
  });

  it("o'tgan yoki bazada yo'q user uchun hech narsa o'zgarmaydi", async () => {
    const stranger = press("🐶", question());
    await handleCaptchaCallback(stranger);
    assert.equal(await User.countDocuments(), 0);

    await createUser({ captchaVerified: true });
    const verified = press("🐶", question());
    await handleCaptchaCallback(verified);
    for (const ctx of [stranger, verified]) {
      assert.deepEqual(ctx.calls.map((call) => call.name), ["answerCbQuery"]);
    }
  });
});
