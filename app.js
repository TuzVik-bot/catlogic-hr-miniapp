"use strict";

// HR-панель: one static page for every participant's bot.
// Bot -> page: summary in the link after "#", base64url(JSON). The server never sees it.
// Page -> bot: Telegram.WebApp.sendData(JSON), at most 4096 bytes.

const tg = window.Telegram && window.Telegram.WebApp;
const IN_TELEGRAM = Boolean(tg && tg.platform && tg.platform !== "unknown");
const MAX_SEND_BYTES = 4096;
const NOTICE_DAYS = 14;
const DEMO = {
  v: 1, d: "2026-11-29", e: 180, f: 34, vo: 6,
  c: { "отклик": 12, "скрининг": 7, "интервью": 4, "оффер": 2, "вышел": 1 },
  b: [["Олег С.", "29.11", 0], ["Мария К.", "01.12", 2], ["Ирина К.", "04.12", 5]],
  p: [["Елена М.", "01.12", 2], ["Павел Ж.", "08.12", 9]],
  vu: [["Управляющий кофейней", "25.11", -4]],
  vn: ["Бариста", "Старший бариста", "Управляющий кофейней", "Пекарь", "Менеджер по закупкам", "SMM-специалист"],
};
const SOURCES = ["rabota.by", "Instagram", "Telegram", "рекомендация", "сайт", "другое"];
const STAGES = [
  { title: "1-й день", items: [["d1-vstrecha", "Встретить, показать рабочее место"], ["d1-forma", "Выдать форму, бейдж, доступы"], ["d1-buddy", "Познакомить с наставником"]] },
  { title: "1-я неделя", items: [["w1-stazh", "Стажировка с наставником"], ["w1-standarty", "Изучить стандарты и регламенты"], ["w1-komanda", "Познакомить с командой"]] },
  { title: "1-й месяц", items: [["m1-vstrecha", "Встреча с руководителем"], ["m1-test", "Мини-тест по стандартам"], ["m1-fidbek", "Обратная связь от новичка"]] },
  { title: "90 дней", items: [["d90-ocenka", "Оценка испытательного срока"], ["d90-reshenie", "Решение и разговор о планах"]] },
];
const SUBMIT_LABELS = { kandidat: "Отправить кандидата", otpusk: "Проверить отпуск", adaptaciya: "Отправить план" };
const $ = (selector, root = document) => root.querySelector(selector);
const state = { tab: "svodka", source: "" };

