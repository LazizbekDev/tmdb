import { h, s } from "./dom.js";
import { dayLabel, num } from "./format.js";

export function delta(change, upIsGood = true) {
  if (change === null || change === undefined) {
    return h("span", { class: "delta" }, "taqqoslash yo'q");
  }
  if (change === 0) {
    return h("span", { class: "delta" }, "o'zgarmadi");
  }
  const good = change > 0 === upIsGood;
  return h("span", { class: `delta ${good ? "up" : "down"}` }, `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`);
}

function niceMax(value) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  const top = [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= value);
  return Math.max(top, 4);
}

export function lineChart(metric, dayKeys, label) {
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

export const dataTable = (metric, dayKeys) =>
  h("details", {}, h("summary", {}, "Jadval ko'rinishi"),
    h("div", { class: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Kun"), h("th", {}, "Hozir"), h("th", {}, "Oldingi davr"))),
      h("tbody", {}, dayKeys.map((key, i) =>
        h("tr", {}, h("td", {}, dayLabel(key)), h("td", {}, num(metric.series[i])), h("td", {}, num(metric.previousSeries[i])))
      ).reverse())
    ))
  );

export const bars = (rows) => {
  const max = Math.max(...rows.map((row) => row.value), 1);
  return h("ul", { class: "bars" }, rows.map((row) =>
    h("li", {},
      h("div", {}, h("span", {}, row.label), h("span", {}, h("b", {}, row.text ?? num(row.value)), row.note && h("span", { class: "note" }, ` ${row.note}`))),
      h("div", { class: "track" }, row.value > 0 && h("i", { style: `width:${(row.value / max) * 100}%` }))
    )
  ));
};
