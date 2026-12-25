import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import User from "#model/User.js";
import {
  confirmReferral,
  countCountedReferrals,
  countPendingReferrals,
  countReferrals,
  parseReferrer,
  recheckPendingReferrals,
  referralLink,
  revokeReferral,
  verifyConfirmedReferrals,
} from "#utilities/referral.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeCtx, fakeTelegramApi } from "./helpers/telegram.js";

describe("taklif havolasi", () => {
  it("referralLink dagi payload parseReferrer bilan o'qiladi", () => {
    const payload = new URL(referralLink("123")).searchParams.get("start");
    assert.equal(parseReferrer(payload), "123");
  });

  it("boshqa payload taklif emas", () => {
    for (const payload of [undefined, null, "", "ref_", "ref_abc", "ref_12x", "xref_12", "ref_1 2", "a".repeat(24)]) {
      assert.equal(parseReferrer(payload), null, `"${payload}"`);
    }
  });
});

describe("takliflar (baza)", needsMongo, () => {
  let stopMongo;
  let api;
  let inviter;
  let nextId = 5000;
  const createFriend = (fields) =>
    User.create({ telegramId: String(nextId++), referredBy: inviter, captchaVerified: true, ...fields });
  const confirmedOn = (day) => ({
    referralConfirmed: true,
    referralConfirmedAt: new Date(`2026-08-${day}T12:00:00+05:00`),
  });
  const createMany = (count, fields) => Promise.all(Array.from({ length: count }, () => createFriend(fields)));
  const reload = (user) => User.findById(user._id).lean();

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
    inviter = String(nextId++);
  });

  it("kuniga 3 tadan ortiq do'st limitga qo'shilmaydi", async () => {
    await createMany(5, confirmedOn("10"));
    await createMany(2, confirmedOn("11"));
    assert.equal(await countReferrals(inviter), 7);
    assert.equal(await countCountedReferrals(inviter), 5);
  });

  it("jami 10 tadan ortiq do'st limitga qo'shilmaydi", async () => {
    for (const day of ["10", "11", "12", "13"]) {
      await createMany(3, confirmedOn(day));
    }
    assert.equal(await countCountedReferrals(inviter), 10);
  });

  it("kun chegarasi Toshkent vaqtida", async () => {
    // UTC'da bir kun, Toshkentda ikki kun
    await createMany(3, { referralConfirmed: true, referralConfirmedAt: new Date("2026-08-10T18:30:00Z") });
    await createMany(3, { referralConfirmed: true, referralConfirmedAt: new Date("2026-08-10T19:30:00Z") });
    assert.equal(await countCountedReferrals(inviter), 6);
  });

  it("do'st tasdiqlanadi va inviterga bir marta xabar ketadi", async () => {
    const friend = await createFriend();
    const ctx = fakeCtx();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => confirmReferral(ctx.telegram, friend.telegramId))
    );
    assert.equal(results.filter(Boolean).length, 1);
    assert.deepEqual(ctx.callsTo("sendMessage").map(([to]) => to), [inviter]);
    assert.equal((await reload(friend)).referralConfirmed, true);
  });

  it("captchadan o'tmagan yoki taklifsiz user hisoblanmaydi", async () => {
    const ctx = fakeCtx();
    const users = [
      await createFriend({ captchaVerified: false }),
      await createFriend({ captchaVerified: undefined }),
      await createFriend({ referredBy: undefined }),
    ];
    for (const user of users) {
      assert.equal(await confirmReferral(ctx.telegram, user.telegramId), false);
    }
    assert.equal(ctx.calls.length, 0);
  });

  it("chiqib qayta kirgan do'st birinchi sanasini saqlaydi, xabar takrorlanmaydi", async () => {
    const friend = await createFriend(confirmedOn("10"));
    await revokeReferral(friend.telegramId);
    assert.equal(await countReferrals(inviter), 0);
    assert.equal(await countPendingReferrals(inviter), 1);

    const ctx = fakeCtx();
    assert.equal(await confirmReferral(ctx.telegram, friend.telegramId), true);
    assert.equal(ctx.calls.length, 0);
    assert.deepEqual((await reload(friend)).referralConfirmedAt, friend.referralConfirmedAt);
  });

  it("inviter botni bloklagan bo'lsa ham do'st tasdiqlanadi", async () => {
    const friend = await createFriend();
    const log = mock.method(console, "error", () => {});
    const telegram = { sendMessage: () => Promise.reject(new Error("bot was blocked")) };
    assert.equal(await confirmReferral(telegram, friend.telegramId), true);
    assert.equal(log.mock.callCount(), 1);
    log.mock.restore();
  });

  it("qayta tekshiruv: faqat aniq chiqib ketgan bekor bo'ladi, Telegram xatosi emas", async () => {
    const stayed = await createFriend(confirmedOn("10"));
    const left = await createFriend(confirmedOn("10"));
    const unknown = await createFriend(confirmedOn("10"));
    api.statuses.set(stayed.telegramId, "member");
    api.statuses.set(left.telegramId, "left");

    await verifyConfirmedReferrals(inviter);
    assert.equal((await reload(stayed)).referralConfirmed, true);
    assert.equal((await reload(left)).referralConfirmed, false);
    assert.equal((await reload(unknown)).referralConfirmed, true);

    // Bir soat ichida Telegram'dan qayta so'ralmaydi
    const askedBefore = api.asked.length;
    await verifyConfirmedReferrals(inviter);
    assert.equal(api.asked.length, askedBefore);
  });

  it("kutilayotganlardan faqat kanal a'zolari tasdiqlanadi", async () => {
    const joined = await createFriend();
    const outside = await createFriend();
    const bot = await createFriend({ captchaVerified: false });
    await createFriend(); // Telegram xatosi
    api.statuses.set(joined.telegramId, "member");
    api.statuses.set(outside.telegramId, "left");
    api.statuses.set(bot.telegramId, "member");

    assert.equal(await recheckPendingReferrals(fakeCtx().telegram, inviter), 1);
    assert.equal(await countReferrals(inviter), 1);
    assert.equal(await countPendingReferrals(inviter), 3);
  });
});