// Data from the link
function decodeSummary(hash) {
  try {
    const text = hash.replace(/^#/, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!text) return null;
    const bytes = Uint8Array.from(atob(text + "=".repeat((4 - (text.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    return data && data.v === 1 ? data : null;
  } catch (error) {
    return null;
  }
}

function isoToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function whenLabel(days) {
  if (days === 0) return "сегодня";
  if (days === 1) return "завтра";
  return days > 0 ? `через ${days} дн.` : `просрочено ${-days} дн.`;
}

// 1. summary
function renderPeople(list, items, emptyText, avatarClass) {
  list.replaceChildren();
  if (!Array.isArray(items) || items.length === 0) {
    list.append(element("li", "empty", emptyText));
    return;
  }
  for (const [name, date, days] of items) {
    const row = element("li");
    const who = element("div", "who");
    who.append(element("b", "", String(name)), element("small", "", String(date)));
    const badge = element("span", `when${days === 0 ? " today" : ""}${days < 0 ? " late" : ""}`, whenLabel(Number(days)));
    row.append(element("span", `avatar ${avatarClass}`, String(name).trim().charAt(0).toUpperCase() || "•"), who, badge);
    list.append(row);
  }
}

function renderStages(stages) {
  const root = $("#bars-stages");
  root.replaceChildren();
  const entries = Object.entries(stages || {});
  if (entries.length === 0) {
    root.append(element("p", "empty", "Кандидатов пока нет."));
    return;
  }
  const max = Math.max(...entries.map(([, count]) => Number(count) || 0), 1);
  for (const [name, count] of entries) {
    const bar = element("div", "bar");
    const track = element("div", "bar-track");
    const fill = element("div", "bar-fill");
    fill.style.width = `${Math.max(4, (Number(count) / max) * 100)}%`;
    track.append(fill);
    bar.append(element("span", "bar-name", name), track, element("span", "bar-num", String(count)));
    root.append(bar);
  }
}

function renderSummary(data, isDemo) {
  $("#mode-pill").hidden = !isDemo;
  $("#st-employees").textContent = data.e ?? 0;
  $("#st-vacancies").textContent = data.vo ?? 0;
  $("#st-files").textContent = data.f ?? 0;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(data.d || "") ? data.d.split("-").reverse().join(".") : "";
  $("#today-label").textContent = isDemo ? "Мята Демо · пример данных" : `Сводка на ${date}`;
  $("#lede").textContent = isDemo
    ? "Это демо. Откройте панель из своего бота, и здесь будут цифры вашей папки."
    : "Вот что происходит в команде на этой неделе.";
  const hour = new Date().getHours();
  $("#hello").textContent = hour < 12 ? "Доброе утро!" : hour < 18 ? "Добрый день!" : "Добрый вечер!";
  renderStages(data.c);
  renderPeople($("#list-birthdays"), data.b, "На этой неделе дней рождения нет.", "");
  renderPeople($("#list-probation"), data.p, "В ближайшие 14 дней сроки не заканчиваются.", "lime");
  $("#card-urgent").hidden = !(Array.isArray(data.vu) && data.vu.length);
  renderPeople($("#list-urgent"), data.vu, "", "warn");
}

// 2-4. forms
function fillVacancies(names) {
  const select = $("#vacancy-select");
  select.replaceChildren(new Option("Выберите вакансию", ""));
  for (const name of names) select.append(new Option(name, name));
  select.options[0].disabled = true;
  select.selectedIndex = 0;
}

function renderChips() {
  const root = $("#source-chips");
  for (const name of SOURCES) {
    const chip = element("button", "chip", name);
    chip.type = "button";
    chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => {
      state.source = state.source === name ? "" : name;
      root.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c.textContent === state.source)));
      haptic("selection");
    });
    root.append(chip);
  }
}

function checkIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#i-check");
  svg.append(use);
  return svg;
}

function renderChecklist() {
  const root = $("#checklist");
  for (const stage of STAGES) {
    const box = element("section", "stage");
    const title = element("h3", "", stage.title);
    title.append(element("small", "", `0/${stage.items.length}`));
    box.append(title);
    for (const [id, label] of stage.items) {
      const row = element("label", "check");
      const input = element("input");
      input.type = "checkbox";
      input.value = id;
      const tick = element("span", "box");
      tick.append(checkIcon());
      row.append(input, tick, element("span", "check-text", label));
      input.addEventListener("change", () => { updateProgress(); haptic("light"); });
      box.append(row);
    }
    root.append(box);
  }
  updateProgress();
}

function updateProgress() {
  const all = [...document.querySelectorAll("#checklist input")];
  const done = all.filter((input) => input.checked).length;
  $("#progress-fill").style.transform = `scaleX(${all.length ? done / all.length : 0})`;
  $("#progress-label").textContent = `${done} из ${all.length}`;
  document.querySelectorAll("#checklist .stage").forEach((stage) => {
    const inputs = [...stage.querySelectorAll("input")];
    stage.querySelector("h3 small").textContent = `${inputs.filter((i) => i.checked).length}/${inputs.length}`;
  });
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86400000);
}

function updateVacationHint() {
  const form = $("#form-otpusk");
  const start = form.nachalo.value;
  const end = form.konec.value;
  const hint = $("#vacation-hint");
  hint.className = "hint";
  if (!start || !end) { hint.textContent = "Выберите даты"; return; }
  const length = daysBetween(start, end) + 1;
  const notice = daysBetween(isoToday(), start);
  if (length < 1) { hint.className = "hint warn"; hint.textContent = "Дата «по» раньше даты «с»"; return; }
  const warn = notice < NOTICE_DAYS;
  hint.className = `hint ${warn ? "warn" : "ok"}`;
  hint.textContent = `${length} дн. отпуска · ${warn ? `⚠️ до начала ${notice} дн., по регламенту заявление за ${NOTICE_DAYS}` : "✅ срок подачи соблюдён"}`;
}

function text(form, name) {
  return (form.elements[name] ? form.elements[name].value : "").replace(/\s+/g, " ").trim();
}

const BUILDERS = {
  kandidat(form) {
    return { type: "kandidat", fio: text(form, "fio"), vakansiya: text(form, "vakansiya"), istochnik: state.source,
      opyt: text(form, "opyt"), navyki: text(form, "navyki") };
  },
  otpusk(form) {
    return { type: "otpusk", fio: text(form, "fio"), podrazdelenie: text(form, "podrazdelenie"),
      nachalo: text(form, "nachalo"), konec: text(form, "konec"), kommentariy: text(form, "kommentariy") };
  },
  adaptaciya(form) {
    const items = [...form.querySelectorAll("#checklist input")];
    return { type: "adaptaciya", fio: text(form, "fio"), dolzhnost: text(form, "dolzhnost"),
      data_vyhoda: text(form, "data_vyhoda"), nastavnik: text(form, "nastavnik"),
      sdelano: items.filter((i) => i.checked).map((i) => i.value), vsego: items.length };
  },
};

