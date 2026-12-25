import { api } from "../api.js";
import { card, h } from "../dom.js";
import { ago, dateLabel, dateTime, num } from "../format.js";
import { load } from "../router.js";
import { closeSheet, confirmAction, debounce, openSheet, run, toast } from "../ui.js";

const handle = (user) => (user.username ? `@${user.username}` : `ID ${user.id}`);

function messageForm(id, done) {
  const text = h("textarea", { id: `message-${id}`, maxlength: "3000", placeholder: "Javobingiz", "aria-label": "Javob matni" });
  return h("form", { onsubmit: run(async () => {
    if (!text.value.trim()) { throw new Error("Avval xabar yozing."); }
    await api(`/people/${id}/message`, { text: text.value });
    toast("Xabar yuborildi");
    done();
  }) }, h("div", { class: "quote", style: "padding:0;background:none" }, text), h("div", { class: "buttons" }, h("button", { class: "button main", type: "submit" }, "Yuborish")));
}

const REQUEST_STATUS = { open: "ochiq", added: "qo'shildi", rejected: "rad etildi" };

async function personSheet(id) {
  const user = await api(`/people/${id}`);
  const status = [
    user.blocked && "Bloklangan", user.left && "Botni tark etgan", !user.verified && "Captchadan o'tmagan", user.subscribed && "Kanal a'zosi",
  ].filter(Boolean).join(", ");
  const items = (rows, render) => h("ul", { class: "list" }, rows.map((row) => h("li", { class: "row" }, h("div", {}, ...render(row)))));

  openSheet(user.name,
    h("p", { class: "note" }, `${handle(user)}, ${dateLabel(user.joinedAt)} dan beri${status ? `. ${status}` : ""}`),
    h("dl", { class: "facts" }, [["Ochgan kontenti", user.opens], ["Taklif qilgan do'stlari", user.friends], ["Saqlaganlari", user.saved], ["Janrlari", user.genres.join(", ") || "—"]]
      .map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, typeof value === "number" ? num(value) : value)))),
    user.recent.length > 0 && h("h3", {}, "Oxirgi ochganlari"),
    user.recent.length > 0 && items(user.recent, (row) => [h("b", {}, row.name), h("span", { class: "note" }, dateTime(row.date))]),
    user.requests.length > 0 && h("h3", {}, "So'rovlari"),
    user.requests.length > 0 && items(user.requests, (row) => [h("b", {}, row.text), h("span", { class: "note" }, `${dateLabel(row.date)}, ${REQUEST_STATUS[row.status]}`)]),
    h("h3", {}, "Xabar yozish"),
    messageForm(user.id, closeSheet),
    h("div", { class: "buttons" }, h("button", { class: `button ${user.blocked ? "" : "danger"}`, type: "button", onclick: run(async () => {
      const question = user.blocked ? `${user.name} blokdan chiqarilsinmi?` : `${user.name} bloklansinmi? U botdan foydalana olmaydi va bu haqda xabar oladi.`;
      if (!(await confirmAction(question))) { return; }
      await api(`/people/${user.id}/block`, { blocked: !user.blocked });
      closeSheet();
      toast(user.blocked ? "Blokdan chiqarildi" : "Bloklandi");
      load();
    }) }, user.blocked ? "Blokdan chiqarish" : "Bloklash"))
  );
}

const personRow = (user, note, figure) =>
  h("li", {}, h("button", { class: "row", type: "button", onclick: run(() => personSheet(user.id)) },
    h("div", {}, h("b", {}, user.name), h("span", { class: "note" }, note)),
    figure && h("span", { class: "figure" }, figure),
    h("span", { class: "chevron" })));

export function peopleView(data) {
  const results = h("ul", { class: "list" });
  const search = h("input", { id: "peopleSearch", type: "search", placeholder: "Ism, @username yoki ID", "aria-label": "User qidirish" });
  const find = debounce(async () => {
    if (!search.value.trim()) { return results.replaceChildren(); }
    const users = await api(`/people/search?q=${encodeURIComponent(search.value)}`).catch((error) => { toast(error.message); return []; });
    results.replaceChildren(...(users.length
      ? users.map((user) => personRow(user, [handle(user), user.blocked && "bloklangan", !user.verified && "captcha kutmoqda"].filter(Boolean).join(", ")))
      : [h("li", { class: "row note" }, "Hech kim topilmadi.")]));
  });
  search.addEventListener("input", find);

  const inbox = data.inbox.map(({ user, messages }) => h("li", { class: "thread" },
    h("b", {}, user.name), h("span", { class: "note" }, ` ${handle(user)}, ${ago(messages[0].date)}`),
    messages.map((message) => h("p", { class: "quote" }, message.text)),
    h("details", {}, h("summary", {}, "Javob yozish"), messageForm(user.id, load)),
    h("button", { class: "button", type: "button", onclick: run(async () => {
      await api(`/people/${user.id}/answered`, {});
      toast("Yopildi");
      load();
    }) }, "Javobsiz yopish")));

  return [
    h("div", { class: "columns" },
      card(inbox.length ? `${inbox.length} kishi javob kutmoqda` : "Javobsiz xabar yo'q", "Oxirgi 30 kunda supportga yozganlar.", inbox.length > 0 && h("ul", { class: "list" }, inbox)),
      card("User topish", data.blocked ? `Hozir ${num(data.blocked)} kishi bloklangan.` : null, h("label", { class: "field" }, search), results)
    ),
    data.inviters.length > 0 && card("Eng ko'p do'st olib kelganlar", `Oxirgi ${data.days} kunda tasdiqlangan takliflar.`,
      h("ul", { class: "list" }, data.inviters.map((row) => personRow(row.user, handle(row.user), num(row.friends))))),
  ];
}
