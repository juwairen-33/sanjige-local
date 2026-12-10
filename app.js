"use strict";

const DATA_URL = "data/all.json";
const RENDER_CAP = 400;

const state = {
  data: null,
  bookMap: null,
  scope: "all",
  mode: "system",
  query: "",
};

const $ = (sel) => document.querySelector(sel);
const content = $("#content");
const searchInput = $("#search");
let pendingGroups = [];

/* ---------- utils ---------- */

function seconds(t) {
  const [h, m, s] = t.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}
function unitOf(e) { return e.e !== null && e.e !== undefined ? e.e : e.p; }
function unitLabel(e, meta) {
  return meta.lib === "renji" ? "第 " + unitOf(e) + " 集" : "单元 " + unitOf(e);
}
function anchorOf(e, meta) {
  return meta.short + String(unitOf(e)).padStart(2, "0") +
    " §" + e.s + " @" + e.t;
}
function replayUrl(e) {
  return "https://www.bilibili.com/video/" + e.bv + "?t=" + seconds(e.t);
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ---------- boot ---------- */

async function boot() {
  const res = await fetch(DATA_URL);
  state.data = await res.json();
  state.bookMap = {};
  for (const lib of ["renji", "tianji"]) {
    for (const m of state.data[lib].books) {
      m.lib = lib;
      state.bookMap[m.id] = m;
    }
  }
  renderStats();
  renderSidebar();
  render();
  const qp = new URLSearchParams(location.search).get("q");
  if (qp) {
    searchInput.value = qp;
    state.query = qp;
    render();
  }
}

function renderStats() {
  const r = state.data.renji, t = state.data.tianji;
  const rU = r.books.reduce((a, b) => a + b.units, 0);
  const tU = t.books.reduce((a, b) => a + b.units, 0);
  $("#stats").innerHTML =
    "人纪 <b>" + r.entries.length.toLocaleString() + "</b> 条 · " + rU +
    " 集 ｜ 天纪 <b>" + t.entries.length.toLocaleString() + "</b> 条 · " +
    tU + " 单元";
}

/* ---------- sidebar ---------- */

function renderSidebar() {
  const el = $("#sidebar");
  let html = "<h3>总览</h3>" +
    bookItem("all", "全部语料",
      state.data.renji.entries.length + state.data.tianji.entries.length);
  const libLabels = { renji: "人纪 · 六部", tianji: "天纪 · 十一册" };
  for (const lib of ["renji", "tianji"]) {
    html += "<h3>" + libLabels[lib] + "</h3>";
    for (const m of state.data[lib].books) {
      html += bookItem(m.id, m.name, m.count);
    }
  }
  el.innerHTML = html;
  el.addEventListener("click", (ev) => {
    const item = ev.target.closest(".book-item");
    if (!item) return;
    setScope(item.dataset.book);
  });
  markActive();
}

function bookItem(id, name, count) {
  return '<div class="book-item" data-book="' + id + '">' +
    "<span>" + esc(name) + '</span><span class="cnt">' +
    count.toLocaleString() + "</span></div>";
}
function markActive() {
  document.querySelectorAll(".book-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.book === state.scope);
  });
}

/* ---------- controls ---------- */

function setScope(book) {
  state.scope = book;
  state.query = "";
  searchInput.value = "";
  markActive();
  render();
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.mode = btn.dataset.mode;
    render();
  });
});

let searchTimer = null;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = searchInput.value.trim();
    render();
  }, 160);
});

/* ---------- render dispatch ---------- */

function render() {
  const scopeLabel = $("#scopeLabel");
  if (state.scope === "all") {
    scopeLabel.textContent = state.query ? "全文检索" : "全部语料";
  } else {
    const m = state.bookMap[state.scope];
    scopeLabel.textContent = (m.lib === "renji" ? "人纪 · " : "天纪 · ") + m.name;
  }
  pendingGroups = [];
  if (state.mode === "follow") return renderFollow();
  if (state.query) return renderSearch();
  renderSystem();
  bindLazy();
}

function entriesOf(scope) {
  if (scope === "all") {
    return state.data.renji.entries.concat(state.data.tianji.entries);
  }
  return state.data[state.bookMap[scope].lib].entries.filter(
    (e) => e.b === scope);
}

/* ---------- 体系浏览 ---------- */

function renderSystem() {
  if (state.scope === "all") {
    content.innerHTML = overviewHtml();
    return;
  }
  const meta = state.bookMap[state.scope];
  const entries = entriesOf(state.scope);
  const groups = groupBy(entries, (e) => e.h2 || "(未归锚)");
  let html = '<div class="hint">' + esc(meta.name) + " · " +
    entries.length.toLocaleString() + " 条判语 · " + groups.size +
    " 个锚点（展开查看，▶ 回放原视频对应秒）</div>";
  let shown = 0;
  for (const [h2, list] of groups) {
    if (shown >= 300) {
      html += '<div class="hint">锚点过多，其余请用搜索定位</div>';
      break;
    }
    const sub = list[0].h3 ? " · " + list[0].h3 : "";
    html += groupHtml(h2 + sub, list, meta);
    shown++;
  }
  content.innerHTML = html;
}

