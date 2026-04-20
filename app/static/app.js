const state = {
      year: new Date().getFullYear(),
      selectedDate: iso(new Date()),
      counts: {},
      colorsByDate: {},
      colorCountsByDate: {},
      previewColorsByDate: {},
      items: [],
      activeId: 0,
      editId: 0,
    };

    const statusEl = document.getElementById("status");
    const titleEl = document.getElementById("title");
    const selectedEl = document.getElementById("selected");
    const dayHeaderEl = document.getElementById("dayHeader");
    const listEl = document.getElementById("list");
    const detailEl = document.getElementById("detail");
    const detailHintEl = document.getElementById("detailHint");
    const detailActionsEl = document.getElementById("detailActions");
    const editItemBtnEl = document.getElementById("editItem");
    const deleteItemBtnEl = document.getElementById("deleteItem");
    const formEl = document.getElementById("form");
    const titleInputEl = document.getElementById("titleInput");
    const detailInputEl = document.getElementById("detailInput");
    const startTimeEl = document.getElementById("startTime");
    const endTimeEl = document.getElementById("endTime");
    const itemColorEl = document.getElementById("itemColor");
    const itemHexEl = document.getElementById("itemHex");
    const pickColorBtnEl = document.getElementById("pickColor");
    const newItemBtnEl = document.getElementById("newItem");
    const cancelEditBtnEl = document.getElementById("cancelEdit");
    const saveBtnEl = document.getElementById("saveBtn");

    const planModalEl = document.getElementById("planModal");
    const themeModalEl = document.getElementById("themeModal");
    const themeColorEl = document.getElementById("themeColor");
    const themeHexEl = document.getElementById("themeHex");
    const swatchEl = document.getElementById("swatch");
    const themeTitleEl = document.getElementById("themeModalTitle");
    const themeHelpEl = document.getElementById("themeHelp");

    const sideDateEl = document.getElementById("sideDate");
    const sideListEl = document.getElementById("sideList");
    const openPlanSideBtnEl = document.getElementById("openPlanSide");
    const sideNewBtnEl = document.getElementById("sideNew");
    const sideEditBtnEl = document.getElementById("sideEdit");
    const sideDeleteBtnEl = document.getElementById("sideDelete");
    const sideDetailEl = document.getElementById("sideDetail");

    const THEME_KEY = "mini_agenda_theme_primary";
    const DEFAULT_THEME = "#be27f5";
    let themeModalMode = "ui"; // ui | item
    let themeSessionOriginal = null;
    let themeSessionOriginalItem = null;
    let themeSessionApplied = false;

    document.getElementById("prev").addEventListener("click", () => move(-1));
    document.getElementById("next").addEventListener("click", () => move(1));
    document.getElementById("today").addEventListener("click", () => {
      const now = new Date();
      state.year = now.getFullYear();
      state.selectedDate = iso(now);
      refresh();
    });

    document.getElementById("openPlan").addEventListener("click", async () => {
      await loadItems();
      renderCalendar();
      renderItems();
      renderSidebar();
      exitEditMode({ keepColor: true });
      openModal(planModalEl);
    });

    openPlanSideBtnEl.addEventListener("click", async () => {
      await loadItems();
      renderCalendar();
      renderItems();
      renderSidebar();
      exitEditMode({ keepColor: true });
      openModal(planModalEl);
    });

    document.getElementById("openTheme").addEventListener("click", () => openThemeModal("ui"));
    document.getElementById("openTheme2").addEventListener("click", () => openThemeModal("item"));
    pickColorBtnEl.addEventListener("click", () => openThemeModal("item"));

    document.getElementById("applyTheme").addEventListener("click", () => {
      const color = normalizeHex(themeHexEl.value || themeColorEl.value || DEFAULT_THEME) || DEFAULT_THEME;
      if (themeModalMode === "ui") {
        applyTheme(color);
        localStorage.setItem(THEME_KEY, color);
      } else {
        setItemColor(color, { preview: true });
      }
      themeSessionApplied = true;
      closeThemeModal();
    });

    document.getElementById("resetTheme").addEventListener("click", () => {
      const next = themeModalMode === "ui" ? DEFAULT_THEME : getTheme();
      themeColorEl.value = next;
      themeHexEl.value = next;
      if (themeModalMode === "ui") {
        applyTheme(next);
        localStorage.setItem(THEME_KEY, next);
      } else {
        setItemColor(next, { preview: true });
      }
      themeSessionApplied = true;
    });

    themeColorEl.addEventListener("input", () => {
      const color = normalizeHex(themeColorEl.value) || DEFAULT_THEME;
      themeHexEl.value = color;
      if (themeModalMode === "ui") applyTheme(color);
      else setItemColor(color, { preview: true, silent: true });
    });

    themeHexEl.addEventListener("input", () => {
      const color = normalizeHex(themeHexEl.value);
      if (!color) return;
      themeColorEl.value = color;
      if (themeModalMode === "ui") applyTheme(color);
      else setItemColor(color, { preview: true, silent: true });
    });

    for (const el of document.querySelectorAll("[data-close]")) {
      el.addEventListener("click", () => {
        const id = String(el.getAttribute("data-close") || "");
        if (id === "themeModal") closeThemeModal();
        else closeModal(document.getElementById(id));
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (themeModalEl.classList.contains("open")) closeThemeModal();
      else if (planModalEl.classList.contains("open")) closeModal(planModalEl);
    });

    newItemBtnEl.addEventListener("click", () => exitEditMode());
    cancelEditBtnEl.addEventListener("click", () => exitEditMode());

    editItemBtnEl.addEventListener("click", () => {
      const active = getActiveItem();
      if (!active) return;
      enterEditMode(active);
    });

    deleteItemBtnEl.addEventListener("click", async () => {
      const active = getActiveItem();
      if (!active) return;
      await deleteById(active);
    });

    sideNewBtnEl.addEventListener("click", async () => {
      await loadItems();
      renderCalendar();
      renderItems();
      renderSidebar();
      exitEditMode();
      openModal(planModalEl);
    });

    sideEditBtnEl.addEventListener("click", async () => {
      const active = getActiveItem();
      if (!active) return;
      await loadItems();
      renderCalendar();
      renderItems();
      renderSidebar();
      enterEditMode(active);
      openModal(planModalEl);
    });

    sideDeleteBtnEl.addEventListener("click", async () => {
      const active = getActiveItem();
      if (!active) return;
      await deleteById(active);
    });

    itemColorEl.addEventListener("input", () => {
      const color = normalizeHex(itemColorEl.value) || getTheme();
      itemHexEl.value = color;
      setPreviewColor(state.selectedDate, color);
      renderCalendar();
    });

    itemHexEl.addEventListener("input", () => {
      const color = normalizeHex(itemHexEl.value);
      if (!color) return;
      itemColorEl.value = color;
      setPreviewColor(state.selectedDate, color);
      renderCalendar();
    });

    formEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = String(titleInputEl.value || "").trim();
      const detail = String(detailInputEl.value || "").trim();
      const color = normalizeHex(itemHexEl.value || itemColorEl.value) || getTheme();
      const start_time = String(startTimeEl.value || "").trim() || null;
      const end_time = String(endTimeEl.value || "").trim() || null;
      if (!title) return;

      const isEdit = Number(state.editId || 0) > 0;
      const url = isEdit ? `/api/plans/${Number(state.editId)}` : "/api/plans";
      const payload = isEdit
        ? { title, detail, color, start_time, end_time }
        : { plan_date: state.selectedDate, title, detail, color, start_time, end_time };

      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "ok") {
        alert(data.detail || "No se pudo guardar.");
        return;
      }
      titleInputEl.value = "";
      detailInputEl.value = "";
      startTimeEl.value = "";
      endTimeEl.value = "";
      clearAllPreviews();
      await Promise.all([loadCounts(), loadItems()]);
      renderCalendar();
      renderItems();
      renderSidebar();
      exitEditMode({ keepColor: true });
    });

    function openModal(el) {
      if (!el) return;
      el.classList.add("open");
      el.setAttribute("aria-hidden", "false");
    }

    function closeModal(el) {
      if (!el) return;
      el.classList.remove("open");
      el.setAttribute("aria-hidden", "true");
      if (el === planModalEl) {
        clearAllPreviews();
        exitEditMode({ keepColor: true });
      }
    }

    function openThemeModal(mode) {
      themeModalMode = mode === "item" ? "item" : "ui";
      themeSessionApplied = false;

      if (themeModalMode === "ui") {
        themeTitleEl.textContent = "Tema (interfaz)";
        themeHelpEl.textContent = "Se guarda en este navegador";
        themeSessionOriginal = getTheme();
        themeSessionOriginalItem = null;
        themeColorEl.value = themeSessionOriginal;
        themeHexEl.value = themeSessionOriginal;
        applyTheme(themeSessionOriginal);
      } else {
        themeTitleEl.textContent = "Color (día / actividad)";
        themeHelpEl.textContent = "Pinta el día seleccionado (útil si tienes varias reuniones).";
        themeSessionOriginalItem = normalizeHex(itemHexEl.value || itemColorEl.value) || getTheme();
        themeSessionOriginal = null;
        themeColorEl.value = themeSessionOriginalItem;
        themeHexEl.value = themeSessionOriginalItem;
        setItemColor(themeSessionOriginalItem, { preview: true, silent: true });
      }

      openModal(themeModalEl);
    }

    function closeThemeModal() {
      if (!themeSessionApplied) {
        if (themeModalMode === "ui" && themeSessionOriginal) {
          applyTheme(themeSessionOriginal);
        }
        if (themeModalMode === "item" && themeSessionOriginalItem) {
          setItemColor(themeSessionOriginalItem, { preview: false });
          clearAllPreviews();
          renderCalendar();
        }
      } else if (themeModalMode === "item") {
        setPreviewColor(state.selectedDate, normalizeHex(itemHexEl.value || itemColorEl.value) || getTheme());
        renderCalendar();
      }
      themeSessionOriginal = null;
      themeSessionOriginalItem = null;
      themeSessionApplied = false;
      closeModal(themeModalEl);
    }

    function getTheme() {
      const stored = normalizeHex(localStorage.getItem(THEME_KEY) || "");
      return stored || DEFAULT_THEME;
    }

    function safeColor(value) {
      return normalizeHex(value) || getTheme();
    }

    function getActiveItem() {
      return state.items.find((x) => Number(x.id) === Number(state.activeId)) || null;
    }

    async function deleteById(item) {
      const id = Number(item?.id || 0);
      if (!id) return;
      const title = String(item?.title || "").trim() || `#${id}`;
      const ok = confirm(`Eliminar la actividad "${title}"?`);
      if (!ok) return;

      const res = await fetch(`/api/plans/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== "ok") {
        alert(data.detail || "No se pudo eliminar.");
        return;
      }

      await Promise.all([loadCounts(), loadItems()]);
      renderCalendar();
      renderItems();
      renderSidebar();
      exitEditMode();
    }

    function setPreviewColor(dateISO, color) {
      const c = safeColor(color);
      clearAllPreviews();
      state.previewColorsByDate[String(dateISO || "")] = [c];
    }

    function clearPreviewColor(dateISO) {
      const key = String(dateISO || "");
      if (!key) return;
      delete state.previewColorsByDate[key];
    }

    function clearAllPreviews() {
      state.previewColorsByDate = {};
    }

    function setItemColor(color, opts) {
      const options = opts || {};
      const c = safeColor(color);
      itemColorEl.value = c;
      itemHexEl.value = c;
      swatchEl.style.background = c;
      if (options.preview) {
        setPreviewColor(state.selectedDate, c);
        renderCalendar();
      }
    }

    function enterEditMode(item) {
      state.editId = Number(item?.id || 0);
      titleInputEl.value = String(item?.title || "");
      detailInputEl.value = String(item?.detail || "");
      startTimeEl.value = String(item?.start_time || "").slice(0, 5);
      endTimeEl.value = String(item?.end_time || "").slice(0, 5);
      setItemColor(item?.color, { preview: false });
      saveBtnEl.textContent = "Guardar cambios";
      cancelEditBtnEl.style.display = "";
    }

    function exitEditMode(opts) {
      const options = opts || {};
      state.editId = 0;
      saveBtnEl.textContent = "Guardar actividad";
      cancelEditBtnEl.style.display = "none";
      titleInputEl.value = "";
      detailInputEl.value = "";
      startTimeEl.value = "";
      endTimeEl.value = "";
      clearAllPreviews();
      if (!options.keepColor) {
        setItemColor(getTheme(), { preview: false });
      } else {
        setItemColor(itemHexEl.value || itemColorEl.value || getTheme(), { preview: false });
      }
    }

    function iso(value) {
      const d = value instanceof Date ? value : new Date(value);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }

    function fromIso(text) {
      const [y, m, d] = String(text).split("-").map(Number);
      return new Date(y, (m || 1) - 1, d || 1);
    }

    function move(step) {
      state.year += step;
      refresh();
    }

    async function loadStatus() {
      const res = await fetch("/db-check");
      const data = await res.json();
      if (data.status === "ok") {
        statusEl.className = "badge ok";
        statusEl.textContent = `Conectado a PG - ${data.database} (${data.user})`;
      } else {
        statusEl.className = "badge err";
        statusEl.textContent = `Sin conexión - ${data.detail || "Error"}`;
      }
    }

    async function loadCounts() {
      const res = await fetch(`/api/plans/year?year=${state.year}`);
      const data = await res.json();
      state.counts = data.counts || {};
      state.colorsByDate = data.colors || {};
      state.colorCountsByDate = data.color_counts || {};
    }

    async function loadItems() {
      const prevActiveId = Number(state.activeId || 0);
      const res = await fetch(`/api/plans?plan_date=${state.selectedDate}`);
      const data = await res.json();
      state.items = Array.isArray(data.items) ? data.items : [];
      state.activeId = state.items.find((x) => Number(x.id) === prevActiveId)?.id || state.items[0]?.id || 0;
    }

    function renderCalendar() {
      const monthsGrid = document.getElementById("monthsGrid");
      monthsGrid.innerHTML = "";

      titleEl.textContent = `Año ${state.year}`;
      selectedEl.textContent = `Seleccionado: ${fromIso(state.selectedDate).toLocaleDateString("es-EC")}`;
      dayHeaderEl.textContent = fromIso(state.selectedDate).toLocaleDateString("es-EC", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });

      const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

      for (let m = 1; m <= 12; m += 1) {
        const monthCard = document.createElement("div");
        monthCard.className = "month-card";

        const mTitle = document.createElement("div");
        mTitle.className = "month-name";
        mTitle.textContent = monthNames[m - 1];
        monthCard.appendChild(mTitle);

        const wks = document.createElement("div");
        wks.className = "weeks";
        wks.innerHTML = `<div>Do</div><div>Lu</div><div>Ma</div><div>Mi</div><div>Ju</div><div>Vi</div><div>Sa</div>`;
        monthCard.appendChild(wks);

        const dys = document.createElement("div");
        dys.className = "days";

        const first = new Date(state.year, m - 1, 1);
        const total = new Date(state.year, m, 0).getDate();
        const offset = first.getDay();

        for (let i = 0; i < offset; i += 1) {
          dys.appendChild(document.createElement("div"));
        }

        for (let day = 1; day <= total; day += 1) {
          const dateISO = iso(new Date(state.year, m - 1, day));
          const count = Number(state.counts[dateISO] || 0);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "day";
          if (count > 0) btn.classList.add("has");
          if (dateISO === state.selectedDate) btn.classList.add("sel");

          const rawColors = Array.isArray(state.colorsByDate[dateISO]) ? state.colorsByDate[dateISO] : [];
          const previewColors = Array.isArray(state.previewColorsByDate[dateISO]) ? state.previewColorsByDate[dateISO] : [];
          const palette = [...previewColors, ...rawColors].map((c) => normalizeHex(c)).filter(Boolean);
          const unique = [...new Set(palette)];

          const shown = unique.slice(0, 4);
          const apiColorCount = Number(state.colorCountsByDate[dateISO] || 0);
          const totalColorCount = Math.max(apiColorCount || unique.length, unique.length);
          const more = Math.max(0, totalColorCount - shown.length);

          if (unique.length > 0) btn.classList.add("has");

          if (shown.length > 0) {
            btn.style.setProperty("--day-bg", backgroundForColors(shown));
            btn.style.setProperty("--day-border", shown[0]);
          } else {
            btn.style.removeProperty("--day-bg");
            btn.style.removeProperty("--day-border");
          }

          const badges = [];
          if (more > 0) badges.push(`<span class="mark more">+${more}</span>`);
          if (count > 0) badges.push(`<span class="count">${count}</span>`);
          const bottom = badges.length ? `<div class="marks">${badges.join("")}</div>` : `<div class="marks" style="opacity:0"><span class="mark"></span></div>`;
          btn.innerHTML = `<small>${day}</small>${bottom}`;

          btn.addEventListener("click", async () => {
            state.selectedDate = dateISO;
            await loadItems();
            renderCalendar();
            renderItems();
            exitEditMode({ keepColor: true });
            renderSidebar();
          });

          dys.appendChild(btn);
        }

        monthCard.appendChild(dys);
        monthsGrid.appendChild(monthCard);
      }
    }

    function renderItems() {
      listEl.innerHTML = "";

      if (!state.items.length) {
        listEl.innerHTML = `<div class="muted">No hay actividades para este día.</div>`;
        detailEl.textContent = "Haz clic en una actividad para ver el detalle.";
        detailHintEl.textContent = "Selecciona una actividad";
        detailActionsEl.style.display = "none";
        return;
      }

      detailActionsEl.style.display = "flex";

      const sorted = [...state.items].sort((a, b) => {
        const at = timeToMinutes(a?.start_time);
        const bt = timeToMinutes(b?.start_time);
        if (at === bt) return Number(a?.id || 0) - Number(b?.id || 0);
        if (at === 9999) return 1;
        if (bt === 9999) return -1;
        return at - bt;
      });

      for (const item of sorted) {
        const row = document.createElement("div");
        row.className = "item";
        if (Number(item.id) === Number(state.activeId)) row.classList.add("on");
        const itemColor = safeColor(item.color);
        row.style.borderLeftColor = itemColor;
        row.style.background = tint(itemColor, 0.92);
        const timeChip = formatTimeRange(item.start_time, item.end_time);
        const desc = String(item.detail || "").trim();
        const shortDesc = desc.length > 160 ? `${desc.slice(0, 160)}â€¦` : (desc || "Sin detalle");
        row.innerHTML = `<div class="row" style="justify-content:space-between; gap:10px"><div class="row" style="gap:8px"><span class="mark" style="background:${itemColor}"></span><strong>${escapeHtml(item.title)}</strong></div><div class="row">${timeChip ? `<span class="chip"><strong>${escapeHtml(timeChip)}</strong></span>` : ""}<span class="chip">#${Number(item.id)}</span></div></div><div class="agenda-desc">${escapeHtml(shortDesc)}</div>`;
        row.addEventListener("click", () => {
          state.activeId = Number(item.id);
          exitEditMode({ keepColor: true });
          renderItems();
          renderSidebar();
        });
        listEl.appendChild(row);
      }

      const active = state.items.find((x) => Number(x.id) === Number(state.activeId)) || state.items[0];
      const activeColor = safeColor(active.color);
      const activeTime = formatTimeRange(active.start_time, active.end_time);
      detailEl.innerHTML = `<div class="row" style="justify-content:space-between"><div class="row" style="gap:8px"><span class="mark" style="background:${activeColor}"></span><strong>${escapeHtml(active.title)}</strong></div>${activeTime ? `<span class="chip"><strong>${escapeHtml(activeTime)}</strong></span>` : ""}</div><div class="muted" style="margin-top:6px; white-space:pre-wrap">${escapeHtml(active.detail || "Sin detalle")}</div>`;
      detailHintEl.textContent = `ID #${Number(active.id)}`;
    }

    function renderSidebar() {
      if (!sideDateEl || !sideListEl) return;
      sideDateEl.textContent = fromIso(state.selectedDate).toLocaleDateString("es-EC", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
      sideListEl.innerHTML = "";

      if (!state.items.length) {
        sideListEl.innerHTML = `<div class="muted">No hay actividades para este día.</div>`;
        if (sideDetailEl) {
          sideDetailEl.innerHTML = `<div class="muted">Crea una actividad con el botón <strong>Nuevo</strong>.</div>`;
        }
        return;
      }

      for (const item of state.items) {
        const color = safeColor(item.color);
        const row = document.createElement("div");
        row.className = "side-item";
        if (Number(item.id) === Number(state.activeId)) row.classList.add("on");
        row.style.borderLeftColor = color;

        const desc = String(item.detail || "").trim();
        const shortDesc = desc.length > 220 ? `${desc.slice(0, 220)}â€¦` : (desc || "Sin detalle");
        const timeChip = formatTimeRange(item.start_time, item.end_time);
        row.innerHTML = `<div class="row" style="justify-content:space-between; gap:10px"><div class="row" style="gap:8px"><span class="mark" style="background:${color}"></span><strong>${escapeHtml(item.title)}</strong></div><div class="row">${timeChip ? `<span class="chip">${escapeHtml(timeChip)}</span>` : ""}<span class="muted">#${Number(item.id)}</span></div></div><div class="side-desc">${escapeHtml(shortDesc)}</div>`;

        row.addEventListener("click", () => {
          state.activeId = Number(item.id);
          exitEditMode({ keepColor: true });
          renderSidebar();
          renderItems();
        });

        sideListEl.appendChild(row);
      }

      if (sideDetailEl) {
        const active = getActiveItem() || state.items[0];
        const color = safeColor(active?.color);
        const title = escapeHtml(active?.title || "");
        const detailText = String(active?.detail || "").trim() || "Sin detalle";
        const timeChip = formatTimeRange(active?.start_time, active?.end_time);
        const detail = escapeHtml(detailText);
        sideDetailEl.style.borderLeft = `8px solid ${color}`;
        sideDetailEl.innerHTML = `<div class="row" style="justify-content:space-between; gap:10px"><div class="row" style="gap:8px"><span class="mark" style="background:${color}"></span><div class="side-detail-title">${title}</div></div>${timeChip ? `<span class="chip"><strong>${escapeHtml(timeChip)}</strong></span>` : ""}</div><div class="side-detail-text">${detail}</div>`;
      }
    }

    function escapeHtml(text) {
      return String(text || "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
    }

    async function refresh() {
      await Promise.all([loadCounts(), loadItems()]);
      renderCalendar();
      renderItems();
      renderSidebar();
    }

    function normalizeHex(value) {
      let text = String(value || "").trim();
      if (!text) return "";
      if (!text.startsWith("#")) text = `#${text}`;
      if (!/^#([0-9a-fA-F]{6})$/.test(text)) return "";
      return text.toLowerCase();
    }

    function hexToRgb(hex) {
      const h = normalizeHex(hex);
      if (!h) return null;
      return {
        r: parseInt(h.slice(1, 3), 16),
        g: parseInt(h.slice(3, 5), 16),
        b: parseInt(h.slice(5, 7), 16),
      };
    }

    function mix(a, b, t) {
      return {
        r: Math.round(a.r + (b.r - a.r) * t),
        g: Math.round(a.g + (b.g - a.g) * t),
        b: Math.round(a.b + (b.b - a.b) * t),
      };
    }

    function rgbToHex(rgb) {
      const to = (n) => String(n.toString(16)).padStart(2, "0");
      return `#${to(rgb.r)}${to(rgb.g)}${to(rgb.b)}`;
    }

    function applyTheme(primary) {
      const base = hexToRgb(primary) || hexToRgb(DEFAULT_THEME);
      const white = { r: 255, g: 255, b: 255 };
      const black = { r: 0, g: 0, b: 0 };

      const accent = rgbToHex(base);
      const accentDark = rgbToHex(mix(base, black, 0.18));
      const accentDarker = rgbToHex(mix(base, black, 0.33));
      const accentSoft = rgbToHex(mix(base, white, 0.80));
      const accentWeak = rgbToHex(mix(base, white, 0.90));
      const bg = rgbToHex(mix(base, white, 0.94));
      const border = rgbToHex(mix(base, white, 0.78));
      const ring = `rgba(${base.r},${base.g},${base.b},.20)`;

      const root = document.documentElement.style;
      root.setProperty("--accent", accent);
      root.setProperty("--accent-dark", accentDark);
      root.setProperty("--accent-darker", accentDarker);
      root.setProperty("--accent-soft", accentSoft);
      root.setProperty("--accent-weak", accentWeak);
      root.setProperty("--bg", bg);
      root.setProperty("--border", border);
      root.setProperty("--accent-ring", ring);

      swatchEl.style.background = accent;
    }

    function timeToMinutes(value) {
      const text = String(value || "").trim();
      if (!text) return 9999;
      const m = text.match(/^(\d{1,2}):(\d{2})/);
      if (!m) return 9999;
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 9999;
      return hh * 60 + mm;
    }

    function formatTimeRange(start, end) {
      const s = String(start || "").slice(0, 5);
      const e = String(end || "").slice(0, 5);
      if (s && e) return `${s} - ${e}`;
      if (s) return s;
      if (e) return e;
      return "";
    }

    function tint(hex, amount) {
      const base = hexToRgb(hex);
      if (!base) return "transparent";
      const white = { r: 255, g: 255, b: 255 };
      return rgbToHex(mix(base, white, typeof amount === "number" ? amount : 0.9));
    }

    function backgroundForColors(colors) {
      const list = Array.isArray(colors) ? colors.map(safeColor).filter(Boolean) : [];
      if (!list.length) return "transparent";

      const fills = list.map((c) => tint(c, 0.86));
      if (fills.length === 1) return fills[0];

      const n = fills.length;
      const stops = [];
      for (let i = 0; i < n; i += 1) {
        const start = (i / n) * 100;
        const end = ((i + 1) / n) * 100;
        stops.push(`${fills[i]} ${start}% ${end}%`);
      }
      return `linear-gradient(90deg, ${stops.join(", ")})`;
    }

    (async () => {
      applyTheme(getTheme());
      await loadStatus();
      await refresh();
    })();
