import { escapeHtml } from "#utilities/text.js";

const MARK = { critical: "🔴", warning: "🟠", info: "⚪️" };

const line = (label, { current, change }) =>
  `${label}: <b>${current}</b>${change === null ? "" : ` (${change > 0 ? "+" : ""}${change}%)`}`;

// /stat va /admin uchun qisqa xulosa. To'liq ma'lumot panelda.
export function formatBrief({ days, metrics, attention }) {
  const tasks = attention.slice(0, 4).map((item) => `${MARK[item.level]} ${escapeHtml(item.title)}`);
  return [
    `<b>Oxirgi ${days} kun</b> <i>(oldingi ${days} kunga nisbatan)</i>`,
    [line("Faol userlar", metrics.active), line("Ochilgan kontent", metrics.opens), line("Yangi userlar", metrics.joined)].join("\n"),
    tasks.length ? `<b>E'tibor kerak</b>\n${tasks.join("\n")}` : "Hozircha kutayotgan ish yo'q.",
  ].join("\n\n");
}
