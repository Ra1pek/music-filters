/* Логика фильтров. Зависит от массива TRACKS из tracks.js */

(function () {
  "use strict";

  const GROUPS = [
    {
      key: "mood", title: "Настроение", multi: true,
      values: ["весёлое", "грустное", "тревожное", "спокойное", "агрессивное", "романтичное", "ироничное", "эпичное"]
    },
    {
      key: "genre", title: "Жанр", multi: true,
      values: ["рок", "поп", "рэп", "электроника", "инди", "метал", "шансон", "джаз", "инструментал", "фолк"]
    },
    {
      key: "energy", title: "Энергия", multi: false,
      values: [
        { v: 1, l: "1 — совсем тихо" },
        { v: 2, l: "2 — спокойно" },
        { v: 3, l: "3 — средне" },
        { v: 4, l: "4 — бодро" },
        { v: 5, l: "5 — на максимум" }
      ]
    },
    {
      key: "tempo", title: "Темп", multi: false,
      values: ["медленный", "средний", "быстрый"]
    },
    {
      key: "lang", title: "Язык", multi: false,
      values: ["русский", "английский", "другой", "без слов"]
    },
    {
      key: "era", title: "Эпоха", multi: true,
      values: ["до 70-х", "70-е", "80-е", "90-е", "2000-е", "2010-е", "2020-е"]
    },
    {
      key: "dur", title: "Длительность", multi: true,
      values: ["до 3 минут", "3–6 минут", "больше 6 минут"]
    }
  ];

  // Порядок ослабления, если точных совпадений нет. Настроение и энергия — последними.
  const RELAX_ORDER = ["dur", "era", "genre", "tempo", "lang", "energy"];

  const TITLES = {};
  GROUPS.forEach(function (g) { TITLES[g.key] = g.title; });

  // Состояние фильтров
  const state = {};
  GROUPS.forEach(function (g) {
    state[g.key] = g.multi ? new Set() : null;
  });

  const panel = document.getElementById("panel");
  const results = document.getElementById("results");
  const countEl = document.getElementById("count");
  const noteEl = document.getElementById("note");
  const totalEl = document.getElementById("total");
  const resetBtn = document.getElementById("resetBtn");
  const randomBtn = document.getElementById("randomBtn");

  totalEl.textContent = String(TRACKS.length);

  /* ---------- Вспомогательное ---------- */

  function bucket(dur) {
    if (dur < 180) return "до 3 минут";
    if (dur <= 360) return "3–6 минут";
    return "больше 6 минут";
  }

  function fmtDur(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function labelOf(g, value) {
    const found = g.values.find(function (x) {
      return (typeof x === "object") ? x.v === value : x === value;
    });
    if (found && typeof found === "object") return found.l;
    return String(value);
  }

  function isActive(key) {
    const v = state[key];
    return (v instanceof Set) ? v.size > 0 : v !== null;
  }

  function hasAny() {
    return GROUPS.some(function (g) { return isActive(g.key); });
  }

  /* ---------- Подсчёт совпадений ---------- */

  function test(track, st) {
    if (st.mood.size && !track.mood.some(function (m) { return st.mood.has(m); })) return false;
    if (st.genre.size && !track.genre.some(function (g) { return st.genre.has(g); })) return false;
    if (st.energy !== null && track.energy !== st.energy) return false;
    if (st.tempo !== null && track.tempo !== st.tempo) return false;
    if (st.lang !== null && track.lang !== st.lang) return false;
    if (st.era.size && !st.era.has(track.era)) return false;
    if (st.dur.size && !st.dur.has(bucket(track.dur))) return false;
    return true;
  }

  function cloneState() {
    const copy = {};
    GROUPS.forEach(function (g) {
      copy[g.key] = g.multi ? new Set(state[g.key]) : state[g.key];
    });
    return copy;
  }

  function compute() {
    let st = cloneState();
    let list = TRACKS.filter(function (t) { return test(t, st); });

    if (list.length > 0) return { list: list, dropped: [] };

    const dropped = [];
    for (let i = 0; i < RELAX_ORDER.length; i++) {
      const key = RELAX_ORDER[i];
      if (!isActive(key)) continue;
      if (st[key] instanceof Set) st[key].clear(); else st[key] = null;
      dropped.push(key);
      list = TRACKS.filter(function (t) { return test(t, st); });
      if (list.length > 0) break;
    }

    return { list: list, dropped: dropped };
  }

  /* ---------- Отрисовка фильтров ---------- */

  const chipRefs = {};

  function buildPanel() {
    GROUPS.forEach(function (g) {
      const group = document.createElement("div");
      group.className = "group";

      const title = document.createElement("div");
      title.className = "group-title";
      title.textContent = g.title;

      const chips = document.createElement("div");
      chips.className = "chips";

      chipRefs[g.key] = [];

      g.values.forEach(function (raw) {
        const value = (typeof raw === "object") ? raw.v : raw;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.textContent = labelOf(g, value);

        const n = countValue(g.key, value);
        const span = document.createElement("span");
        span.className = "num";
        span.textContent = String(n);
        btn.appendChild(span);

        btn.addEventListener("click", function () {
          toggle(g, value);
        });

        chips.appendChild(btn);
        chipRefs[g.key].push({ value: value, el: btn });
      });

      group.appendChild(title);
      group.appendChild(chips);
      panel.appendChild(group);
    });
  }

  function countValue(key, value) {
    return TRACKS.filter(function (t) {
      if (key === "dur") return bucket(t.dur) === value;
      if (Array.isArray(t[key])) return t[key].indexOf(value) !== -1;
      return t[key] === value;
    }).length;
  }

  function toggle(g, value) {
    if (g.multi) {
      if (state[g.key].has(value)) state[g.key].delete(value);
      else state[g.key].add(value);
    } else {
      state[g.key] = (state[g.key] === value) ? null : value;
    }
    syncChips();
    render();
  }

  function syncChips() {
    GROUPS.forEach(function (g) {
      chipRefs[g.key].forEach(function (ref) {
        let on;
        if (g.multi) on = state[g.key].has(ref.value);
        else on = (state[g.key] === ref.value);
        ref.el.classList.toggle("on", on);
      });
    });
  }

  /* ---------- Отрисовка результатов ---------- */

  function render() {
    const res = compute();
    const list = res.list.slice();

    if (state.energy !== null) {
      list.sort(function (a, b) {
        const d = Math.abs(a.energy - state.energy) - Math.abs(b.energy - state.energy);
        if (d !== 0) return d;
        return a.artist.localeCompare(b.artist, "ru");
      });
    } else {
      list.sort(function (a, b) { return a.artist.localeCompare(b.artist, "ru"); });
    }

    countEl.innerHTML = "Найдено: <b>" + list.length + "</b> из " + TRACKS.length;

    if (res.dropped.length > 0 && list.length > 0) {
      const names = res.dropped.map(function (k) { return TITLES[k]; }).join(", ");
      noteEl.textContent = "Точных совпадений нет — ослаблены фильтры: " + names + ". Показаны ближайшие варианты.";
      noteEl.classList.remove("hidden");
    } else if (list.length === 0 && hasAny()) {
      noteEl.textContent = "Под такие фильтры ничего не подошло. Попробуй убрать один-два фильтра.";
      noteEl.classList.remove("hidden");
    } else {
      noteEl.classList.add("hidden");
    }

    if (list.length === 0) {
      results.innerHTML = '<div class="empty">Ничего не найдено.</div>';
      return;
    }

    const html = list.map(function (t, i) {
      const meta = t.genre.join(", ") + " · " + t.era + " · " + fmtDur(t.dur) + " · энергия " + t.energy;
      return '' +
        '<article class="card" data-idx="' + i + '">' +
          '<div class="title">' + esc(t.title) + '</div>' +
          '<div class="artist">' + esc(t.artist) + '</div>' +
          '<div class="meta">' + esc(meta) + '</div>' +
          '<div class="row">' +
            '<button class="copy" type="button" data-copy="' + esc(t.artist + " — " + t.title) + '">Скопировать</button>' +
          '</div>' +
        '</article>';
    }).join("");

    results.innerHTML = html;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---------- Копирование ---------- */

  results.addEventListener("click", function (e) {
    const btn = e.target.closest(".copy");
    if (!btn) return;
    const text = btn.getAttribute("data-copy");

    function ok() {
      btn.textContent = "Скопировано";
      btn.classList.add("done");
      setTimeout(function () {
        btn.textContent = "Скопировать";
        btn.classList.remove("done");
      }, 1400);
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, function () { fallback(text, ok); });
    } else {
      fallback(text, ok);
    }
  });

  function fallback(text, ok) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); ok(); } catch (err) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ---------- Случайная песня ---------- */

  randomBtn.addEventListener("click", function () {
    const list = compute().list;
    if (list.length === 0) return;

    const cards = results.querySelectorAll(".card");
    const idx = Math.floor(Math.random() * cards.length);

    cards.forEach(function (c) { c.classList.remove("picked"); });
    const card = cards[idx];
    if (!card) return;
    card.classList.add("picked");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* ---------- Сброс ---------- */

  resetBtn.addEventListener("click", function () {
    GROUPS.forEach(function (g) {
      if (g.multi) state[g.key].clear(); else state[g.key] = null;
    });
    syncChips();
    render();
  });

  /* ---------- Старт ---------- */

  buildPanel();
  render();
})();
