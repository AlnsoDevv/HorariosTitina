// HorariosUNAB — Lógica interactiva estilo HorariosUDP (100% local, sin registro)

(function () {
  // Paleta luminosa para fondo oscuro (matching HorariosUDP cyan/violet/emerald/amber/rose)
  const PALETTE = [
    "#22d3ee", // Cyan
    "#a78bfa", // Violet
    "#34d399", // Emerald
    "#fbbf24", // Amber
    "#fb7185", // Rose
    "#60a5fa", // Blue
    "#c084fc", // Purple
    "#2dd4bf", // Teal
    "#fb923c", // Orange
    "#f472b6"  // Pink
  ];

  const STORAGE_KEY = "horariounab_state_v2";
  const PDF_STORAGE_KEY = "horariounab_pdf_v1";

  const SVG_CHEVRON = `<svg class="course-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
  const SVG_TRASH = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
  const SVG_PLUS = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;

  const state = {
    dataset: null,
    isCustomPdf: false,
    schedules: [
      { id: "opt-1", name: "Opción 1", selectedByCourse: {}, colors: {} }
    ],
    activeScheduleId: "opt-1",
    expandedCourses: new Set(),
    hoverSections: null,
    showSaturday: false,
    search: "",
    filterModality: "",
    filterDay: "",
    hideConflicts: false,
    mode: "manual",
    autoSelectedCourses: new Set(),
    autoBlockedDays: new Set(),
    autoResults: [],
    autoResultIdx: 0,
    autoPreviewActive: false,
    lastRenderedCanvas: null
  };

  const el = {
    navTabs: document.querySelectorAll(".nav-tab[data-mode]"),
    btnOpenNrcsModal: document.getElementById("btnOpenNrcsModal"),
    navNrcCount: document.getElementById("navNrcCount"),

    savedTabs: document.getElementById("savedTabs"),
    btnNewScheduleTab: document.getElementById("btnNewScheduleTab"),
    btnRenameTab: document.getElementById("btnRenameTab"),
    btnToggleSaturday: document.getElementById("btnToggleSaturday"),
    btnClearSchedule: document.getElementById("btnClearSchedule"),
    pdfFileInput: document.getElementById("pdfFileInput"),
    btnUploadPdf: document.getElementById("btnUploadPdf"),
    btnOpenPhotoModal: document.getElementById("btnOpenPhotoModal"),

    appShell: document.querySelector(".app-shell"),
    uploadModal: document.getElementById("uploadModal"),
    uploadDropzone: document.getElementById("uploadDropzone"),
    uploadIdleState: document.getElementById("uploadIdleState"),
    uploadLoadingState: document.getElementById("uploadLoadingState"),
    btnSelectPdfModal: document.getElementById("btnSelectPdfModal"),
    uploadErrorMsg: document.getElementById("uploadErrorMsg"),

    statusBanner: document.getElementById("statusBanner"),
    datasetMetaText: document.getElementById("datasetMetaText"),
    btnDismissBanner: document.getElementById("btnDismissBanner"),
    conflictBanner: document.getElementById("conflictBanner"),

    splitGrid: document.querySelector(".split-grid"),
    mobilePivotBtns: document.querySelectorAll(".mobile-pivot-btn"),
    mobileCourseCount: document.getElementById("mobileCourseCount"),
    mobileSelectedCount: document.getElementById("mobileSelectedCount"),

    panelManual: document.getElementById("panelManual"),
    panelAuto: document.getElementById("panelAuto"),
    filenameChip: document.getElementById("filenameChip"),
    searchInput: document.getElementById("searchInput"),
    btnClearSearch: document.getElementById("btnClearSearch"),
    filterModality: document.getElementById("filterModality"),
    filterDay: document.getElementById("filterDay"),
    chkHideConflicts: document.getElementById("chkHideConflicts"),
    catalogCountLabel: document.getElementById("catalogCountLabel"),
    courseList: document.getElementById("courseList"),

    autoSelectedCount: document.getElementById("autoSelectedCount"),
    autoSearchInput: document.getElementById("autoSearchInput"),
    autoCourseChecklist: document.getElementById("autoCourseChecklist"),
    autoBlockedDays: document.getElementById("autoBlockedDays"),
    autoMinHour: document.getElementById("autoMinHour"),
    autoSortBy: document.getElementById("autoSortBy"),
    btnRunGenerator: document.getElementById("btnRunGenerator"),
    autoResultsBox: document.getElementById("autoResultsBox"),
    autoResultsSummary: document.getElementById("autoResultsSummary"),
    btnAutoPrev: document.getElementById("btnAutoPrev"),
    btnAutoNext: document.getElementById("btnAutoNext"),
    autoPageLabel: document.getElementById("autoPageLabel"),
    autoMetricsChips: document.getElementById("autoMetricsChips"),
    btnApplyGenerated: document.getElementById("btnApplyGenerated"),
    autoErrorBox: document.getElementById("autoErrorBox"),

    activeOptionTitle: document.getElementById("activeOptionTitle"),
    scheduleMetrics: document.getElementById("scheduleMetrics"),
    legendPills: document.getElementById("legendPills"),
    timetable: document.getElementById("timetable"),

    photoModal: document.getElementById("photoModal"),
    btnClosePhotoModal: document.getElementById("btnClosePhotoModal"),
    photoTitleInput: document.getElementById("photoTitleInput"),
    photoThemeSelect: document.getElementById("photoThemeSelect"),
    photoLayoutSelect: document.getElementById("photoLayoutSelect"),
    photoIncludeSummary: document.getElementById("photoIncludeSummary"),
    photoPreviewImg: document.getElementById("photoPreviewImg"),
    btnCopyPhoto: document.getElementById("btnCopyPhoto"),
    btnDownloadPhoto: document.getElementById("btnDownloadPhoto"),

    nrcsModal: document.getElementById("nrcsModal"),
    btnCloseNrcsModal: document.getElementById("btnCloseNrcsModal"),
    selectedNrcList: document.getElementById("selectedNrcList"),
    btnCopyNrcs: document.getElementById("btnCopyNrcs"),

    dropOverlay: document.getElementById("dropOverlay"),
    toast: document.getElementById("toast")
  };

  // ==================== HELPERS ====================
  function getActiveSchedule() {
    return state.schedules.find(s => s.id === state.activeScheduleId) || state.schedules[0];
  }

  function getCourseColor(codigo) {
    const sched = getActiveSchedule();
    if (!sched.colors[codigo]) {
      // Asignar color determinista basado en el índice del ramo en el dataset
      const idx = state.dataset ? state.dataset.courses.findIndex(c => c.codigo === codigo) : 0;
      sched.colors[codigo] = PALETTE[(idx >= 0 ? idx : Object.keys(sched.colors).length) % PALETTE.length];
    }
    return sched.colors[codigo];
  }

  function cycleCourseColor(codigo) {
    const sched = getActiveSchedule();
    const curr = getCourseColor(codigo);
    const idx = PALETTE.indexOf(curr);
    sched.colors[codigo] = PALETTE[(idx + 1) % PALETTE.length];
    saveState();
    renderAll();
    if (!el.nrcsModal.classList.contains("hidden")) renderNrcsModal();
  }

  function getSelectedItems(fromAutoPreview = false) {
    if (!state.dataset) return [];
    if (fromAutoPreview && state.autoPreviewActive && state.autoResults[state.autoResultIdx]) {
      const res = state.autoResults[state.autoResultIdx];
      const items = [];
      res.bundles.forEach((b, idx) => {
        const color = getActiveSchedule().colors[b.codigo] || PALETTE[idx % PALETTE.length];
        for (const sec of b.sections) items.push({ section: sec, color });
      });
      return items;
    }

    const sched = getActiveSchedule();
    const items = [];
    for (const [codigo, sel] of Object.entries(sched.selectedByCourse)) {
      const color = getCourseColor(codigo);
      const main = state.dataset.sectionsByNrc[sel.mainNrc];
      if (main) items.push({ section: main, color });
      if (sel.linkedNrcs) {
        for (const lNrc of Object.values(sel.linkedNrcs)) {
          const sub = state.dataset.sectionsByNrc[lNrc];
          if (sub) items.push({ section: sub, color });
        }
      }
    }
    return items;
  }

  function getSelectedSectionsExcept(excludeCodigo) {
    return getSelectedItems(false)
      .filter(it => it.section.codigo !== excludeCodigo)
      .map(it => it.section);
  }

  function detectConflicts(items) {
    const conflictingNrcs = new Set();
    const pairs = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (UnabParser.sectionsConflict(items[i].section, items[j].section)) {
          conflictingNrcs.add(items[i].section.nrc);
          conflictingNrcs.add(items[j].section.nrc);
          pairs.push([items[i].section, items[j].section]);
        }
      }
    }
    return { conflictingNrcs, pairs };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schedules: state.schedules,
        activeScheduleId: state.activeScheduleId,
        showSaturday: state.showSaturday
      }));
    } catch (e) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.schedules) && parsed.schedules.length > 0) {
        state.schedules = parsed.schedules;
        state.activeScheduleId = parsed.activeScheduleId || parsed.schedules[0].id;
      }
      if (typeof parsed.showSaturday === "boolean") {
        state.showSaturday = parsed.showSaturday;
      }
    } catch (e) {}
  }

  function savePdfToStorage(dataset) {
    try {
      if (!dataset || !Array.isArray(dataset.rawRows)) return;
      localStorage.setItem(PDF_STORAGE_KEY, JSON.stringify({
        rawRows: dataset.rawRows,
        meta: dataset.meta || {}
      }));
    } catch (e) {
      // Si el navegador no permite guardar o excede cuota, continuar sin romper nada
    }
  }

  function loadPdfFromStorage() {
    try {
      const raw = localStorage.getItem(PDF_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.rawRows) && parsed.rawRows.length > 0) {
        return UnabParser.buildDataset(parsed.rawRows, parsed.meta || {});
      }
    } catch (e) {}
    return null;
  }

  let toastTimer = null;
  function showToast(msg, duration = 2600) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), duration);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // ==================== CARGA DE DATASET ====================
  function loadDataset(dataset, persistPdf = true) {
    state.dataset = dataset;
    state.isCustomPdf = true;
    state.expandedCourses.clear();
    state.autoSelectedCourses.clear();
    state.autoResults = [];
    state.autoPreviewActive = false;

    if (persistPdf) {
      savePdfToStorage(dataset);
    }

    for (const sched of state.schedules) {
      for (const codigo of Object.keys(sched.selectedByCourse)) {
        const sel = sched.selectedByCourse[codigo];
        if (!dataset.sectionsByNrc[sel.mainNrc]) delete sched.selectedByCourse[codigo];
      }
    }
    saveState();

    el.uploadModal.classList.add("hidden");
    el.appShell.classList.remove("is-blurred");

    const m = dataset.meta;
    const careerShort = m.carrera || "Programación UNAB";
    el.datasetMetaText.textContent = `PDF cargado (${careerShort}${m.sede ? ` · ${m.sede}` : ""}${m.periodo ? ` · ${m.periodo}` : ""}): ${dataset.stats.totalCourses} ramos y ${dataset.stats.totalNrcs} NRCs verificados.`;
    el.statusBanner.classList.remove("hidden");
    el.filenameChip.textContent = m.archivo || "programacion.pdf";
    el.filenameChip.title = m.archivo || "programacion.pdf";
    el.photoTitleInput.value = `Horario ${m.periodo || ""} · ${careerShort.replace(/^UNAB\d+\s*-\s*/i, "")}`.trim();

    renderAll();
  }

  // ==================== SELECCIÓN DE SECCIONES ====================
  function toggleMainSection(codigo, nrc) {
    state.autoPreviewActive = false;
    const sched = getActiveSchedule();
    const current = sched.selectedByCourse[codigo];

    if (current && current.mainNrc === nrc) {
      delete sched.selectedByCourse[codigo];
      saveState();
      renderAll();
      return;
    }

    const mainSec = state.dataset.sectionsByNrc[nrc];
    if (!mainSec) return;

    const otherSections = getSelectedSectionsExcept(codigo);
    const linkedNrcs = {};

    for (const [tipo, options] of Object.entries(mainSec.linkedByType)) {
      if (options.length === 0) continue;
      const best = options.find(opt =>
        !UnabParser.sectionsConflict(mainSec, opt) &&
        !otherSections.some(o => UnabParser.sectionsConflict(opt, o))
      ) || options[0];
      linkedNrcs[tipo] = best.nrc;
    }

    sched.selectedByCourse[codigo] = { mainNrc: nrc, linkedNrcs };
    getCourseColor(codigo);

    const chosenSecs = [mainSec, ...Object.values(linkedNrcs).map(id => state.dataset.sectionsByNrc[id])];
    if (chosenSecs.some(s => s && s.slots.some(sl => sl.day === "SA"))) {
      state.showSaturday = true;
    }

    saveState();
    renderAll();
  }

  function selectLinkedSection(codigo, tipo, nrc) {
    state.autoPreviewActive = false;
    const sched = getActiveSchedule();
    const current = sched.selectedByCourse[codigo];
    if (!current) return;
    if (!current.linkedNrcs) current.linkedNrcs = {};
    current.linkedNrcs[tipo] = nrc;
    saveState();
    renderAll();
  }

  function removeCourse(codigo) {
    state.autoPreviewActive = false;
    const sched = getActiveSchedule();
    if (!sched.selectedByCourse[codigo]) return;
    delete sched.selectedByCourse[codigo];
    saveState();
    renderAll();
    if (!el.nrcsModal.classList.contains("hidden")) renderNrcsModal();
  }

  // ==================== RENDER: CATÁLOGO IZQUIERDO ====================
  function renderCatalog() {
    if (!state.dataset) {
      el.catalogCountLabel.textContent = "0 asignaturas";
      el.mobileCourseCount.textContent = "0";
      el.courseList.innerHTML = `<div class="empty-state">Sube un PDF de Programación Académica UNAB para ver los ramos disponibles.</div>`;
      return;
    }
    const q = state.search.trim().toLowerCase();
    const modFilter = state.filterModality;
    const dayFilter = state.filterDay;
    const hideConflicts = state.hideConflicts;
    const sched = getActiveSchedule();

    const filtered = [];
    for (const course of state.dataset.courses) {
      const otherSections = getSelectedSectionsExcept(course.codigo);
      const matchingMains = course.mainSections.filter(sec => {
        if (modFilter && sec.modalidad !== modFilter) return false;
        if (dayFilter && !sec.slots.some(s => s.day === dayFilter)) return false;
        if (hideConflicts && otherSections.some(o => UnabParser.sectionsConflict(sec, o))) return false;
        if (!q) return true;

        const linkedText = Object.values(sec.linkedByType)
          .flat()
          .map(l => `${l.nrc} ${l.profesor}`)
          .join(" ")
          .toLowerCase();
        const hay = `${course.codigo} ${course.titulo} ${sec.nrc} ${sec.seccion} ${sec.profesor} ${sec.horarioRaw} ${linkedText}`.toLowerCase();
        return hay.includes(q);
      });

      if (matchingMains.length > 0) {
        filtered.push({ course, matchingMains, otherSections });
      }
    }

    el.catalogCountLabel.textContent = `${filtered.length} ${filtered.length === 1 ? "asignatura" : "asignaturas"}`;
    el.mobileCourseCount.textContent = filtered.length;

    if (filtered.length === 0) {
      el.courseList.innerHTML = `<div class="empty-state">No se encontraron ramos con esos filtros.</div>`;
      return;
    }

    el.courseList.innerHTML = filtered.map(({ course, matchingMains, otherSections }) => {
      const sel = sched.selectedByCourse[course.codigo];
      const isExpanded = state.expandedCourses.has(course.codigo);
      const color = getCourseColor(course.codigo);
      const activeMain = sel ? state.dataset.sectionsByNrc[sel.mainNrc] : null;

      let drawerHtml = "";
      if (isExpanded) {
        drawerHtml = `<div class="course-drawer">` + matchingMains.map(sec => {
          const isSelected = sel && sel.mainNrc === sec.nrc;
          const clashesWith = otherSections.filter(o => UnabParser.sectionsConflict(sec, o));
          const hasConflict = clashesWith.length > 0;
          const linkedTypes = Object.keys(sec.linkedByType);

          const chipsHtml = sec.slots.map(s => `
            <span class="time-chip">
              <span class="type-tag">${escapeHtml(sec.tipo)}</span>
              <span>${s.day} ${s.start}–${s.end}${s.room ? ` · ${escapeHtml(s.room)}` : ""}</span>
            </span>
          `).join("");

          const modClass = sec.modalidad === "VIRTUAL" || sec.modalidad === "E-LEARNING"
            ? "virtual"
            : sec.modalidad === "BLENDED" ? "blended" : "";

          let linkedHtml = "";
          if (isSelected && linkedTypes.length > 0) {
            linkedHtml = linkedTypes.map(tipo => {
              const opts = sec.linkedByType[tipo];
              const chosenNrc = sel.linkedNrcs && sel.linkedNrcs[tipo];
              const tipoLabel = UnabParser.ACTIVITY_LABELS[tipo] || tipo;
              const optsHtml = opts.map(opt => {
                const isOptSel = chosenNrc === opt.nrc;
                const optClash = otherSections.some(o => UnabParser.sectionsConflict(opt, o));
                const slotTxt = opt.slots.map(s => `${s.day} ${s.start}–${s.end}${s.room ? ` · ${s.room}` : " · Virtual"}`).join(" ; ");
                return `
                  <div class="linked-opt ${isOptSel ? "selected" : ""} ${optClash && !isOptSel ? "conflict" : ""}"
                       data-action="select-linked"
                       data-codigo="${escapeHtml(course.codigo)}"
                       data-tipo="${escapeHtml(tipo)}"
                       data-nrc="${escapeHtml(opt.nrc)}">
                    <div class="sec-card-top">
                      <span style="font-weight:700;color:#f1f5f9;">Sec ${escapeHtml(opt.seccion)} · NRC ${escapeHtml(opt.nrc)}</span>
                      <span>
                        ${isOptSel ? `<span class="pill-activa">Elegida</span>` : ""}
                        ${optClash ? `<span class="pill-conflict">Tope</span>` : ""}
                      </span>
                    </div>
                    <div style="color:#94a3b8;">${escapeHtml(slotTxt)}</div>
                    <div style="color:#64748b;">${escapeHtml(opt.profesor)} · ${opt.vacantes} vac.</div>
                  </div>
                `;
              }).join("");

              return `
                <div class="linked-wrap">
                  <div class="linked-heading">${escapeHtml(tipoLabel)} (${escapeHtml(tipo)}) ligada — elige 1:</div>
                  ${optsHtml}
                </div>
              `;
            }).join("");
          }

          return `
            <div class="sec-card ${isSelected ? "active" : ""} ${hasConflict && !isSelected ? "conflict" : ""}"
                 data-hover-nrc="${escapeHtml(sec.nrc)}">
              <div class="sec-card-top">
                <div class="sec-title-left">
                  <span class="sec-label">Sec ${escapeHtml(sec.seccion)}</span>
                  ${isSelected ? `<span class="pill-activa">Activa</span>` : ""}
                  ${hasConflict ? `<span class="pill-conflict" title="Tope con ${escapeHtml(clashesWith.map(c => c.codigo).join(", "))}">Tope</span>` : ""}
                </div>
                <span class="pill-nrc">NRC ${escapeHtml(sec.nrc)}</span>
              </div>

              <div class="sec-prof">${escapeHtml(sec.profesor)} <span style="color:#64748b;">· ${sec.vacantes} vac.</span></div>

              <div class="sec-chips">
                ${chipsHtml}
                ${sec.modalidad !== "PRESENCIAL" ? `<span class="mod-tag ${modClass}">${escapeHtml(sec.modalidad)}</span>` : ""}
                ${linkedTypes.length > 0 ? `<span class="chip-linked-tag">+ ${linkedTypes.join("/")} ligado</span>` : ""}
              </div>

              ${linkedHtml}

              <button type="button"
                      class="btn-sec-action ${isSelected ? "remove" : ""}"
                      data-action="toggle-main"
                      data-codigo="${escapeHtml(course.codigo)}"
                      data-nrc="${escapeHtml(sec.nrc)}">
                ${isSelected ? `${SVG_TRASH}<span>Quitar ramo</span>` : `${SVG_PLUS}<span>Tomar sección</span>`}
              </button>
            </div>
          `;
        }).join("") + `</div>`;
      }

      return `
        <div class="course-row ${isExpanded ? "expanded" : ""}">
          <button type="button" class="course-trigger" data-action="toggle-course" data-codigo="${escapeHtml(course.codigo)}">
            <div class="course-trigger-left">
              <span class="course-dot" style="background:${color};"></span>
              <div style="min-width:0;">
                <div class="course-name">${escapeHtml(course.titulo)}</div>
                <div class="course-sub">
                  <span class="mono-code">${escapeHtml(course.codigo)}</span>
                  <span>· ${matchingMains.length} sec.</span>
                  ${activeMain ? `<span class="chip-sec-active">Sec ${escapeHtml(activeMain.seccion)}</span>` : ""}
                  ${course.hasLinked && !activeMain ? `<span class="chip-linked-tag">Ligado</span>` : ""}
                </div>
              </div>
            </div>
            ${SVG_CHEVRON}
          </button>
          ${drawerHtml}
        </div>
      `;
    }).join("");
  }

  // ==================== RENDER: GENERADOR AUTO ====================
  function renderAutoChecklist() {
    if (!state.dataset) {
      el.autoSelectedCount.textContent = "0";
      el.autoCourseChecklist.innerHTML = `<div class="empty-state">Sube un PDF primero para usar el generador.</div>`;
      return;
    }
    const q = el.autoSearchInput.value.trim().toLowerCase();
    const courses = state.dataset.courses.filter(c =>
      !q || `${c.codigo} ${c.titulo}`.toLowerCase().includes(q)
    );
    el.autoSelectedCount.textContent = state.autoSelectedCourses.size;

    el.autoCourseChecklist.innerHTML = courses.map(c => {
      const checked = state.autoSelectedCourses.has(c.codigo);
      return `
        <label class="auto-item ${checked ? "checked" : ""}">
          <input type="checkbox" data-auto-course="${escapeHtml(c.codigo)}" ${checked ? "checked" : ""} />
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            <strong class="mono-code" style="color:#e2e8f0;">${escapeHtml(c.codigo)}</strong> · ${escapeHtml(c.titulo)}
          </span>
        </label>
      `;
    }).join("");
  }

  function runAutoGenerator() {
    if (!state.dataset) return;
    const codes = Array.from(state.autoSelectedCourses);
    el.autoErrorBox.classList.add("hidden");

    if (codes.length === 0) {
      el.autoErrorBox.textContent = "Marca al menos 1 ramo arriba para generar combinaciones.";
      el.autoErrorBox.classList.remove("hidden");
      el.autoResultsBox.classList.add("hidden");
      state.autoPreviewActive = false;
      renderTimetable();
      return;
    }

    const filters = {
      blockedDays: state.autoBlockedDays,
      minStartMin: parseInt(el.autoMinHour.value, 10) || 0,
      sortBy: el.autoSortBy.value || "compact"
    };

    const { results, reason } = UnabParser.generateSchedules(state.dataset, codes, filters, 150);
    state.autoResults = results;
    state.autoResultIdx = 0;

    if (results.length === 0) {
      el.autoErrorBox.textContent = reason;
      el.autoErrorBox.classList.remove("hidden");
      el.autoResultsBox.classList.add("hidden");
      state.autoPreviewActive = false;
      renderTimetable();
      return;
    }

    state.autoPreviewActive = true;
    const hasSat = results[0].bundles.some(b => b.sections.some(s => s.slots.some(sl => sl.day === "SA")));
    if (hasSat) state.showSaturday = true;

    renderAutoResultsBar();
    renderTimetable();
    renderHeaderAndTabs();
    showToast(`Se encontraron ${results.length} horarios sin topes.`);
  }

  function renderAutoResultsBar() {
    if (!state.autoPreviewActive || state.autoResults.length === 0) {
      el.autoResultsBox.classList.add("hidden");
      return;
    }
    el.autoResultsBox.classList.remove("hidden");
    const total = state.autoResults.length;
    const idx = state.autoResultIdx;
    const m = state.autoResults[idx].metrics;

    el.autoResultsSummary.textContent = `${total} ${total === 1 ? "opción" : "opciones"}`;
    el.autoPageLabel.textContent = `${idx + 1} / ${total}`;

    const gapHrs = (m.gapMins / 60).toFixed(1).replace(".0", "");
    el.autoMetricsChips.innerHTML = `
      <span class="filename-chip">${m.daysCount} días</span>
      <span class="filename-chip">${gapHrs}h ventanas</span>
      <span class="filename-chip">${UnabParser.minToTime(m.earliestStart)}–${UnabParser.minToTime(m.latestEnd)}</span>
    `;
  }

  function applyGeneratedSchedule() {
    const current = state.autoResults[state.autoResultIdx];
    if (!current) return;

    const sched = getActiveSchedule();
    sched.selectedByCourse = {};
    current.bundles.forEach((b, idx) => {
      const linkedNrcs = {};
      for (const l of b.linked) linkedNrcs[l.tipo] = l.nrc;
      sched.selectedByCourse[b.codigo] = { mainNrc: b.main.nrc, linkedNrcs };
      if (!sched.colors[b.codigo]) sched.colors[b.codigo] = PALETTE[idx % PALETTE.length];
    });

    state.autoPreviewActive = false;
    saveState();
    switchMode("manual");
    renderAll();
    showToast("Horario aplicado correctamente.");
  }

  // ==================== RENDER: GRILLA SEMANAL ESTILO HORARIOSUDP ====================
  function getActiveDays(items) {
    const hasSat = state.showSaturday || items.some(it => it.section.slots.some(s => s.day === "SA"));
    return hasSat ? ["LU", "MA", "MI", "JU", "VI", "SA"] : ["LU", "MA", "MI", "JU", "VI"];
  }

  function renderTimetable() {
    const items = getSelectedItems(true);
    const previewItems = [];

    if (state.hoverSections && !state.autoPreviewActive) {
      for (const sec of state.hoverSections) {
        if (!items.some(i => i.section.nrc === sec.nrc)) {
          previewItems.push({ section: sec, color: getCourseColor(sec.codigo), isPreview: true });
        }
      }
    }

    const allItems = [...items.map(i => ({ ...i, isPreview: false })), ...previewItems];
    const days = getActiveDays(allItems);
    const modules = UnabParser.getActiveModules(allItems);
    const { conflictingNrcs } = detectConflicts(items);

    el.btnToggleSaturday.classList.toggle("is-active", days.includes("SA"));

    const rowH = 44;
    const rowGap = 4;
    const colsTemplate = `94px repeat(${days.length}, minmax(0, 1fr))`;
    const rowsTemplate = `repeat(${modules.length}, ${rowH}px)`;

    // Cabecera de días
    let html = `<div class="tt-days-row" style="grid-template-columns:${colsTemplate};">`;
    html += `<div class="tt-hora-label">MÓDULO</div>`;
    for (const d of days) {
      html += `<div class="tt-day-pill">${UnabParser.DAY_LABELS[d]}</div>`;
    }
    html += `</div>`;

    // Matriz de módulos exactos UNAB (M1..M12/M13) + overlay alineado al píxel
    html += `<div class="tt-matrix" style="grid-template-columns:${colsTemplate};">`;

    // Columna izquierda con horas exactas del PDF
    html += `<div class="tt-time-stack" style="grid-template-rows:${rowsTemplate};">`;
    for (const m of modules) {
      html += `
        <div class="tt-time-cell">
          <span class="tt-block-tag">${m.id}</span>
          <div class="tt-block-times">
            <span class="tt-block-start">${m.start}</span>
            <span class="tt-block-end">${m.end}</span>
          </div>
        </div>
      `;
    }
    html += `</div>`;

    // Columnas de días
    for (const day of days) {
      const dayBlocks = [];
      for (const item of allItems) {
        for (const slot of item.section.slots) {
          if (slot.day === day) dayBlocks.push({ ...item, slot });
        }
      }
      dayBlocks.sort((a, b) => a.slot.startMin - b.slot.startMin);

      // Columnas paralelas en caso de tope
      const cols = [];
      for (const blk of dayBlocks) {
        let placed = false;
        for (const col of cols) {
          if (col[col.length - 1].slot.endMin <= blk.slot.startMin) {
            col.push(blk);
            placed = true;
            break;
          }
        }
        if (!placed) cols.push([blk]);
      }

      const numCols = Math.max(1, cols.length);

      html += `<div class="tt-day-column" style="grid-template-rows:${rowsTemplate};">`;
      for (let r = 0; r < modules.length; r++) {
        html += `<div class="tt-empty-slot"></div>`;
      }

      html += `<div class="tt-events-layer">`;
      cols.forEach((col, cIdx) => {
        for (const blk of col) {
          const { section, color, slot, isPreview } = blk;
          const { startPos, endPos } = UnabParser.getSlotModuleBounds(slot, modules);
          const { top, height } = UnabParser.calcBlockPx(startPos, endPos, rowH, rowGap);
          const widthPct = 100 / numCols;
          const leftPct = cIdx * widthPct;

          const isConf = !isPreview && conflictingNrcs.has(section.nrc);
          const canRemove = !isPreview && !state.autoPreviewActive;
          const roomTxt = slot.room || section.modalidad;

          html += `
            <div class="tt-event ${isPreview ? "is-preview" : ""} ${isConf ? "is-conflict" : ""} ${canRemove ? "can-remove" : ""}"
                 ${canRemove ? `data-remove-course="${escapeHtml(section.codigo)}"` : ""}
                 style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px;left:calc(${leftPct}% + 1px);width:calc(${widthPct}% - 2px);background:${hexToRgba(color, 0.15)};border-color:${hexToRgba(color, 0.44)};"
                 title="${escapeHtml(`${section.codigo} (${section.tipo}) · NRC ${section.nrc}\n${section.titulo}\n${slot.day} ${slot.start}–${slot.end} · ${roomTxt}\nProf: ${section.profesor}`)}">
              <div class="tt-event-stripe" style="background:${color};"></div>
              <div>
                <div class="tt-event-top">
                  <div class="tt-event-title">${escapeHtml(section.titulo)}</div>
                  <span class="tt-event-type">${escapeHtml(section.tipo)}</span>
                </div>
                ${height >= 68 ? `<div class="tt-event-prof">${escapeHtml(section.profesor)}</div>` : ""}
              </div>
              <div class="tt-event-bottom">
                <span class="tt-event-room">${slot.start}–${slot.end} · ${escapeHtml(roomTxt)}</span>
                <span class="tt-event-nrc-pill">${escapeHtml(section.nrc)}</span>
              </div>
              ${canRemove ? `<div class="tt-event-hover-hint">Quitar ramo</div>` : ""}
            </div>
          `;
        }
      });
      html += `</div>`; // events-layer
      html += `</div>`; // day-column
    }

    html += `</div>`; // tt-matrix
    el.timetable.innerHTML = html;
  }

  // ==================== RENDER: TABS, HEADER DE GRILLA Y MODALS ====================
  function renderHeaderAndTabs() {
    const sched = getActiveSchedule();
    const items = getSelectedItems(true);

    // Tabs de opciones
    el.savedTabs.innerHTML = state.schedules.map(s => {
      const isActive = s.id === state.activeScheduleId;
      const count = Object.keys(s.selectedByCourse).length;
      return `
        <div class="option-tab ${isActive ? "active" : ""}" data-tab-id="${escapeHtml(s.id)}">
          <span>${escapeHtml(s.name)}</span>
          <span class="option-count">${count}</span>
          ${state.schedules.length > 1 ? `<button type="button" class="option-close" data-delete-tab="${escapeHtml(s.id)}" title="Eliminar">✕</button>` : ""}
        </div>
      `;
    }).join("");

    // Título y métricas en cabecera de grilla
    el.activeOptionTitle.textContent = state.autoPreviewActive
      ? `Vista previa (${state.autoResultIdx + 1}/${state.autoResults.length})`
      : sched.name;

    const uniqueCodes = [];
    const seen = new Set();
    let totalMins = 0;
    for (const it of items) {
      if (!seen.has(it.section.codigo)) {
        seen.add(it.section.codigo);
        uniqueCodes.push(it);
      }
      for (const s of it.section.slots) totalMins += (s.endMin - s.startMin);
    }

    const hrsStr = (totalMins / 60).toFixed(1).replace(".0", "");
    el.scheduleMetrics.textContent = `${uniqueCodes.length} ${uniqueCodes.length === 1 ? "ramo" : "ramos"} · ${items.length} NRCs · ${hrsStr} hrs`;
    el.navNrcCount.textContent = items.length;
    el.mobileSelectedCount.textContent = uniqueCodes.length;

    // Leyenda derecha en cabecera de grilla (clic para cambiar color)
    if (uniqueCodes.length === 0) {
      el.legendPills.innerHTML = `<span class="legend-empty">Selecciona ramos en el panel izquierdo para armar tu horario</span>`;
    } else {
      el.legendPills.innerHTML = uniqueCodes.map(({ section, color }) => `
        <button type="button" class="legend-chip" data-cycle-color="${escapeHtml(section.codigo)}" title="Clic para cambiar color del ramo">
          <span class="course-dot" style="background:${color};margin-top:0;"></span>
          <span>${escapeHtml(section.titulo)}</span>
          <span class="legend-chip-sec">Sec ${escapeHtml(section.seccion)}</span>
        </button>
      `).join("");
    }

    // Banner de topes
    const { pairs } = detectConflicts(items);
    if (pairs.length > 0) {
      const f = pairs[0];
      el.conflictBanner.textContent = `Tope de horario detectado: ${f[0].codigo} (NRC ${f[0].nrc}) choca con ${f[1].codigo} (NRC ${f[1].nrc})${pairs.length > 1 ? ` y ${pairs.length - 1} más` : ""}.`;
      el.conflictBanner.classList.remove("hidden");
    } else {
      el.conflictBanner.classList.add("hidden");
    }
  }

  function renderNrcsModal() {
    const items = getSelectedItems(true);
    if (items.length === 0) {
      el.selectedNrcList.innerHTML = `<div class="empty-state">Aún no has agregado ramos a tu horario.</div>`;
      return;
    }

    const sorted = [...items].sort((a, b) =>
      a.section.codigo.localeCompare(b.section.codigo) || a.section.tipo.localeCompare(b.section.tipo)
    );

    el.selectedNrcList.innerHTML = sorted.map(({ section, color }) => {
      const slotsTxt = section.slots.map(s => `${s.day} ${s.start}–${s.end}${s.room ? ` (${s.room})` : " (Virtual)"}`).join(" ; ");
      return `
        <div class="nrc-modal-row">
          <div class="nrc-row-left">
            <button type="button" class="color-dot-btn" style="background:${color};" data-cycle-color="${escapeHtml(section.codigo)}" title="Cambiar color"></button>
            <div style="min-width:0;">
              <div class="nrc-row-title">${escapeHtml(section.titulo)} <span class="mono-code" style="font-weight:500;">(${escapeHtml(section.codigo)} · ${escapeHtml(section.tipo)} Sec ${escapeHtml(section.seccion)})</span></div>
              <div class="nrc-row-sub">${escapeHtml(section.profesor)} · ${escapeHtml(slotsTxt)}</div>
            </div>
          </div>
          <span class="pill-nrc">NRC ${escapeHtml(section.nrc)}</span>
        </div>
      `;
    }).join("");
  }

  function renderAll() {
    renderHeaderAndTabs();
    renderCatalog();
    renderAutoChecklist();
    renderTimetable();
  }

  // ==================== MODAL EXPORTAR PNG ====================
  function openPhotoModal() {
    const items = getSelectedItems(true);
    if (items.length === 0) {
      showToast("Agrega al menos un ramo antes de exportar tu horario.");
      return;
    }
    el.photoModal.classList.remove("hidden");
    updatePhotoPreview();
  }

  function updatePhotoPreview() {
    const items = getSelectedItems(true);
    const days = getActiveDays(items);
    const m = state.dataset.meta;
    const subtitle = [m.carrera, m.sede, m.periodo ? `Período ${m.periodo}` : ""].filter(Boolean).join(" · ");

    const canvas = ScheduleExporter.renderScheduleCanvas({
      selectedSections: items,
      days,
      title: el.photoTitleInput.value.trim() || "Mi Horario UNAB",
      subtitle,
      themeKey: el.photoThemeSelect.value,
      layout: el.photoLayoutSelect.value,
      includeSummary: el.photoIncludeSummary.checked
    });

    state.lastRenderedCanvas = canvas;
    el.photoPreviewImg.src = canvas.toDataURL("image/png");
  }

  function setUploadModalLoading(isLoading, errorText = "") {
    el.uploadIdleState.classList.toggle("hidden", isLoading);
    el.uploadLoadingState.classList.toggle("hidden", !isLoading);
    if (errorText) {
      el.uploadErrorMsg.textContent = errorText;
      el.uploadErrorMsg.classList.remove("hidden");
    } else {
      el.uploadErrorMsg.classList.add("hidden");
    }
  }

  // ==================== SUBIR PDF ====================
  async function handlePdfFile(file) {
    if (!file || !file.name.toLowerCase().endsWith(".pdf")) {
      const msg = "Sube un archivo PDF válido de Programación Académica UNAB.";
      if (!state.dataset) setUploadModalLoading(false, msg);
      showToast(msg);
      return;
    }
    if (!state.dataset) setUploadModalLoading(true);
    else showToast("Procesando PDF de Programación Académica...", 4000);

    try {
      if (typeof pdfjsLib !== "undefined" && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      }
      const dataset = await UnabParser.parseUnabPdfFile(file);
      setUploadModalLoading(false);
      loadDataset(dataset);
      showToast(`PDF cargado: ${dataset.stats.totalCourses} ramos y ${dataset.stats.totalNrcs} NRCs.`, 3500);
    } catch (err) {
      console.error(err);
      const msg = err.message || "Error al procesar el PDF.";
      if (!state.dataset) setUploadModalLoading(false, msg);
      showToast(msg, 4500);
    }
  }

  // ==================== CAMBIO DE MODO ====================
  function switchMode(mode) {
    state.mode = mode;
    el.navTabs.forEach(btn => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    el.panelManual.classList.toggle("hidden", mode !== "manual");
    el.panelAuto.classList.toggle("hidden", mode !== "auto");

    if (mode === "manual" && state.autoPreviewActive) {
      state.autoPreviewActive = false;
      renderTimetable();
      renderHeaderAndTabs();
    }
  }

  // ==================== EVENTOS ====================
  function bindEvents() {
    el.navTabs.forEach(btn => btn.addEventListener("click", () => switchMode(btn.dataset.mode)));

    el.btnDismissBanner.addEventListener("click", () => el.statusBanner.classList.add("hidden"));

    // Pivot móvil
    el.mobilePivotBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        const pane = btn.dataset.mobilePane;
        el.mobilePivotBtns.forEach(b => b.classList.toggle("active", b === btn));
        el.splitGrid.setAttribute("data-mobile-active", pane);
      });
    });

    // Filtros catálogo
    el.searchInput.addEventListener("input", () => {
      state.search = el.searchInput.value;
      el.btnClearSearch.classList.toggle("hidden", !state.search);
      renderCatalog();
    });

    el.btnClearSearch.addEventListener("click", () => {
      el.searchInput.value = "";
      state.search = "";
      el.btnClearSearch.classList.add("hidden");
      renderCatalog();
    });

    el.filterModality.addEventListener("change", () => { state.filterModality = el.filterModality.value; renderCatalog(); });
    el.filterDay.addEventListener("change", () => { state.filterDay = el.filterDay.value; renderCatalog(); });
    el.chkHideConflicts.addEventListener("change", () => { state.hideConflicts = el.chkHideConflicts.checked; renderCatalog(); });

    // Clics y hover en catálogo
    el.courseList.addEventListener("click", (e) => {
      const linkedEl = e.target.closest("[data-action='select-linked']");
      if (linkedEl) {
        e.stopPropagation();
        selectLinkedSection(linkedEl.dataset.codigo, linkedEl.dataset.tipo, linkedEl.dataset.nrc);
        return;
      }

      const mainBtn = e.target.closest("[data-action='toggle-main']");
      if (mainBtn) {
        e.stopPropagation();
        toggleMainSection(mainBtn.dataset.codigo, mainBtn.dataset.nrc);
        return;
      }

      const courseBtn = e.target.closest("[data-action='toggle-course']");
      if (courseBtn) {
        const code = courseBtn.dataset.codigo;
        if (state.expandedCourses.has(code)) state.expandedCourses.delete(code);
        else state.expandedCourses.add(code);
        renderCatalog();
      }
    });

    el.courseList.addEventListener("mouseover", (e) => {
      const linkedEl = e.target.closest("[data-action='select-linked']");
      if (linkedEl) {
        const sec = state.dataset.sectionsByNrc[linkedEl.dataset.nrc];
        if (sec) { state.hoverSections = [sec]; renderTimetable(); }
        return;
      }
      const card = e.target.closest("[data-hover-nrc]");
      if (card) {
        const sec = state.dataset.sectionsByNrc[card.dataset.hoverNrc];
        if (sec) {
          const preview = [sec];
          for (const opts of Object.values(sec.linkedByType)) {
            if (opts[0]) preview.push(opts[0]);
          }
          state.hoverSections = preview;
          renderTimetable();
        }
      }
    });

    el.courseList.addEventListener("mouseleave", () => {
      if (state.hoverSections) { state.hoverSections = null; renderTimetable(); }
    });

    // Generador automático
    el.autoSearchInput.addEventListener("input", renderAutoChecklist);
    el.autoCourseChecklist.addEventListener("change", (e) => {
      const chk = e.target.closest("input[data-auto-course]");
      if (!chk) return;
      if (chk.checked) state.autoSelectedCourses.add(chk.dataset.autoCourse);
      else state.autoSelectedCourses.delete(chk.dataset.autoCourse);
      renderAutoChecklist();
    });

    el.autoBlockedDays.addEventListener("click", (e) => {
      const pill = e.target.closest(".day-pill");
      if (!pill) return;
      const d = pill.dataset.day;
      if (state.autoBlockedDays.has(d)) { state.autoBlockedDays.delete(d); pill.classList.remove("blocked"); }
      else { state.autoBlockedDays.add(d); pill.classList.add("blocked"); }
    });

    el.btnRunGenerator.addEventListener("click", runAutoGenerator);
    el.btnAutoPrev.addEventListener("click", () => {
      if (!state.autoResults.length) return;
      state.autoResultIdx = (state.autoResultIdx - 1 + state.autoResults.length) % state.autoResults.length;
      renderAutoResultsBar(); renderTimetable(); renderHeaderAndTabs();
    });
    el.btnAutoNext.addEventListener("click", () => {
      if (!state.autoResults.length) return;
      state.autoResultIdx = (state.autoResultIdx + 1) % state.autoResults.length;
      renderAutoResultsBar(); renderTimetable(); renderHeaderAndTabs();
    });
    el.btnApplyGenerated.addEventListener("click", applyGeneratedSchedule);

    // Opciones de horario (tabs, nueva, renombrar, sábado, limpiar)
    el.savedTabs.addEventListener("click", (e) => {
      const del = e.target.closest("[data-delete-tab]");
      if (del) {
        e.stopPropagation();
        if (state.schedules.length <= 1) return;
        state.schedules = state.schedules.filter(s => s.id !== del.dataset.deleteTab);
        if (state.activeScheduleId === del.dataset.deleteTab) state.activeScheduleId = state.schedules[0].id;
        saveState(); renderAll();
        return;
      }
      const tab = e.target.closest("[data-tab-id]");
      if (tab) {
        state.autoPreviewActive = false;
        state.activeScheduleId = tab.dataset.tabId;
        saveState(); renderAll();
      }
    });

    el.btnNewScheduleTab.addEventListener("click", () => {
      const num = state.schedules.length + 1;
      const id = "opt-" + Date.now();
      state.schedules.push({ id, name: `Opción ${num}`, selectedByCourse: {}, colors: {} });
      state.activeScheduleId = id;
      state.autoPreviewActive = false;
      saveState(); renderAll();
      showToast(`Creada "Opción ${num}".`);
    });

    el.btnRenameTab.addEventListener("click", () => {
      const sched = getActiveSchedule();
      const next = prompt("Nuevo nombre para esta opción de horario:", sched.name);
      if (next && next.trim()) {
        sched.name = next.trim().slice(0, 28);
        saveState(); renderHeaderAndTabs();
      }
    });

    el.btnToggleSaturday.addEventListener("click", () => {
      state.showSaturday = !state.showSaturday;
      saveState();
      renderTimetable();
    });

    el.btnClearSchedule.addEventListener("click", () => {
      const sched = getActiveSchedule();
      if (Object.keys(sched.selectedByCourse).length === 0) return;
      sched.selectedByCourse = {};
      state.autoPreviewActive = false;
      saveState(); renderAll();
      showToast("Horario limpiado.");
    });

    // Delegación global: quitar ramo desde la grilla o cambiar color desde leyenda/modal
    document.addEventListener("click", (e) => {
      const rem = e.target.closest("[data-remove-course]");
      if (rem) { e.stopPropagation(); removeCourse(rem.dataset.removeCourse); return; }
      const col = e.target.closest("[data-cycle-color]");
      if (col) { cycleCourseColor(col.dataset.cycleColor); }
    });

    // Modal Mis NRCs
    el.btnOpenNrcsModal.addEventListener("click", () => {
      renderNrcsModal();
      el.nrcsModal.classList.remove("hidden");
    });
    el.btnCloseNrcsModal.addEventListener("click", () => el.nrcsModal.classList.add("hidden"));
    el.nrcsModal.addEventListener("click", (e) => {
      if (e.target === el.nrcsModal) el.nrcsModal.classList.add("hidden");
    });

    el.btnCopyNrcs.addEventListener("click", async () => {
      const items = getSelectedItems(true);
      if (items.length === 0) { showToast("No hay NRCs seleccionados."); return; }
      const lines = items.map(i => `${i.section.nrc} — ${i.section.codigo} ${i.section.tipo} Sec ${i.section.seccion} (${i.section.titulo})`);
      const text = `Mis NRCs UNAB:\n${lines.join("\n")}\n\nLista rápida: ${items.map(i => i.section.nrc).join(", ")}`;
      try {
        await navigator.clipboard.writeText(text);
        showToast("NRCs copiados al portapapeles.");
      } catch (err) {
        prompt("Copia tus NRCs:", items.map(i => i.section.nrc).join(", "));
      }
    });

    // Modal Exportar PNG
    el.btnOpenPhotoModal.addEventListener("click", openPhotoModal);
    el.btnClosePhotoModal.addEventListener("click", () => el.photoModal.classList.add("hidden"));
    el.photoModal.addEventListener("click", (e) => {
      if (e.target === el.photoModal) el.photoModal.classList.add("hidden");
    });

    [el.photoTitleInput, el.photoThemeSelect, el.photoLayoutSelect, el.photoIncludeSummary].forEach(c => {
      c.addEventListener("input", updatePhotoPreview);
      c.addEventListener("change", updatePhotoPreview);
    });

    el.btnDownloadPhoto.addEventListener("click", () => {
      if (!state.lastRenderedCanvas) updatePhotoPreview();
      const safeName = (el.photoTitleInput.value.trim() || "mi-horario-unab")
        .toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
      ScheduleExporter.downloadCanvasPng(state.lastRenderedCanvas, `${safeName}.png`);
      showToast("Foto descargada en alta calidad (PNG).");
    });

    el.btnCopyPhoto.addEventListener("click", async () => {
      if (!state.lastRenderedCanvas) updatePhotoPreview();
      try {
        await ScheduleExporter.copyCanvasToClipboard(state.lastRenderedCanvas);
        showToast("Foto copiada al portapapeles.");
      } catch (err) {
        showToast(err.message, 4000);
      }
    });

    // Subir PDF (nativo vía <label for="pdfFileInput"> + drag & drop)
    el.uploadDropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.pdfFileInput.click(); }
    });
    el.uploadDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.uploadDropzone.classList.add("is-dragover");
    });
    el.uploadDropzone.addEventListener("dragleave", () => {
      el.uploadDropzone.classList.remove("is-dragover");
    });
    el.uploadDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.uploadDropzone.classList.remove("is-dragover");
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handlePdfFile(f);
    });

    el.pdfFileInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handlePdfFile(f);
      el.pdfFileInput.value = "";
    });

    let dragCounter = 0;
    window.addEventListener("dragenter", (e) => {
      if (!el.uploadModal.classList.contains("hidden")) return;
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files")) {
        dragCounter++;
        el.dropOverlay.classList.remove("hidden");
      }
    });
    window.addEventListener("dragleave", () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) el.dropOverlay.classList.add("hidden");
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragCounter = 0;
      el.dropOverlay.classList.add("hidden");
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handlePdfFile(f);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        el.photoModal.classList.add("hidden");
        el.nrcsModal.classList.add("hidden");
      }
    });
  }

  function init() {
    loadState();
    bindEvents();
    const savedDataset = loadPdfFromStorage();
    if (savedDataset) {
      // Restaurar automáticamente el último PDF y todos los horarios guardados en el navegador
      loadDataset(savedDataset, false);
    } else {
      // Primera vez sin PDF guardado: esperar que el usuario suba su PDF
      el.appShell.classList.add("is-blurred");
      el.uploadModal.classList.remove("hidden");
      renderAll();
    }
  }

  init();
})();
