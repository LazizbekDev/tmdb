const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const TABS = { overview: "Holat", demand: "Talab", content: "Kontent", people: "Odamlar" };
const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const TZ = "Asia/Tashkent";

const state = { tab: "overview", days: 30, metric: "active", request: 0 };

/* ---------- Yordamchilar ---------- */

// Element yaratadi. Matn doim textContent orqali kiradi: nomlar va xabarlar HTML bo'lib ishlamaydi.
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith("on")) {
      node.addEventListener(name.slice(2), value);
    } else if (name === "class") {
      node.className = value;
    } else if (name in node && typeof value !== "string") {
      node[name] = value;
    } else {
      node.setAttribute(name, value);
    }
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function s(tag, attrs = {}, text = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, value));
  node.textContent = text;
  return node;
}

const num = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const dayLabel = (key) => `${Number(key.slice(8))}-${MONTHS[Number(key.slice(5, 7)) - 1]}`;
const localDay = (value) => new Date(value).toLocaleDateString("en-CA", { timeZone: TZ });
const localTime = (value) => new Date(value).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dateTime = (value) => `${dayLabel(localDay(value))}, ${localTime(value)}`;
const dateLabel = (value) => `${dayLabel(localDay(value))} ${localDay(value).slice(0, 4)}`;

function ago(value) {
  const hours = Math.floor((Date.now() - new Date(value)) / 3600000);
  if (hours < 1) { return "hozirgina"; }
  return hours < 24 ? `${hours} soat oldin` : `${Math.floor(hours / 24)} kun oldin`;
}

async function api(path, body) {
  const response = await fetch(`api${path}`, {
    method: body ? "POST" : "GET",
    headers: { "telegram-init-data": tg?.initData || "", ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Server javob bermadi. Qayta urinib ko'ring.");
  }
  return data;
}

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3500);
}

const confirmAction = (text) =>
  new Promise((resolve) => {
    if (tg?.initData && tg.isVersionAtLeast?.("6.2")) {
      tg.showConfirm(text, resolve);
    } else {
      resolve(window.confirm(text));
    }
  });

// Tugma bosilganda: takror bosishni to'xtatadi, xatoni ko'rsatadi
const run = (work) => async (event) => {
  event?.preventDefault?.();
  const button = event?.submitter || event?.currentTarget;
  if (button) { button.disabled = true; }
  try {
    await work(event);
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) { button.disabled = false; }
  }
};

const card = (title, note, ...children) =>
  h("section", { class: "card" }, h("h2", {}, title), note && h("p", { class: "note" }, note), ...children);
const empty = (text) => h("p", { class: "empty" }, text);

function delta(change, upIsGood = true) {
  if (change === null || change === undefined) {
    return h("span", { class: "delta" }, "taqqoslash yo'q");
  }
  if (change === 0) {
    return h("span", { class: "delta" }, "o'zgarmadi");
  }
  const good = change > 0 === upIsGood;
  return h("span", { class: `delta ${good ? "up" : "down"}` }, `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`);
}

/* ---------- Grafik ---------- */

function niceMax(value) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  const top = [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= value);
  return Math.max(top, 4);
}

