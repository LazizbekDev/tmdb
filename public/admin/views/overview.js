import { api } from "../api.js";
import { bars, dataTable, delta, lineChart } from "../charts.js";
import { card, empty, h, s } from "../dom.js";
import { dateLabel, dateTime, num } from "../format.js";
import { openTab, state } from "../router.js";
import { run } from "../ui.js";

const METRICS = {
  active: { label: "Faol userlar", up: "Faol userlar ko'paydi", down: "Faol userlar kamaydi", flat: "Faollik o'zgarmadi" },
  opens: { label: "Ochishlar", up: "Kontent ko'proq ochilyapti", down: "Kontent kamroq ochilyapti", flat: "Ochishlar soni o'zgarmadi" },
  joined: { label: "Yangi userlar", up: "Yangi userlar ko'paydi", down: "Yangi userlar kamaydi", flat: "Yangi userlar soni o'zgarmadi" },
};

function headline(key, { current, change }) {
  if (change === null) {
    return `${METRICS[key].label}: ${num(current)}. Oldingi davrda taqqoslash uchun ma'lumot kam`;
  }
  // Kichik tebranish trend emas
  return Math.abs(change) < 5 ? METRICS[key].flat : METRICS[key][change > 0 ? "up" : "down"];
}

const ICONS = {
  critical: "M12 3 22 20H2zM12 10v4M12 17v.2",
  warning: "M12 3a9 9 0 100 18 9 9 0 000-18M12 8v5M12 16v.2",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18M12 11v5M12 8v.2",
};
const LEVELS = { critical: "Shoshilinch", warning: "Muhim", info: "Ma'lumot" };

function attentionCard(items) {
  if (!items.length) {
    return card("Kutayotgan ish yo'q", "Javobsiz xabar, ochiq so'rov yoki chiqmay qolgan post topilmadi.");
  }
  return card("Qaroringizni kutmoqda", null,
    h("ul", { class: "list" }, items.map((item) => {
      const icon = s("svg", { class: `mark ${item.level}`, viewBox: "0 0 24 24", role: "img", "aria-label": LEVELS[item.level], fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      icon.append(s("path", { d: ICONS[item.level] }));
      const body = [icon, h("div", {}, h("b", {}, item.title), h("span", { class: "note" }, item.detail))];
      return h("li", {}, item.tab
        ? h("button", { class: "row", type: "button", onclick: () => openTab(item.tab) }, body, h("span", { class: "chevron" }))
        : h("div", { class: "row" }, body));
    }))
  );
}

const IMPACT = { high: "Ta'siri katta", medium: "Ta'siri o'rtacha", low: "Ta'siri kichik" };

function aiCard() {
  const output = h("div", { class: "answer" });
  const input = h("input", { id: "question", name: "question", maxlength: "300", placeholder: "Masalan: qaysi janrdan kino qo'shay?", "aria-label": "AI uchun savol" });
  const analyse = (question) => run(async () => {
    output.replaceChildren(h("p", { class: "note" }, "Ma'lumotlar tahlil qilinyapti, bir daqiqagacha davom etishi mumkin…"));
    try {
      const result = await api("/insights", { days: state.days, question: question() });
      output.replaceChildren(
        h("p", {}, result.summary),
        h("ol", {}, result.decisions.map((item) =>
          h("li", {}, h("b", {}, item.title), h("p", { class: "note" }, item.reason), h("span", { class: "impact" }, IMPACT[item.impact])))),
        result.caveat && h("p", { class: "note" }, `Cheklov: ${result.caveat}`),
        h("p", { class: "note" }, `${dateTime(result.generatedAt)} holatiga ko'ra. AI xato qilishi mumkin, qarordan oldin raqamni tekshiring.`)
      );
    } catch (error) {
      output.replaceChildren(h("p", { class: "note" }, error.message));
    }
  });
  return card("AI tahlil", "Yig'ma raqamlarni o'rganib, nima qilishni taklif qiladi. User ismi, ID'si va xabarlari yuborilmaydi.",
    h("div", { class: "buttons" }, h("button", { class: "button main", type: "button", onclick: analyse(() => "") }, "Tahlil qilish")),
    h("form", { class: "ask", onsubmit: analyse(() => input.value.trim()) }, input, h("button", { class: "button", type: "submit" }, "So'rash")),
    output
  );
}

export function overviewView(data) {
  const hero = h("section", { class: "card hero" });
  const drawHero = () => {
    const metric = data.metrics[state.metric];
    hero.replaceChildren(
      h("h2", {}, headline(state.metric, metric)),
      h("div", { class: "metrics" }, Object.entries(METRICS).map(([key, { label }]) =>
        h("button", { type: "button", "aria-pressed": String(key === state.metric), onclick: () => { state.metric = key; drawHero(); } },
          h("span", {}, label), h("strong", {}, num(data.metrics[key].current)), delta(data.metrics[key].change)))),
      lineChart(metric, data.dayKeys, METRICS[state.metric].label),
      h("div", { class: "legend" }, h("span", {}, h("i"), `Oxirgi ${data.days} kun`), h("span", { class: "prev" }, h("i"), `Undan oldingi ${data.days} kun`)),
      dataTable(metric, data.dayKeys)
    );
  };
  drawHero();

  const { cohort, returning, totals, exits } = data;
  const share = (value) => `${cohort.joined ? Math.round((value / cohort.joined) * 100) : 0}%`;
  const path = cohort.joined
    ? bars([
        { label: "Botga kirgan", value: cohort.joined },
        { label: "Captchadan o'tgan", value: cohort.verified, note: share(cohort.verified) },
        { label: "Kamida bitta kontent ochgan", value: cohort.opened, note: share(cohort.opened) },
        { label: "Kanalga qo'shilgan", value: cohort.subscribed, note: share(cohort.subscribed) },
      ])
    : empty("Bu davrda yangi user kelmagan.");

  return [
    hero,
    h("div", { class: "columns" }, attentionCard(data.attention), aiCard()),
    h("div", { class: "columns" },
      card("Yangi userlar qayergacha yetdi", `Oxirgi ${data.days} kunda kelganlar. Captcha 20-dekabr 2026 da qo'shilgan.`, path),
      card("Auditoriya", null, h("dl", { class: "facts" },
        [
          ["Qaytganlar", returning.base ? `${returning.rate}%` : "—", returning.base ? `oldingi davrdagi ${num(returning.base)} faol userdan ${num(returning.returned)} tasi` : "oldingi davrda faol user yo'q"],
          ["Xabar oladiganlar", num(totals.reachable), `jami ${num(totals.users)} userdan`],
          ["Captcha kutayotganlar", num(totals.captchaWaiting), "tavsiya va eslatma olmaydi"],
          ["Botni tark etganlar", exits.trackedSince ? num(exits.count) : "—", exits.trackedSince ? `${dateLabel(exits.trackedSince)} dan hisoblanadi` : "hali qayd etilmagan"],
        ].map(([term, value, note]) => h("div", {}, h("dt", {}, term), h("dd", {}, value, h("span", { class: "note" }, note))))
      ))
    ),
    h("p", { class: "note" }, "Ochish deganda user kontentni birinchi marta ochgani hisoblanadi, qayta ko'rish kirmaydi. Adminning o'zi hisobga olinmaydi."),
  ];
}