function validate(form, payload) {
  const errors = [];
  if (payload.fio.length < 3) errors.push(["fio", "Напишите имя и фамилию"]);
  if (payload.type === "kandidat" && !payload.vakansiya) errors.push(["vakansiya", "Выберите вакансию"]);
  if (payload.type === "otpusk") {
    if (!payload.nachalo) errors.push(["nachalo", "Укажите дату"]);
    if (!payload.konec) errors.push(["konec", "Укажите дату"]);
    if (payload.nachalo && payload.konec && payload.konec < payload.nachalo) errors.push(["konec", "Раньше начала"]);
  }
  if (payload.type === "adaptaciya" && !payload.data_vyhoda) errors.push(["data_vyhoda", "Укажите первый день"]);
  form.querySelectorAll(".invalid").forEach((node) => node.classList.remove("invalid"));
  form.querySelectorAll(".error-text").forEach((node) => node.remove());
  for (const [name, message] of errors) {
    const label = form.elements[name].closest(".field");
    label.classList.add("invalid");
    label.append(element("span", "error-text", message));
  }
  return errors.length === 0;
}

function submit(kind) {
  const form = $(`#form-${kind}`);
  const payload = BUILDERS[kind](form);
  if (!validate(form, payload)) {
    haptic("error");
    toast("Проверьте поля, отмеченные красным");
    form.querySelector(".invalid input, .invalid select")?.focus();
    return;
  }
  const json = JSON.stringify(payload);
  if (new TextEncoder().encode(json).length > MAX_SEND_BYTES) {
    haptic("error");
    toast("Слишком длинный текст: сократите описание опыта");
    return;
  }
  if (!IN_TELEGRAM) {
    toast("Отправка работает, когда панель открыта из бота кнопкой «📱 HR-панель»");
    return;
  }
  haptic("success");
  tg.sendData(json); // Telegram closes the panel and the bot answers in the chat
}

// Shell: tabs, theme, Telegram buttons
function haptic(kind) {
  const feedback = IN_TELEGRAM && tg.HapticFeedback;
  if (!feedback) return;
  if (kind === "selection") feedback.selectionChanged();
  else if (kind === "light") feedback.impactOccurred("light");
  else feedback.notificationOccurred(kind);
}

let toastTimer = 0;
function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3200);
}

function updateMainButton() {
  if (!IN_TELEGRAM || !tg.MainButton) return;
  if (state.tab === "svodka") { tg.MainButton.hide(); return; }
  tg.MainButton.setText(SUBMIT_LABELS[state.tab]);
  tg.MainButton.show();
}

function showTab(name) {
  state.tab = name;
  document.querySelectorAll(".screen").forEach((screen) => { screen.hidden = screen.id !== `screen-${name}`; });
  document.querySelectorAll(".tab").forEach((tab) => {
    if (tab.dataset.tab === name) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  window.scrollTo({ top: 0 });
  updateMainButton();
}

function applyTheme() {
  const dark = IN_TELEGRAM ? tg.colorScheme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (!IN_TELEGRAM) return;
  const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  tg.setHeaderColor?.(background);
  tg.setBackgroundColor?.(background);
  tg.setBottomBarColor?.(background);
  tg.MainButton?.setParams?.({ color: "#CBFF4D", text_color: "#0A0A0A" });
}

function init() {
  const fromBot = decodeSummary(location.hash);
  const data = fromBot || DEMO;
  document.body.classList.toggle("in-telegram", IN_TELEGRAM);
  $("#outside-notice").hidden = IN_TELEGRAM;
  applyTheme();
  renderSummary(data, !fromBot);
  fillVacancies(Array.isArray(data.vn) && data.vn.length ? data.vn : DEMO.vn);
  renderChips();
  renderChecklist();
  const today = isoToday();
  for (const input of document.querySelectorAll('input[type="date"]')) input.min = input.name === "data_vyhoda" ? "" : today;
  $("#form-otpusk").addEventListener("input", updateVacationHint);
  for (const form of document.querySelectorAll(".form")) {
    form.addEventListener("submit", (event) => { event.preventDefault(); submit(form.id.replace("form-", "")); });
  }
  document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => { showTab(tab.dataset.tab); haptic("selection"); }));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  if (IN_TELEGRAM) {
    tg.ready();
    tg.expand();
    tg.MainButton.onClick(() => submit(state.tab));
    tg.onEvent("themeChanged", applyTheme);
  }
  showTab("svodka");
}

init();