function lineChart(metric, dayKeys, label) {
  const svg = s("svg", { role: "img", tabindex: "0", "aria-label": `${label}, kunlar bo'yicha. Aniq raqamlar jadvalda.` });
  const tip = h("div", { class: "tip", hidden: true });
  const box = h("div", { class: "chart" }, svg, tip);
  const { series, previousSeries } = metric;
  let index = series.length - 1;
  let move = () => {};

  const draw = () => {
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (!width) { return; }
    const max = niceMax(Math.max(...series, ...previousSeries));
    const left = 12 + String(num(max)).length * 7;
    const [right, top, bottom] = [width - 8, 10, height - 24];
    const x = (i) => left + (i * (right - left)) / Math.max(series.length - 1, 1);
    const y = (value) => bottom - (value / max) * (bottom - top);
    const line = (values) => values.map((value, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join("");

    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren();
    for (const tick of [0, max / 2, max]) {
      svg.append(
        s("line", { class: "grid", x1: left, x2: right, y1: y(tick), y2: y(tick) }),
        s("text", { x: left - 6, y: y(tick) + 4, "text-anchor": "end" }, num(tick))
      );
    }
    [[0, "start"], [Math.floor((series.length - 1) / 2), "middle"], [series.length - 1, "end"]].forEach(([i, anchor]) =>
      svg.append(s("text", { x: x(i), y: height - 5, "text-anchor": anchor }, dayLabel(dayKeys[i])))
    );
    svg.append(
      s("path", { class: "wash", d: `${line(series)}L${right} ${bottom}L${left} ${bottom}Z` }),
      s("path", { class: "previous", d: line(previousSeries) }),
      s("path", { class: "current", d: line(series) })
    );
    const cross = s("line", { class: "cross", y1: top, y2: bottom, visibility: "hidden" });
    const dot = s("circle", { class: "dot", r: 5, cx: x(series.length - 1), cy: y(series.at(-1)) });
    svg.append(cross, dot);

    move = (next) => {
      index = Math.min(Math.max(next, 0), series.length - 1);
      cross.setAttribute("x1", x(index));
      cross.setAttribute("x2", x(index));
      cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", x(index));
      dot.setAttribute("cy", y(series[index]));
      tip.replaceChildren(h("b", {}, num(series[index])), ` · ${dayLabel(dayKeys[index])}`, h("br"), `oldin: ${num(previousSeries[index])}`);
      tip.hidden = false;
      tip.style.left = `${Math.min(Math.max(x(index) - tip.offsetWidth / 2, 0), width - tip.offsetWidth)}px`;
    };
    svg.onpointermove = svg.onpointerdown = (event) =>
      move(Math.round(((event.clientX - svg.getBoundingClientRect().left - left) / (right - left)) * (series.length - 1)));
    svg.onpointerleave = svg.onblur = () => {
      tip.hidden = true;
      cross.setAttribute("visibility", "hidden");
      dot.setAttribute("cx", x(series.length - 1));
      dot.setAttribute("cy", y(series.at(-1)));
    };
  };

  svg.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });
  new ResizeObserver(draw).observe(svg);
  return box;
}

const dataTable = (metric, dayKeys) =>
  h("details", {}, h("summary", {}, "Jadval ko'rinishi"),
    h("div", { class: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Kun"), h("th", {}, "Hozir"), h("th", {}, "Oldingi davr"))),
      h("tbody", {}, dayKeys.map((key, i) =>
        h("tr", {}, h("td", {}, dayLabel(key)), h("td", {}, num(metric.series[i])), h("td", {}, num(metric.previousSeries[i])))
      ).reverse())
    ))
  );

const bars = (rows) => {
  const max = Math.max(...rows.map((row) => row.value), 1);
  return h("ul", { class: "bars" }, rows.map((row) =>
    h("li", {},
      h("div", {}, h("span", {}, row.label), h("span", {}, h("b", {}, row.text ?? num(row.value)), row.note && h("span", { class: "note" }, ` ${row.note}`))),
      h("div", { class: "track" }, row.value > 0 && h("i", { style: `width:${(row.value / max) * 100}%` }))
    )
  ));
};

/* ---------- Holat ---------- */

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
        ? h("button", { class: "row", type: "button", onclick: () => open(item.tab) }, body, h("span", { class: "chevron" }))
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

