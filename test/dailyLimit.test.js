import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import User from "#model/User.js";
import { allowContent, getDailyLimit, reserveDailySlot, todayKey } from "#utilities/dailyLimit.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeCtx, fakeTelegramApi } from "./helpers/telegram.js";

const LIMIT = 5;
const range = (count) => Array.from({ length: count }, (_, i) => `content${i}`);

describe("limit hisobi", () => {
  it("har bir hisobga olingan do'st bonus qo'shadi", () => {
    assert.equal(getDailyLimit(0), 5);
    assert.equal(getDailyLimit(3), 8);
  });

  it("kun Toshkent vaqti bilan 00:00 da almashadi", () => {
    assert.equal(todayKey(new Date("2026-08-10T18:59:59Z")), "2026-8-10");
    assert.equal(todayKey(new Date("2026-08-10T19:00:00Z")), "2026-8-11");
  });
});

describe("kunlik limit (baza)", needsMongo, () => {
  let stopMongo;
  let api;
  let nextId = 1000;
  // referral.js inviterni bir soat eslab qoladi, shuning uchun har testda yangi ID
  const createUser = (fields) =>
    User.create({ telegramId: String(nextId++), captchaVerified: true, ...fields });
  const createFriend = (inviter, fields) => createUser({ referredBy: inviter.telegramId, ...fields });
  const usedToday = async (user) => (await User.findById(user._id).lean()).dailyContent;

  before(async () => {
    stopMongo = await startMongo();
    api = await fakeTelegramApi();
    await User.init();
  });
  after(async () => {
    await api?.stop();
    await stopMongo?.();
  });
  beforeEach(() => User.deleteMany({}));

  it("limitgacha beradi, keyin to'xtatadi, ochilganini qayta beradi", async () => {
    const user = await createUser();
    for (const id of range(LIMIT)) {
      assert.equal(await reserveDailySlot(user._id, id, LIMIT), true);
    }
    assert.equal(await reserveDailySlot(user._id, "extra", LIMIT), false);
    assert.equal(await reserveDailySlot(user._id, "content0", LIMIT), true);
    assert.deepEqual(await usedToday(user), range(LIMIT));
  });

  it("bir vaqtda kelgan so'rovlar limitdan oshmaydi", async () => {
    const user = await createUser({ dailyDate: "2026-1-1", dailyContent: ["old"] });
    const results = await Promise.all(range(30).map((id) => reserveDailySlot(user._id, id, LIMIT)));
    assert.equal(results.filter(Boolean).length, LIMIT);
    assert.equal((await usedToday(user)).length, LIMIT);
  });

  it("yangi kunda hisob noldan boshlanadi", async () => {
    const user = await createUser();
    for (const id of range(LIMIT)) {
      await reserveDailySlot(user._id, id, LIMIT, "2026-8-10");
    }
    assert.equal(await reserveDailySlot(user._id, "new", LIMIT, "2026-8-10"), false);
    assert.equal(await reserveDailySlot(user._id, "new", LIMIT, "2026-8-11"), true);
    assert.deepEqual(await usedToday(user), ["new"]);
  });

  it("admin cheklanmaydi va hisobga yozilmaydi", async () => {
    const user = await createUser();
    assert.equal(await allowContent(fakeCtx(), user, "a", true), true);
    assert.equal(await usedToday(user), undefined);
  });

  it("limit tugasa xabar yuboradi, tugmaga ham javob beradi", async () => {
    const user = await createUser({ dailyDate: todayKey(), dailyContent: range(LIMIT) });
    const ctx = fakeCtx({ data: "x" });
    assert.equal(await allowContent(ctx, user, "extra", false), false);
    assert.equal(ctx.callsTo("answerCbQuery").length, 1);
    assert.match(ctx.callsTo("reply")[0][0], /opened <b>5<\/b> titles/);
  });

  it("tasdiqlangan do'st limitni oshiradi", async () => {
    const user = await createUser({ dailyDate: todayKey(), dailyContent: range(LIMIT) });
    const friend = await createFriend(user, { referralConfirmed: true, referralConfirmedAt: new Date() });
    api.statuses.set(friend.telegramId, "member");
    assert.equal(await allowContent(fakeCtx(), user, "extra1", false), true);
    assert.equal(await allowContent(fakeCtx(), user, "extra2", false), false);
  });

  it("kanaldan chiqqan do'st hisobdan chiqadi", async () => {
    const user = await createUser({ dailyDate: todayKey(), dailyContent: range(LIMIT) });
    const friend = await createFriend(user, { referralConfirmed: true, referralConfirmedAt: new Date() });
    api.statuses.set(friend.telegramId, "left");
    assert.equal(await allowContent(fakeCtx(), user, "extra", false), false);
    assert.equal((await User.findById(friend._id).lean()).referralConfirmed, false);
  });

  it("kutilayotgan do'st kanalga qo'shilgan bo'lsa, rad etishdan oldin hisoblanadi", async () => {
    const user = await createUser({ dailyDate: todayKey(), dailyContent: range(LIMIT) });
    const friend = await createFriend(user);
    api.statuses.set(friend.telegramId, "member");
    const ctx = fakeCtx();
    assert.equal(await allowContent(ctx, user, "extra", false), true);
    assert.equal(ctx.callsTo("reply").length, 0);
  });
});