function overviewHtml() {
  let html = '<div class="overview">';
  for (const lib of ["renji", "tianji"]) {
    for (const m of state.data[lib].books) {
      const unitName = lib === "renji" ? "集" : "单元";
      html += '<div class="ov-card"><h4>' + esc(m.name) + "</h4><p>" +
        '<span class="big">' + m.count.toLocaleString() + "</span> 条判语 · " +
        m.units + " " + unitName + (lib === "tianji" ? " · 天纪" : "") +
        "</p></div>";
    }
  }
  html += "</div>" +
    '<div class="hint">左侧选一部书开始浏览，或在上方搜索全部 24,180 条判语。<br>' +
    "每条判语都是倪师口述原话的短引文，▶ 一键回放 B 站原视频的那一秒。</div>";
  return html;
}

/* ---------- 集跟读 ---------- */

function renderFollow() {
  const pool = entriesOf(state.scope);
  const groups = new Map();
  for (const e of pool) {
    const key = e.bv + "|U" + unitOf(e);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const sorted = [...groups.entries()].sort((a, b) => {
    const ma = state.bookMap[a[1][0].b], mb = state.bookMap[b[1][0].b];
    return ma.id === mb.id
      ? unitOf(a[1][0]) - unitOf(b[1][0])
      : ma.id.localeCompare(mb.id);
  });
  let html = '<div class="hint">' + sorted.size +
    " 个课程单元 · 按时间顺序跟读，每句可单独回放</div>";
  let shown = 0;
  for (const [, list] of sorted) {
    if (shown >= 300) {
      html += '<div class="hint">单元过多，请选择具体书部查看</div>';
      break;
    }
    list.sort((a, b) => seconds(a.t) - seconds(b.t));
    const meta = state.bookMap[list[0].b];
    const span = list[0].t + " → " + list[list.length - 1].t;
    html += groupHtml(unitLabel(list[0], meta) + " · " + list[0].bv +
      " · " + span, list, meta);
    shown++;
  }
  content.innerHTML = html;
}

/* ---------- 搜索 ---------- */

function renderSearch() {
  const q = state.query.toLowerCase();
  const pool = entriesOf(state.scope);
  const hits = [];
  for (const e of pool) {
    if ((e.q + " " + e.h2 + " " + e.h3).toLowerCase().includes(q)) hits.push(e);
    if (hits.length >= RENDER_CAP + 1) break;
  }
  if (!hits.length) {
    content.innerHTML = '<div class="hint">没有找到包含「' +
      esc(state.query) + "」的判语，试试更短的关键词</div>";
    return;
  }
  let html = '<div class="hint">命中 ' +
    (hits.length > RENDER_CAP ? RENDER_CAP + "+" : hits.length) +
    " 条（仅显示前 " + RENDER_CAP + " 条，可换更精确关键词）</div>";
  const cap = Math.min(hits.length, RENDER_CAP);
  for (let i = 0; i < cap; i++) {
    html += cardHtml(hits[i], state.bookMap[hits[i].b]);
  }
  content.innerHTML = html;
  wireCopy();
}

/* ---------- fragments ---------- */

function groupBy(entries, keyFn) {
  const map = new Map();
  for (const e of entries) {
    const k = keyFn(e);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(e);
  }
  return map;
}

function groupHtml(title, list, meta) {
  pendingGroups.push(list);
  return '<details class="group"><summary>' +
    '<span class="caret">▶</span><span>' + esc(title) + "</span>" +
    '<span class="count">' + list.length + " 条</span></summary>" +
    '<div class="group-body"></div></details>';
}

function bindLazy() {
  const detailsList = content.querySelectorAll("details.group");
  detailsList.forEach((d, i) => {
    const rec = pendingGroups[i];
    if (!rec) return;
    const body = d.querySelector(".group-body");
    d.addEventListener("toggle", () => {
      if (d.open && !body.dataset.done) {
        body.dataset.done = "1";
        body.innerHTML = rec.map((e) => cardHtml(e, state.bookMap[e.b])).join("");
        wireCopy();
      }
    });
  });
  pendingGroups = [];
}

function cardHtml(e, meta) {
  return '<article class="card">' +
    '<p class="quote">「' + esc(e.q) + "」</p>" +
    '<div class="meta">' +
    '<span class="badge ' + meta.lib + '">' + meta.short +
    String(unitOf(e)).padStart(2, "0") + "</span>" +
    "<span>" + esc(e.h2) + "</span>" +
    '<span class="anchor">[' + anchorOf(e, meta) + "]</span>" +
    '<a class="replay" target="_blank" rel="noopener" href="' +
    replayUrl(e) + '">▶ 回放</a>' +
    '<button class="copy" data-q="「' + esc(e.q) + "」 " +
    esc(anchorOf(e, meta)) + " " + replayUrl(e) + '">复制</button>' +
    "</div></article>";
}

/* ---------- copy toast ---------- */

function wireCopy() {
  content.querySelectorAll(".copy").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigator.clipboard.writeText(btn.dataset.q).then(showToast);
    });
  });
}
let toastEl = null;
function showToast() {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.textContent = "已复制判语 + 时间戳 + 回放链接";
    document.body.appendChild(toastEl);
  }
  toastEl.classList.add("show");
  setTimeout(() => toastEl.classList.remove("show"), 1200);
}

/* ---------- theme ---------- */

$("#themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  try {
    localStorage.setItem("sanjige-theme",
      document.body.classList.contains("dark") ? "dark" : "light");
  } catch (_) {}
});
try {
  const saved = localStorage.getItem("sanjige-theme");
  if (saved === "dark" ||
      (!saved && matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.body.classList.add("dark");
  }
} catch (_) {}

boot();