function overviewView(data) {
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

/* ---------- Talab ---------- */

function demandSource({ requests, searches }) {
  return [requests && `${requests} kishi so'rov yuborgan`, searches && `${searches} kishi qidirib topmagan`].filter(Boolean).join(", ");
}

function demandSheet(item) {
  let chosen = null;
  const notify = h("input", { type: "checkbox", id: "notify", checked: true });
  const results = h("ul", { class: "list" });
  const save = h("button", { class: "button main", type: "button", disabled: true, onclick: run(async () => {
    const { sent } = await api("/demand/resolve", { key: item.key, status: "added", contentId: chosen.id, notify: notify.checked });
    closeSheet();
    toast(notify.checked && item.requests ? `So'rov yopildi, ${sent} kishiga xabar ketdi` : "So'rov yopildi");
    load();
  }) }, "Avval kontentni tanlang");
  const search = h("input", { id: "catalogSearch", type: "search", placeholder: "Katalogdagi nomi", value: item.title });
  const find = debounce(async () => {
    const found = await api(`/catalog?q=${encodeURIComponent(search.value)}`).catch(() => []);
    results.replaceChildren(...(found.length ? found.map((title) => h("li", {}, h("button", { class: "row", type: "button", onclick: () => {
      chosen = title;
      save.disabled = false;
      save.textContent = `"${title.name}" bilan yopish`;
    } }, h("div", {}, h("b", {}, title.name), h("span", { class: "note" }, title.type === "movie" ? "Film" : "Serial"))))) : [h("li", { class: "row note" }, "Katalogda topilmadi. Avval botda qo'shing, keyin shu yerda yoping.")]));
  });
  search.addEventListener("input", find);

  openSheet(item.title,
    h("p", { class: "note" }, `${demandSource(item)}. Oxirgisi ${ago(item.lastAt)}.`),
    h("h3", {}, "Kontent qo'shildimi?"),
    h("label", { class: "field" }, "Katalogdan toping", search),
    results,
    item.requests > 0 && h("label", { class: "check" }, notify, `So'rov yuborgan ${item.requests} kishiga xabar berish`),
    h("div", { class: "buttons" }, save,
      h("button", { class: "button danger", type: "button", onclick: run(async () => {
        if (!(await confirmAction(`"${item.title}" qo'shilmaydi deb yopilsinmi? Userlarga xabar ketmaydi.`))) { return; }
        await api("/demand/resolve", { key: item.key, status: "rejected" });
        closeSheet();
        toast("So'rov rad etildi");
        load();
      }) }, "Qo'shilmaydi"))
  );
  find();
}

function demandView({ total, items }) {
  if (!items.length) {
    return [card("Ochiq so'rov yo'q", `Oxirgi ${state.days} kunda hech kim yo'q kontentni so'ramagan yoki qidirmagan.`)];
  }
  const repeated = items.filter((item) => item.users >= 2).length;
  return [
    card(repeated ? `${repeated} ta nomni bir necha kishi kutmoqda` : `${total} ta nom so'ralgan`,
      "Nechta odam kutayotgani bo'yicha tartiblangan. Yopish uchun ustiga bosing.",
      h("ul", { class: "list" }, items.map((item) => h("li", {}, h("button", { class: "row", type: "button", onclick: () => demandSheet(item) },
        h("div", {}, h("b", {}, item.title), h("span", { class: "note" }, `${demandSource(item)}, ${ago(item.lastAt)}`)),
        h("span", { class: "figure" }, num(item.users), h("span", { class: "note" }, " kishi")),
        h("span", { class: "chevron" })))))
    ),
    total > items.length && h("p", { class: "note" }, `Jami ${total} ta, eng ko'p so'ralgan ${items.length} tasi ko'rsatildi.`),
    h("p", { class: "note" }, "Botga yozib topilmagan nomlar ham hisobga olinadi. Inline qidiruv kirmaydi, u har bir harfda ishlaydi."),
  ];
}

/* ---------- Kontent ---------- */

const KIND = { movie: "Film", series: "Serial" };

function titleSheet(title) {
  const when = h("input", { id: "publishAt", type: "datetime-local" });
  const schedule = (body, message, question) => run(async () => {
    if (question && !(await confirmAction(question))) { return; }
    await api(`/content/${title.id}/schedule`, body());
    closeSheet();
    toast(message);
    load();
  });
  const waiting = title.publishAt && !title.postedAt;

  openSheet(title.name,
    h("p", { class: "note" }, `${KIND[title.type]}, ${dateLabel(title.addedAt)} da qo'shilgan`),
    h("dl", { class: "facts" }, [
      [`Ochilgan, ${state.days} kun`, title.opens], ["Jami ochilgan", title.views],
      ["Saqlab qo'yganlar", title.saves], ["\"Menga emas\" deganlar", title.rejects],
    ].map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, num(value))))),
    !title.hasTeaser && h("p", { class: "note" }, "Teaser yo'q: haftalik tavsiyaga chiqmaydi, kanalga asosiy video yuboriladi."),
    h("h3", {}, waiting ? `Kanalga chiqadi: ${dateTime(title.publishAt)}` : title.postedAt ? `Kanalga chiqqan: ${dateTime(title.postedAt)}` : "Kanalga chiqarish"),
    h("label", { class: "field" }, "Vaqt (Toshkent)", when),
    h("div", { class: "buttons" },
      h("button", { class: "button main", type: "button", onclick: run(async (event) => {
        if (!when.value) { throw new Error("Avval vaqtni tanlang."); }
        await schedule(() => ({ action: "at", at: when.value.replace("T", " ") }), "Post rejalashtirildi")(event);
      }) }, "Shu vaqtga qo'yish"),
      h("button", { class: "button", type: "button", onclick: schedule(() => ({ action: "now" }), "Post bir daqiqa ichida chiqadi", `"${title.name}" hozir kanalga chiqarilsinmi?`) }, "Hozir chiqarish"),
      waiting && h("button", { class: "button danger", type: "button", onclick: schedule(() => ({ action: "cancel" }), "Post bekor qilindi", "Rejalashtirilgan post bekor qilinsinmi?") }, "Bekor qilish")
    )
  );
}

