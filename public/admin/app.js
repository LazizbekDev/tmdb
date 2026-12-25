import { $, tg } from "./dom.js";
import { load, openTab, setViews, state, sync } from "./router.js";
import { contentView } from "./views/content.js";
import { demandView } from "./views/demand.js";
import { overviewView } from "./views/overview.js";
import { peopleView } from "./views/people.js";

setViews({ overview: overviewView, demand: demandView, content: contentView, people: peopleView });

$("tabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-tab]")?.dataset.tab;
  if (tab) { openTab(tab); }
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
