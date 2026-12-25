import "./helpers/env.js";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import registerRequests from "#controllers/callbacks/requests.js";
import { textSteps } from "#controllers/steps/supportChat.js";
import AccessLog from "#model/AccessLog.js";
import AdminDigest from "#model/AdminDigest.js";
import UserSubmission from "#model/FilmRequest.js";
import Movie from "#model/MovieModel.js";
import Series from "#model/SeriesModel.js";
import User from "#model/User.js";
import { adminNotifier } from "#utilities/admin_notifier.js";
import { sendAdminDigest } from "#utilities/adminDigest.js";
import { recordMovieAccess } from "#utilities/movieAccess.js";
import { needsMongo, startMongo } from "./helpers/mongo.js";
import { fakeCtx } from "./helpers/telegram.js";

const HOUR_MS = 60 * 60 * 1000;
// Toshkent vaqti bilan 2026-yil 20-dekabr
const at = (time, day = 20) => new Date(`2026-12-${day}T${time}:00+05:00`);

function fakeTelegram() {
  const sent = [];
  return { sent, sendMessage: async (to, text, options) => sent.push({ to, text, options }) };
}

describe("xato xabarlari", () => {
  let log;
  before(() => {
    log = mock.method(console, "error", () => {});
  });
  after(() => log.mock.restore());

  it("bir xil xato soatiga bir marta boradi, keyingisida takrorlar soni bor", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: at("12:00") });
    const telegram = fakeTelegram();
    const fail = (id) => adminNotifier({ telegram }, new Error("same"), null, `callback mlink_${id}`);
    await Promise.all(["a".repeat(24), "b".repeat(24), "c".repeat(24)].map(fail));
    assert.equal(telegram.sent.length, 1);
    t.mock.timers.tick(HOUR_MS);
    await fail("a".repeat(24));
    assert.equal(telegram.sent.length, 2);
    assert.match(telegram.sent[1].text, /yana 2 marta/);
  });

  it("boshqa xato yoki boshqa joy darhol boradi", async () => {
    const telegram = fakeTelegram();
    await adminNotifier({ telegram }, new Error("one"), null, "/start");
    await adminNotifier({ telegram }, new Error("two"), null, "/start");
    await adminNotifier({ telegram }, new Error("one"), null, "/list");
    assert.equal(telegram.sent.length, 3);
  });

  it("yuborib bo'lmagan xabar yuborilgan hisoblanmaydi", async () => {
    const telegram = fakeTelegram();
    const down = { sendMessage: async () => { throw new Error("network"); } };
    await adminNotifier({ telegram: down }, new Error("lost"), null, "/start");
    await adminNotifier({ telegram }, new Error("lost"), null, "/start");
    assert.equal(telegram.sent.length, 1);
  });
});

describe("kunlik xulosa", needsMongo, () => {
  let stopMongo;
  let telegram;

  const request = (userId, title, timestamp = at("15:00")) =>
    UserSubmission.create({ userId, name: "Test", request: title, timestamp });
  const open = (userId, content, createdAt = at("15:00")) =>
    AccessLog.create({ contentType: "Movie", userId, contentId: content._id, createdAt });
  const createMovie = (name) => Movie.create({ name, cleanedName: name.toLowerCase() });

  before(async () => {
    stopMongo = await startMongo();
  });
  after(() => stopMongo?.());
  beforeEach(async () => {
    await Promise.all([AccessLog, AdminDigest, UserSubmission, Movie, Series, User].map((Model) => Model.deleteMany({})));
    telegram = fakeTelegram();
  });

  it("ochish va so'rov bazaga yoziladi, adminga darhol xabar ketmaydi", async () => {
    const handlers = [];
    registerRequests({ action: (trigger, handler) => handlers.push([trigger, handler]) });
    const [trigger, submit] = handlers.find(([item]) => item instanceof RegExp);
    const button = fakeCtx({ data: "request_Dune 3" });
    button.match = "request_Dune 3".match(trigger);
    await submit(button);
    assert.equal(button.callsTo("answerCbQuery").length, 1);

    const typed = fakeCtx({ session: { step: "awaitingRequestName" } });
    await textSteps.awaitingRequestName(typed, "Dune 3");
    assert.equal(typed.session.step, undefined);
    assert.equal(typed.callsTo("reply").length, 1);
    assert.equal(await UserSubmission.countDocuments({ request: "Dune 3" }), 2);

    const user = await User.create({ telegramId: "100", captchaVerified: true });
    assert.equal(await recordMovieAccess({ content: await createMovie("Dune"), user, from: button.from }), true);
    assert.equal(await AccessLog.countDocuments(), 1);
    for (const ctx of [button, typed]) {
      assert.deepEqual(ctx.callsTo("sendMessage"), []);
    }
  });

  it("hammasi bitta ovozsiz xabarda, admin hisobga kirmaydi", async () => {
    const [dune, other] = [await createMovie("Dune <1>"), await createMovie("Other")];
    await Promise.all([
      open("100", dune), open("101", dune), open("100", other), open(process.env.ADMIN_ID, other),
      request("100", "Dark & Co"), request("100", "dark co!"), request("101", "Dark Co"), request("101", "x".repeat(4000)),
      ...["a", "b", "c", "d", "e"].map((title) => request("102", title)),
      request(process.env.ADMIN_ID, "Admin wish"),
    ]);
    await sendAdminDigest(telegram, at("20:00"));

    assert.equal(telegram.sent.length, 1);
    const [{ to, text, options }] = telegram.sent;
    assert.equal(to, process.env.ADMIN_ID);
    assert.equal(options.disable_notification, true);
    assert.match(text, /3 ta, 2 kishi\n▪️ Dune &lt;1&gt;: 2\n▪️ Other: 1/);
    assert.match(text, /so'rovlar:<\/b> 7 ta\n▪️ [^\n]+: 2 kishi/);
    assert.match(text, /va yana 2 ta/);
    assert.doesNotMatch(text, /Admin wish/);
    assert.ok(text.length < 4096);
  });

  it("20:00 dan oldin va yarim tundan keyin yuborilmaydi, kuniga bir marta ketadi", async () => {
    await request("100", "Dark");
    await sendAdminDigest(telegram, at("19:59"));
    await sendAdminDigest(telegram, at("00:05"));
    assert.equal(telegram.sent.length, 0);
    await sendAdminDigest(telegram, at("20:00"));
    await request("100", "Later", at("20:10"));
    await sendAdminDigest(telegram, at("20:15"));
    assert.equal(telegram.sent.length, 1);

    await sendAdminDigest(telegram, at("20:00", 21));
    assert.equal(telegram.sent.length, 2);
    assert.match(telegram.sent[1].text, /Later/);
    assert.doesNotMatch(telegram.sent[1].text, /Dark/);
  });

  it("yangilik bo'lmasa xabar yo'q", async () => {
    await sendAdminDigest(telegram, at("20:00"));
    assert.equal(telegram.sent.length, 0);
  });

  it("yuborishda xato bo'lsa, keyingi safar qayta uriniladi", async () => {
    await request("100", "Dark");
    const down = { sendMessage: async () => { throw new Error("network"); } };
    await assert.rejects(sendAdminDigest(down, at("20:00")), /network/);
    await sendAdminDigest(telegram, at("20:15"));
    assert.equal(telegram.sent.length, 1);
  });
});