const titleRow = (title, note, figure) =>
  h("li", {}, h("button", { class: "row", type: "button", onclick: () => titleSheet(title) },
    h("div", {}, h("b", {}, title.name), h("span", { class: "note" }, note)),
    figure && h("span", { class: "figure" }, figure),
    h("span", { class: "chevron" })));

const inlineDelta = (change) => (change === null ? "" : `, ${change > 0 ? "+" : ""}${change}%`);

function contentView(data) {
  const { top, asleep, rejected, queue, genres, noTeaser } = data;
  // Teng natijada g'olib e'lon qilinmaydi
  const best = genres[0]?.perTitle > (genres[1]?.perTitle || 0) ? genres[0] : null;
  const list = (items) => h("ul", { class: "list" }, items);
  return [
    queue.length > 0 && card("Kanal navbati", null, list(queue.map((title) =>
      titleRow(title, new Date(title.publishAt) < Date.now() - 300000 ? `Chiqmay qoldi, ${dateTime(title.publishAt)} da chiqishi kerak edi` : `${dateTime(title.publishAt)} da chiqadi`)))),
    h("div", { class: "columns" },
      card("Eng ko'p ochilganlar", `Oxirgi ${data.days} kun, oldingi davrga nisbatan o'zgarish bilan.`,
        top.length ? list(top.map((title) => titleRow(title, `${KIND[title.type]}${inlineDelta(title.change)}`, num(title.opens)))) : empty("Bu davrda hech narsa ochilmagan.")),
      card(best ? `${best.genre} eng ko'p ochiladigan janr` : "Janrlar samarasi", "Bitta kontentga o'rtacha nechta ochish to'g'ri kelgani. Raqami yuqori janrdan ko'proq qo'shish foydali.",
        genres.length ? bars(genres.map((row) => ({ label: row.genre, value: row.perTitle, note: `(${num(row.titles)} ta kontent)` }))) : empty("Kamida 3 ta kontenti bor janr topilmadi."))
    ),
    h("div", { class: "columns" },
      card(`${num(asleep.count)} ta kontent umuman ochilmagan`, `Jami ${num(data.total)} tadan, oxirgi ${data.days} kunda. Quyida ilgari mashhur bo'lganlari: kanalga qayta chiqarib ko'ring.`,
        asleep.items.length > 0 && list(asleep.items.map((title) => titleRow(title, `Jami ${num(title.views)} marta ochilgan`)))),
      rejected.length > 0 && card("Ko'pchilikka yoqmagan", "\"Not for me\" bosganlar soni, butun davr uchun.",
        list(rejected.map((title) => titleRow(title, KIND[title.type], num(title.rejects))))),
      noTeaser.length > 0 && card(`${num(data.noTeaserCount)} ta kontentda teaser yo'q`, "Haftalik tavsiyaga chiqmaydi. Teaserni botdagi Update tugmasi orqali qo'shing.",
        list(noTeaser.map((title) => titleRow(title, `Jami ${num(title.views)} marta ochilgan`))))
    ),
  ];
}

