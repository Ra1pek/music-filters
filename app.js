/* Логика фильтров. Зависит от TRACKS (tracks.js) и, если есть, TRACKS_AUTO (tracks_auto.js) */

(function () {
  "use strict";

  const DB = TRACKS.concat(typeof TRACKS_AUTO !== "undefined" ? TRACKS_AUTO : []);

  // Верхняя граница ползунка длительности — по самому длинному треку в базе,
  // иначе часть треков отсекалась бы уже при пустых фильтрах.
  const DUR_MAX = Math.ceil(Math.max.apply(null, DB.map(function (t) { return t.dur; })) / 60) * 60;
  const CAP = 240;     // сколько карточек рисуем за раз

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
      key: "dur", title: "Длительность", type: "range",
      min: 0, max: DUR_MAX, step: 10
    }
  ];

  const RELAX_ORDER = ["dur", "era", "genre", "tempo", "lang", "energy"];
  const TITLES = {};
  GROUPS.forEach(function (g) { TITLES[g.key] = g.title; });

  const state = {};
  GROUPS.forEach(function (g) {
    if (g.type === "range") state[g.key] = { min: g.min, max: g.max };
    else state[g.key] = g.multi ? new Set() : null;
  });

  const panel = document.getElementById("panel");
  const results = document.getElementById("results");
  const countEl = document.getElementById("count");
  const noteEl = document.getElementById("note");
  const totalEl = document.getElementById("total");
  const resetBtn = document.getElementById("resetBtn");
  const randomBtn = document.getElementById("randomBtn");

  totalEl.textContent = String(DB.length);

  let limit = CAP;
  let durCountEl = null;

  /* ---------- Вспомогательное ---------- */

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
    if (v instanceof Set) return v.size > 0;
    if (v && typeof v === "object") return v.min > DUR_MAX * 0 || v.max < DUR_MAX;
    return v !== null;
  }

  function hasAny() {
    return GROUPS.some(function (g) { return isActive(g.key); });
  }

  /* ---------- Проверка трека ---------- */

  function test(track, st, skip) {
    if (skip !== "mood" && st.mood.size && !track.mood.some(function (m) { return st.mood.has(m); })) return false;
    if (skip !== "genre" && st.genre.size && !track.genre.some(function (g) { return st.genre.has(g); })) return false;
    if (skip !== "energy" && st.energy !== null && track.energy !== st.energy) return false;
    if (skip !== "tempo" && st.tempo !== null && track.tempo !== st.tempo) return false;
    if (skip !== "lang" && st.lang !== null && track.lang !== st.lang) return false;
    if (skip !== "era" && st.era.size && !st.era.has(track.era)) return false;
    if (skip !== "dur" && (track.dur < st.dur.min || track.dur > st.dur.max)) return false;
    return true;
  }

  function cloneState() {
    const copy = {};
    GROUPS.forEach(function (g) {
      if (g.type === "range") copy[g.key] = { min: state[g.key].min, max: state[g.key].max };
      else copy[g.key] = g.multi ? new Set(state[g.key]) : state[g.key];
    });
    return copy;
  }

  function compute() {
    const st = cloneState();
    let list = DB.filter(function (t) { return test(t, st); });
    if (list.length > 0) return { list: list, dropped: [] };

    const dropped = [];
    for (let i = 0; i < RELAX_ORDER.length; i++) {
      const key = RELAX_ORDER[i];
      if (!isActive(key)) continue;
      if (st[key] instanceof Set) st[key].clear();
      else if (st[key] && typeof st[key] === "object") { st[key].min = 0; st[key].max = DUR_MAX; }
      else st[key] = null;
      dropped.push(key);
      list = DB.filter(function (t) { return test(t, st); });
      if (list.length > 0) break;
    }
    return { list: list, dropped: dropped };
  }

  /* ---------- Живые счётчики на фильтрах ---------- */

  function buildPool(skipKey) {
    const st = cloneState();
    return DB.filter(function (t) { return test(t, st, skipKey); });
  }

  function valueMatches(track, key, value) {
    if (Array.isArray(track[key])) return track[key].indexOf(value) !== -1;
    return track[key] === value;
  }

  function updateFacets() {
    GROUPS.forEach(function (g) {
      if (!chipRefs[g.key]) return;
      const pool = buildPool(g.key);
      chipRefs[g.key].forEach(function (ref) {
        const n = pool.filter(function (t) { return valueMatches(t, g.key, ref.value); }).length;
        ref.num.textContent = String(n);
        ref.el.classList.toggle("zero", n === 0);
      });
    });

    if (durCountEl) {
      const poolDur = buildPool("dur");
      const n = poolDur.filter(function (t) {
        return t.dur >= state.dur.min && t.dur <= state.dur.max;
      }).length;
      durCountEl.textContent = n + " шт.";
    }
  }

  /* ---------- Фильтры ---------- */

  const chipRefs = {};

  function buildPanel() {
    GROUPS.forEach(function (g) {
      const group = document.createElement("div");
      group.className = "group";

      const title = document.createElement("div");
      title.className = "group-title";
      title.textContent = g.title;

      group.appendChild(title);

      if (g.type === "range") {
        group.appendChild(buildRange(g));
      } else {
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

          btn.addEventListener("click", function () { toggle(g, value); });

          chips.appendChild(btn);
          chipRefs[g.key].push({ value: value, el: btn, num: span });
        });

        group.appendChild(chips);
      }

      panel.appendChild(group);
    });
  }

  function buildRange(g) {
    const wrap = document.createElement("div");
    wrap.className = "range";

    const head = document.createElement("div");
    head.className = "range-head";
    const from = document.createElement("span");
    const to = document.createElement("span");
    head.appendChild(from);
    head.appendChild(document.createTextNode("  —  "));
    head.appendChild(to);

    durCountEl = document.createElement("span");
    durCountEl.className = "range-count";
    durCountEl.textContent = "";
    head.appendChild(durCountEl);

    const track = document.createElement("div");
    track.className = "range-track";

    const fill = document.createElement("div");
    fill.className = "range-fill";

    const minInput = document.createElement("input");
    minInput.type = "range";
    minInput.min = String(g.min);
    minInput.max = String(g.max);
    minInput.step = String(g.step);
    minInput.value = String(g.min);
    minInput.className = "range-input range-min";
    minInput.setAttribute("aria-label", "Минимальная длительность");

    const maxInput = document.createElement("input");
    maxInput.type = "range";
    maxInput.min = String(g.min);
    maxInput.max = String(g.max);
    maxInput.step = String(g.step);
    maxInput.value = String(g.max);
    maxInput.className = "range-input range-max";
    maxInput.setAttribute("aria-label", "Максимальная длительность");

    function sync() {
      let lo = Number(minInput.value);
      let hi = Number(maxInput.value);
      if (lo > hi) {
        if (document.activeElement === minInput) { lo = hi; minInput.value = String(hi); }
        else { hi = lo; maxInput.value = String(lo); }
      }
      state.dur.min = lo;
      state.dur.max = hi;
      from.textContent = fmtDur(lo);
      to.textContent = fmtDur(hi);
      const left = (lo / DUR_MAX) * 100;
      const right = 100 - (hi / DUR_MAX) * 100;
      fill.style.left = left + "%";
      fill.style.right = right + "%";
      limit = CAP;
      render();
    }

    minInput.addEventListener("input", sync);
    maxInput.addEventListener("input", sync);

    track.appendChild(fill);
    track.appendChild(minInput);
    track.appendChild(maxInput);

    wrap.appendChild(head);
    wrap.appendChild(track);

    from.textContent = fmtDur(g.min);
    to.textContent = fmtDur(g.max);

    return wrap;
  }

  function countValue(key, value) {
    return DB.filter(function (t) {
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
    limit = CAP;
    syncChips();
    render();
  }

  function syncChips() {
    GROUPS.forEach(function (g) {
      if (!chipRefs[g.key]) return;
      chipRefs[g.key].forEach(function (ref) {
        let on;
        if (g.multi) on = state[g.key].has(ref.value);
        else on = (state[g.key] === ref.value);
        ref.el.classList.toggle("on", on);
      });
    });
  }

  /* ---------- Результаты ---------- */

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

    countEl.innerHTML = "Найдено: <b>" + list.length + "</b> из " + DB.length;
    updateFacets();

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

    const shown = list.slice(0, limit);
    const html = shown.map(function (t) {
      const meta = t.genre.join(", ") + " · " + t.era + " · " + fmtDur(t.dur) + " · энергия " + t.energy;
      return '' +
        '<article class="card">' +
          '<div class="title">' + esc(t.title) + '</div>' +
          '<div class="artist">' + esc(t.artist) + '</div>' +
          '<div class="meta">' + esc(meta) + '</div>' +
          '<div class="row">' +
            '<button class="copy" type="button" data-copy="' + esc(t.artist + " — " + t.title) + '">Скопировать</button>' +
          '</div>' +
        '</article>';
    }).join("");

    results.innerHTML = html;

    if (list.length > limit) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "more";
      more.textContent = "Показать ещё " + Math.min(CAP, list.length - limit) + " из " + (list.length - limit);
      more.addEventListener("click", function () {
        limit += CAP;
        render();
      });
      results.appendChild(more);
    }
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

  /* ---------- Случайная ---------- */

  randomBtn.addEventListener("click", function () {
    const list = compute().list;
    if (list.length === 0) return;
    const cards = results.querySelectorAll(".card");
    if (cards.length === 0) return;
    const idx = Math.floor(Math.random() * cards.length);
    cards.forEach(function (c) { c.classList.remove("picked"); });
    const card = cards[idx];
    card.classList.add("picked");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* ---------- Сброс ---------- */

  resetBtn.addEventListener("click", function () {
    GROUPS.forEach(function (g) {
      if (g.type === "range") { state[g.key].min = g.min; state[g.key].max = g.max; }
      else if (g.multi) state[g.key].clear();
      else state[g.key] = null;
    });
    limit = CAP;
    syncChips();
    resetRangeUi();
    render();
  });

  function resetRangeUi() {
    const minInput = document.querySelector(".range-min");
    const maxInput = document.querySelector(".range-max");
    if (!minInput) return;
    minInput.value = "0";
    maxInput.value = String(DUR_MAX);
    const fill = document.querySelector(".range-fill");
    if (fill) { fill.style.left = "0%"; fill.style.right = "0%"; }
    const head = document.querySelector(".range-head");
    if (head && head.children.length >= 2) {
      head.children[0].textContent = fmtDur(0);
      head.children[1].textContent = fmtDur(DUR_MAX);
    }
  }

  /* ---------- Старт ---------- */

  buildPanel();
  render();
})();