/* ---------- Odamlar ---------- */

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

function peopleView(data) {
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

/* ---------- Oyna va navigatsiya ---------- */

function debounce(work, delay = 300) {
  let timer;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(work, delay);
  };
}

const sheet = $("sheet");
const closeSheet = () => sheet.close();
function openSheet(title, ...children) {
  $("sheetBody").replaceChildren(
    h("div", { class: "sheet-head" }, h("h2", {}, title), h("button", { class: "close", type: "button", "aria-label": "Yopish", onclick: closeSheet }, "×")),
    ...children.filter(Boolean)
  );
  sheet.showModal();
  sheet.scrollTop = 0;
  tg?.BackButton?.show();
}
sheet.addEventListener("close", () => tg?.BackButton?.hide());
sheet.addEventListener("click", (event) => event.target === sheet && closeSheet());
tg?.BackButton?.onClick(closeSheet);

const VIEWS = { overview: overviewView, demand: demandView, content: contentView, people: peopleView };

async function load() {
  const request = ++state.request;
  const view = $("view");
  view.classList.add("loading");
  if (!view.childElementCount) {
    view.replaceChildren(h("p", { class: "empty" }, "Yuklanmoqda…"));
  }
  let content;
  try {
    const data = await api(`/${state.tab}?days=${state.days}`);
    content = VIEWS[state.tab](data);
  } catch (error) {
    content = [card("Ma'lumot ochilmadi", error.message, h("div", { class: "buttons" }, h("button", { class: "button main", type: "button", onclick: load }, "Qayta yuklash")))];
  }
  // Bu orada boshqa bo'lim yoki davr tanlangan bo'lsa, eski javob tashlanadi
  if (request === state.request) {
    view.replaceChildren(...content.filter(Boolean));
    view.classList.remove("loading");
  }
}

function sync() {
  $("title").textContent = TABS[state.tab];
  document.querySelectorAll("[data-tab]").forEach((button) =>
    button.dataset.tab === state.tab ? button.setAttribute("aria-current", "page") : button.removeAttribute("aria-current"));
  document.querySelectorAll("[data-days]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.days) === state.days)));
}

function open(tab) {
  state.tab = tab;
  sync();
  window.scrollTo(0, 0);
  load();
}

$("tabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-tab]")?.dataset.tab;
  if (tab) { open(tab); }
});
$("range").addEventListener("click", (event) => {
  const days = Number(event.target.closest("[data-days]")?.dataset.days);
  if (days && days !== state.days) {
    state.days = days;
    sync();
    load();
  }
});

function applyTheme() {
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = tg?.initData ? tg.colorScheme : system;
  const page = getComputedStyle(document.documentElement).getPropertyValue("--page").trim();
  if (tg?.initData && tg.isVersionAtLeast?.("6.1")) {
    tg.setHeaderColor(page);
    tg.setBackgroundColor(page);
  }
}

tg?.ready();
tg?.expand();
tg?.onEvent?.("themeChanged", applyTheme);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
applyTheme();
sync();
load();
