// Motor de parseo de PDFs UNAB, normalización de datos, detección de topes y generador automático de horarios

(function (global) {
  const DAYS_ORDER = ["LU", "MA", "MI", "JU", "VI", "SA", "DO"];
  const DAY_LABELS = {
    LU: "Lunes",
    MA: "Martes",
    MI: "Miércoles",
    JU: "Jueves",
    VI: "Viernes",
    SA: "Sábado",
    DO: "Domingo"
  };

  const ACTIVITY_LABELS = {
    TEO: "Teoría",
    AYU: "Ayudantía",
    TAL: "Taller",
    TER: "Terreno",
    LAB: "Laboratorio",
    CLI: "Clínica",
    PRA: "Práctica",
    SEM: "Seminario"
  };

  // Módulos horarios oficiales UNAB (45 min de clase + 10 min de recreo)
  // Coinciden exactamente con todas las horas del PDF (08:30, 09:25, 10:20, 11:15, ..., 19:20+)
  const UNAB_MODULES = [
    { id: "M1",  start: "08:30", end: "09:15", startMin: 510,  endMin: 555  },
    { id: "M2",  start: "09:25", end: "10:10", startMin: 565,  endMin: 610  },
    { id: "M3",  start: "10:20", end: "11:05", startMin: 620,  endMin: 665  },
    { id: "M4",  start: "11:15", end: "12:00", startMin: 675,  endMin: 720  },
    { id: "M5",  start: "12:10", end: "12:55", startMin: 730,  endMin: 775  },
    { id: "M6",  start: "13:05", end: "13:50", startMin: 785,  endMin: 830  },
    { id: "M7",  start: "14:00", end: "14:45", startMin: 840,  endMin: 885  },
    { id: "M8",  start: "14:55", end: "15:40", startMin: 895,  endMin: 940  },
    { id: "M9",  start: "15:50", end: "16:35", startMin: 950,  endMin: 995  },
    { id: "M10", start: "16:45", end: "17:30", startMin: 1005, endMin: 1050 },
    { id: "M11", start: "17:40", end: "18:25", startMin: 1060, endMin: 1105 },
    { id: "M12", start: "18:35", end: "19:20", startMin: 1115, endMin: 1160 },
    { id: "M13", start: "19:30", end: "20:15", startMin: 1170, endMin: 1215 },
    { id: "M14", start: "20:25", end: "21:10", startMin: 1225, endMin: 1270 },
    { id: "M15", start: "21:20", end: "22:05", startMin: 1280, endMin: 1325 }
  ];

  function getActiveModules(items) {
    let maxEnd = 1160; // M12 (19:20) por defecto
    if (Array.isArray(items)) {
      for (const it of items) {
        const sec = it.section || it;
        if (!sec || !sec.slots) continue;
        for (const s of sec.slots) {
          if (s.endMin > maxEnd) maxEnd = s.endMin;
        }
      }
    }
    let count = 12;
    while (count < UNAB_MODULES.length && UNAB_MODULES[count - 1].endMin < maxEnd) {
      count++;
    }
    return UNAB_MODULES.slice(0, count);
  }

  function getSlotModuleBounds(slot, modules) {
    const n = modules.length;
    let startPos = 0;
    let endPos = n;

    // Posición de inicio exacta
    if (slot.startMin <= modules[0].startMin) {
      startPos = 0;
    } else {
      startPos = n - 1;
      for (let i = 0; i < n; i++) {
        const m = modules[i];
        if (slot.startMin <= m.startMin) {
          startPos = i;
          break;
        }
        if (slot.startMin <= m.endMin) {
          startPos = i + (slot.startMin - m.startMin) / (m.endMin - m.startMin);
          break;
        }
        // Si cae en el recreo de 10 min entre módulo i y módulo i+1, alinear al inicio de i+1
        if (i + 1 < n && slot.startMin < modules[i + 1].startMin) {
          startPos = i + 1;
          break;
        }
      }
    }

    // Posición de término exacta
    if (slot.endMin >= modules[n - 1].endMin) {
      endPos = n;
    } else {
      endPos = 1;
      for (let i = 0; i < n; i++) {
        const m = modules[i];
        if (slot.endMin <= m.startMin) {
          endPos = i;
          break;
        }
        if (slot.endMin <= m.endMin) {
          const frac = (slot.endMin - m.startMin) / (m.endMin - m.startMin);
          endPos = frac >= 0.96 ? i + 1 : i + frac;
          break;
        }
        if (i + 1 < n && slot.endMin <= modules[i + 1].startMin) {
          endPos = i + 1;
          break;
        }
      }
    }

    if (endPos <= startPos) endPos = Math.min(n, startPos + 1);
    return { startPos, endPos };
  }

  function calcBlockPx(startPos, endPos, rowH, gap) {
    const pitch = rowH + gap;
    const sFloor = Math.floor(startPos);
    const sFrac = startPos - sFloor;
    const top = sFloor * pitch + sFrac * rowH;

    const eFloor = Math.floor(endPos);
    const eFrac = endPos - eFloor;
    const bottom = eFrac < 0.001
      ? eFloor * pitch - gap
      : eFloor * pitch + eFrac * rowH;

    return { top, height: Math.max(28, bottom - top) };
  }

  function timeToMin(hhmm) {
    const parts = String(hhmm).trim().split(":");
    if (parts.length !== 2) return 0;
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  }

  function minToTime(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }

  function stripAccents(str) {
    return String(str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function normalizeActivityType(raw) {
    const clean = stripAccents(String(raw || "")).toUpperCase().replace(/[^A-Z]/g, "");
    if (!clean) return "TEO";
    if (clean.startsWith("TEO")) return "TEO";
    if (clean.startsWith("AYU")) return "AYU";
    if (clean.startsWith("TER")) return "TER";
    if (clean.startsWith("LAB")) return "LAB";
    if (clean.startsWith("CLI")) return "CLI";
    if (clean.startsWith("TAL")) return "TAL";
    if (clean.startsWith("PRA")) return "PRA";
    if (clean.startsWith("SEM")) return "SEM";
    return clean.slice(0, 3);
  }

  function cleanProfessor(raw) {
    const s = String(raw || "").replace(/\s+/g, " ").trim();
    if (!s) return "Por definir";

    // Manejar profesores separados por "/" (ej: "JUAN PEREZ / JUAN PEREZ" o "JUAN PEREZ / POR DEFINIR POR DEFINIR")
    const parts = s.split("/").map(p => p.trim()).filter(Boolean);
    const cleaned = [];
    const seen = new Set();

    for (const part of parts) {
      if (/^POR\s+DEFINIR(\s+POR\s+DEFINIR)?$/i.test(part)) continue;
      const tc = toTitleCase(part);
      const key = stripAccents(tc).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        cleaned.push(tc);
      }
    }

    return cleaned.length > 0 ? cleaned.join(" / ") : "Por definir";
  }

  function toTitleCase(str) {
    const lowerWords = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "en", "a", "al"]);
    return String(str || "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map((w, i) => {
        if (w === "i" || w === "ii" || w === "iii" || w === "iv" || w === "v" || w === "vi") return w.toUpperCase();
        if (i > 0 && lowerWords.has(w)) return w;
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(" ");
  }

  function parseLinkedString(raw) {
    if (!raw) return [];
    const cleaned = String(raw).replace(/\s+/g, " ");
    const matches = [];
    // Soporta tanto "9878(AYU)" como "13917(C1-AYU)" o con saltos de línea "13917(C1- AYU)"
    const re = /(\d{3,6})\s*\(\s*([A-Z0-9\-\s]+?)\s*\)/gi;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const nrc = m[1];
      const inside = m[2].replace(/\s+/g, "").toUpperCase();
      const typePart = inside.includes("-") ? inside.split("-").pop() : inside;
      matches.push({ nrc, tipo: normalizeActivityType(typePart) });
    }
    return matches;
  }

  function parseScheduleString(raw) {
    if (!raw) return [];
    // Unir guiones cortados por salto de línea en salas (ej: "C2- SAL307" -> "C2-SAL307")
    const cleaned = String(raw)
      .replace(/\s+/g, " ")
      .replace(/([A-Z0-9])-\s+([A-Z0-9])/gi, "$1-$2")
      .trim();
    if (!cleaned || cleaned === "-") return [];

    const parts = cleaned.split(";").map(p => p.trim()).filter(Boolean);
    const slots = [];

    for (const part of parts) {
      const m = part.match(/^(LU|MA|MI|JU|VI|SA|DO)\s+(\d{1,2}:\d{2})\s+A\s+(\d{1,2}:\d{2})(?:\s+(.*))?$/i);
      if (m) {
        const day = m[1].toUpperCase();
        const start = m[2].padStart(5, "0");
        const end = m[3].padStart(5, "0");
        const startMin = timeToMin(start);
        const endMin = timeToMin(end);
        let room = (m[4] || "").trim();
        if (room === "-" || room === "") room = "";
        slots.push({
          day,
          dayIdx: DAYS_ORDER.indexOf(day),
          start,
          end,
          startMin,
          endMin,
          room
        });
      }
    }

    slots.sort((a, b) => a.dayIdx - b.dayIdx || a.startMin - b.startMin);
    return slots;
  }

  function slotsOverlap(slotA, slotB) {
    if (slotA.day !== slotB.day) return false;
    return slotA.startMin < slotB.endMin && slotB.startMin < slotA.endMin;
  }

  function sectionsConflict(secA, secB) {
    if (!secA || !secB) return false;
    for (const a of secA.slots) {
      for (const b of secB.slots) {
        if (slotsOverlap(a, b)) return true;
      }
    }
    return false;
  }

  function listsConflict(listA, listB) {
    for (const a of listA) {
      for (const b of listB) {
        if (sectionsConflict(a, b)) return true;
      }
    }
    return false;
  }

  function buildDataset(rawRows, meta) {
    const sectionsByNrc = {};
    const allSections = [];

    for (const row of rawRows) {
      const [nrcRaw, ligadosRaw, tipoRaw, codigoRaw, seccionRaw, tituloRaw, vacantesRaw, profRaw, horarioRaw, modalidadRaw] = row;
      const nrc = String(nrcRaw || "").trim();
      if (!nrc) continue;

      const sec = {
        nrc,
        linkedRefs: parseLinkedString(ligadosRaw),
        tipo: normalizeActivityType(tipoRaw),
        codigo: String(codigoRaw || "").trim().toUpperCase(),
        seccion: String(seccionRaw || "").trim(),
        tituloRaw: String(tituloRaw || "").replace(/\s+/g, " ").trim(),
        titulo: toTitleCase(String(tituloRaw || "").replace(/\s+/g, " ").trim()),
        vacantes: parseInt(vacantesRaw, 10) || 0,
        profesorRaw: String(profRaw || "").replace(/\s+/g, " ").trim(),
        profesor: cleanProfessor(profRaw),
        horarioRaw: String(horarioRaw || "").replace(/\s+/g, " ").trim(),
        slots: parseScheduleString(horarioRaw),
        modalidad: String(modalidadRaw || "PRESENCIAL").trim().toUpperCase(),
        isLinkedChild: false,
        parentNrcs: [],
        linkedByType: {}
      };

      sectionsByNrc[nrc] = sec;
      allSections.push(sec);
    }

    // Resolver vínculos entre NRC principales y NRC ligados (verificando mismo código de ramo)
    for (const sec of allSections) {
      if (sec.linkedRefs.length > 0) {
        const byType = {};
        for (const ref of sec.linkedRefs) {
          const target = sectionsByNrc[ref.nrc];
          if (target && target.codigo === sec.codigo) {
            target.isLinkedChild = true;
            if (!target.parentNrcs.includes(sec.nrc)) {
              target.parentNrcs.push(sec.nrc);
            }
            const t = target.tipo || ref.tipo;
            if (!byType[t]) byType[t] = [];
            if (!byType[t].some(x => x.nrc === target.nrc)) {
              byType[t].push(target);
            }
          }
        }
        // Ordenar opciones ligadas por sección
        for (const t of Object.keys(byType)) {
          byType[t].sort((a, b) => a.seccion.localeCompare(b.seccion, undefined, { numeric: true }));
        }
        sec.linkedByType = byType;
      }
    }

    // Agrupar por asignatura
    const coursesMap = {};
    for (const sec of allSections) {
      if (!coursesMap[sec.codigo]) {
        coursesMap[sec.codigo] = {
          codigo: sec.codigo,
          titulo: sec.titulo,
          tituloRaw: sec.tituloRaw,
          mainSections: [],
          childSections: [],
          allSections: [],
          hasLinked: false,
          modalidades: new Set(),
          dias: new Set(),
          profesores: new Set()
        };
      }
      const c = coursesMap[sec.codigo];
      c.allSections.push(sec);
      if (sec.isLinkedChild) {
        c.childSections.push(sec);
      } else {
        c.mainSections.push(sec);
      }
      if (Object.keys(sec.linkedByType).length > 0) {
        c.hasLinked = true;
      }
      c.modalidades.add(sec.modalidad);
      sec.slots.forEach(s => c.dias.add(s.day));
      if (sec.profesor !== "Por definir") c.profesores.add(sec.profesor);
    }

    const courses = Object.values(coursesMap).map(c => {
      // Si el ramo tiene secciones principales (TEO/TAL) que ligan a un tipo hijo (ej: CLI, AYU, TER, LAB),
      // excluir de mainSections cualquier hijo huérfano cuyo padre no venía en el PDF para evitar inscripciones incompletas.
      const linkedChildTypes = new Set();
      for (const s of c.mainSections) {
        Object.keys(s.linkedByType).forEach(t => linkedChildTypes.add(t));
      }
      if (linkedChildTypes.size > 0) {
        const cleanMains = c.mainSections.filter(s => !linkedChildTypes.has(s.tipo) || Object.keys(s.linkedByType).length > 0);
        if (cleanMains.length > 0) {
          c.mainSections = cleanMains;
        }
      }

      // Si por alguna razón todas las secciones estuvieran marcadas como child, mostrar todas
      if (c.mainSections.length === 0) {
        c.mainSections = [...c.allSections];
      }
      c.mainSections.sort((a, b) => a.seccion.localeCompare(b.seccion, undefined, { numeric: true }));
      c.modalidades = Array.from(c.modalidades);
      c.dias = Array.from(c.dias).sort((a, b) => DAYS_ORDER.indexOf(a) - DAYS_ORDER.indexOf(b));
      c.profesores = Array.from(c.profesores).sort();
      return c;
    });

    courses.sort((a, b) => a.codigo.localeCompare(b.codigo));

    const coursesByCode = {};
    courses.forEach(c => { coursesByCode[c.codigo] = c; });

    const linkedCount = allSections.filter(s => s.isLinkedChild).length;

    return {
      rawRows,
      meta: meta || {},
      courses,
      coursesByCode,
      sectionsByNrc,
      allSections,
      stats: {
        totalCourses: courses.length,
        totalNrcs: allSections.length,
        linkedCount
      }
    };
  }

  // =========================================================================
  // PARSER DE ARCHIVOS PDF UNAB (Soporta formato Horizontal 2026 y Vertical 2027)
  // =========================================================================
  async function parseUnabPdfFile(file) {
    if (typeof pdfjsLib === "undefined") {
      throw new Error("No se pudo cargar PDF.js (necesitas conexión a internet para leer el PDF).");
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const meta = {
      periodo: "",
      carrera: "",
      sede: "",
      generado: "",
      paginas: pdf.numPages,
      archivo: file.name
    };

    let colBounds = null;
    const rawRows = [];
    let currentRow = null; // Persistir fila actual entre páginas si se corta al salto de página

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const textContent = await page.getTextContent();

      const items = textContent.items
        .map(it => {
          const str = (it.str || "").trim();
          if (!str) return null;
          const x = it.transform[4];
          const y = viewport.height - it.transform[5];
          const width = it.width || 0;
          return { str, x, y, width, cx: x + width / 2 };
        })
        .filter(Boolean);

      // Extraer metadatos y límites exactos de columnas en página 1
      if (pageNum === 1) {
        const topItems = items.filter(it => it.y < viewport.height * 0.22);
        const topLines = groupIntoLines(topItems, 4);
        for (const line of topLines) {
          const txt = line.map(i => i.str).join(" ").trim();
          const norm = stripAccents(txt).toUpperCase();
          const mPer = norm.match(/PROGRAMACION\s+ACADEMICA\s*[-–]\s*(.+)/);
          if (mPer) {
            meta.periodo = txt.replace(/^.*[-–]\s*/, "").trim();
          } else if (/^UNAB\d+/.test(norm) || (meta.periodo && !meta.carrera && !/GENERADO|NRC|PAGINA|UNIVERSIDAD/.test(norm))) {
            meta.carrera = txt;
          } else if (meta.carrera && !meta.sede && !/GENERADO|NRC|PAGINA|TIPO|CODIGO|UNIVERSIDAD/.test(norm)) {
            meta.sede = txt;
          }
          const mGen = txt.match(/Generado el\s+(.+)/i);
          if (mGen) meta.generado = mGen[1];
        }

        colBounds = detectColumnBounds(items, viewport.width, viewport.height);
      }

      if (!colBounds) {
        colBounds = defaultColumnBounds(viewport.width, viewport.height);
      }

      const headerY = pageNum === 1 ? colBounds.headerBottomY : 0;
      const bodyItems = items.filter(it => {
        if (pageNum === 1 && it.y <= headerY) return false;
        const norm = stripAccents(it.str);
        if (/^Generado el\s+/i.test(norm)) return false;
        if (/^Pagina\s+\d+\s+de\s+\d+$/i.test(norm)) return false;
        // Pie de página con número de página suelto en formato vertical 2027 (ej: "1", "2", ... abajo a la derecha)
        if (it.y > viewport.height * 0.93 && /^\d{1,3}$/.test(norm)) return false;
        return true;
      });

      const lines = groupIntoLines(bodyItems, 3.5);

      for (const line of lines) {
        const cols = Array.from({ length: 10 }, () => []);
        for (const it of line) {
          // Usar el centro X de cada elemento para asignar columna con máxima precisión (funciona en tablas centradas e izquierdas)
          const colIdx = getColumnIndex(it.cx, colBounds.starts);
          cols[colIdx].push(it.str);
        }
        const colTexts = cols.map(c => c.join(" ").trim());

        const nrcCol = colTexts[0].replace(/\s+/g, "");
        const hasCodigo = /^[A-Z]{2,6}\d{2,4}[A-Z0-9]*$/i.test(colTexts[3].replace(/\s+/g, ""));
        const hasSeccion = /^\d{1,4}$/.test(colTexts[4].replace(/\s+/g, ""));
        const hasVacantes = /^\d{1,4}$/.test(colTexts[6].replace(/\s+/g, ""));

        // ¿Comienza una nueva fila?
        // En formato vertical 2027 el NRC de 5 dígitos se corta en 2 líneas ("2716" + "7"),
        // así que una nueva fila tiene >= 3 dígitos en Col 0 Y además coincide con datos de inicio de fila (o no es un dígito suelto).
        const isNewRow =
          (/^\d{3,6}$/.test(nrcCol) && (hasCodigo || hasSeccion || hasVacantes || colTexts[2].length > 0)) ||
          (/^\d{4,6}$/.test(nrcCol) && !currentRow);

        if (isNewRow) {
          if (currentRow) rawRows.push(finalizeRow(currentRow));
          currentRow = colTexts;
          currentRow[0] = nrcCol;
        } else if (currentRow) {
          // Continuación de la fila actual (incluyendo NRC cortado en 2 líneas: "2716" + "7" -> "27167")
          for (let c = 0; c < 10; c++) {
            if (!colTexts[c]) continue;
            if (c === 0 && /^\d{1,2}$/.test(nrcCol) && currentRow[0].length <= 5) {
              currentRow[0] += nrcCol;
            } else if (c === 2) {
              // TIPO ACTIVIDAD cortado a mitad de palabra ("AYUDANTI" + "A", "LABORATO" + "RIO")
              currentRow[2] = currentRow[2]
                ? (currentRow[2].length >= 5 && colTexts[2].length <= 3 ? currentRow[2] + colTexts[2] : currentRow[2] + " " + colTexts[2])
                : colTexts[2];
            } else {
              currentRow[c] = currentRow[c] ? currentRow[c] + " " + colTexts[c] : colTexts[c];
            }
          }
        }
      }
    }

    if (currentRow) {
      rawRows.push(finalizeRow(currentRow));
    }

    // Filtrar filas válidas que tengan NRC y Código de asignatura
    const validRows = rawRows.filter(r => /^\d{3,6}$/.test(r[0]) && r[3].length >= 3);

    if (validRows.length === 0) {
      throw new Error("No se detectaron filas de asignaturas con formato UNAB en este PDF.");
    }

    if (!meta.carrera) meta.carrera = file.name.replace(/\.pdf$/i, "");
    if (!meta.periodo) meta.periodo = "Actual";

    return buildDataset(validRows, meta);
  }

  function groupIntoLines(items, yTolerance) {
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const it of sorted) {
      const lastLine = lines[lines.length - 1];
      if (lastLine && Math.abs(it.y - lastLine[0].y) <= yTolerance) {
        lastLine.push(it);
      } else {
        lines.push([it]);
      }
    }
    lines.forEach(l => l.sort((a, b) => a.x - b.x));
    return lines;
  }

  function detectColumnBounds(items, pageWidth, pageHeight) {
    // Buscar la fila del encabezado de tabla en la mitad superior de la página 1
    const headerCandidates = items.filter(it => it.y > pageHeight * 0.06 && it.y < pageHeight * 0.32);

    // Encontrar primero la Y donde aparece "MODALIDAD" o "VACANTES" para acotar la banda exacta del header
    const anchor = headerCandidates.find(it => /^(MODALIDAD|VACANTES)$/i.test(stripAccents(it.str)));
    const bandItems = anchor
      ? headerCandidates.filter(it => Math.abs(it.y - anchor.y) <= 22)
      : headerCandidates;

    const findCol = (regex) => {
      const hits = bandItems.filter(it => regex.test(stripAccents(it.str)));
      if (hits.length === 0) return null;
      // Si el header tiene 2 palabras ("NRC" + "LIGADOS"), combinar sus X si están en la misma columna
      return hits[0];
    };

    // Identificar cada uno de los 10 encabezados en orden de izquierda a derecha
    const nrcHits = bandItems.filter(it => /^NRC$/i.test(stripAccents(it.str))).sort((a, b) => a.x - b.x);
    const c0 = nrcHits[0] || null;
    const c1 = findCol(/^NRC\s*LIGADOS$/i) || findCol(/^LIGADOS$/i) || nrcHits[1] || null;
    const c2 = findCol(/^TIPO(\s+ACTIVIDAD)?$/i) || findCol(/^ACTIVIDAD$/i);
    const c3 = findCol(/^CODIGO(\s+ASIGNATURA)?$/i) || findCol(/^ASIGNATURA$/i);
    const c4 = findCol(/^SECCION$/i);
    const c5 = findCol(/^TITULO$/i);
    const c6 = findCol(/^VACANTES$/i);
    const c7 = findCol(/^NOMBRE\s*PROFESOR$/i) || findCol(/^PROFESOR$/i);
    const c8 = findCol(/^HORARIO$/i);
    const c9 = findCol(/^MODALIDAD$/i);

    const found = [c0, c1, c2, c3, c4, c5, c6, c7, c8, c9];
    const validCount = found.filter(Boolean).length;
    const isPortrait = pageHeight > pageWidth;

    if (validCount < 7) {
      return defaultColumnBounds(pageWidth, pageHeight);
    }

    const headerYs = found.filter(Boolean).map(h => h.y);
    const headerBottomY = Math.max(...headerYs) + 10;

    // En formato Horizontal UNAB (2026), los textos de TITULO/PROFESOR/HORARIO están alineados a la izquierda
    // mientras sus headers están centrados; usamos las proporciones exactas de esa plantilla.
    if (!isPortrait) {
      return { starts: defaultColumnBounds(pageWidth, pageHeight).starts, headerBottomY };
    }

    // En formato Vertical UNAB (2027), TODAS las celdas y headers están centrados en sus columnas,
    // así que los puntos medios entre centros de encabezados dan límites exactos para cada columna.
    const defStarts = defaultColumnBounds(pageWidth, pageHeight).starts;
    const centers = found.map((h, i) => {
      if (h) return h.cx;
      const nextS = i + 1 < 10 ? defStarts[i + 1] : pageWidth;
      return (defStarts[i] + nextS) / 2;
    });

    const starts = [0];
    for (let i = 1; i < 10; i++) {
      starts.push((centers[i - 1] + centers[i]) / 2);
    }

    return { starts, headerBottomY };
  }

  function defaultColumnBounds(w, h) {
    const isPortrait = h > w;
    if (isPortrait) {
      return {
        starts: [
          0,
          w * 0.110, // NRC LIGADOS
          w * 0.195, // TIPO ACTIVIDAD
          w * 0.270, // CODIGO ASIGNATURA
          w * 0.355, // SECCION
          w * 0.420, // TITULO
          w * 0.525, // VACANTES
          w * 0.595, // NOMBRE PROFESOR
          w * 0.745, // HORARIO
          w * 0.855  // MODALIDAD
        ],
        headerBottomY: 165
      };
    }
    return {
      starts: [
        0,
        w * 0.078, // NRC LIGADOS
        w * 0.142, // TIPO ACTIVIDAD
        w * 0.192, // CODIGO ASIGNATURA
        w * 0.255, // SECCION
        w * 0.298, // TITULO
        w * 0.478, // VACANTES
        w * 0.525, // NOMBRE PROFESOR
        w * 0.715, // HORARIO
        w * 0.882  // MODALIDAD
      ],
      headerBottomY: 115
    };
  }

  function getColumnIndex(x, starts) {
    for (let i = starts.length - 1; i >= 0; i--) {
      if (x >= starts[i] - 2) return i;
    }
    return 0;
  }

  function finalizeRow(cols) {
    const ligados = cols[1]
      .replace(/\(\s*([A-Z0-9\-\s]+?)\s*\)/gi, (_, inner) => "(" + inner.replace(/\s+/g, "") + ")")
      .replace(/\s+,/g, ",");
    return [
      cols[0].replace(/\s+/g, "").trim(),
      ligados.trim(),
      cols[2].replace(/\s+/g, " ").trim(),
      cols[3].replace(/\s+/g, "").trim(),
      cols[4].replace(/\s+/g, "").trim(),
      cols[5].replace(/\s+/g, " ").trim(),
      parseInt(cols[6], 10) || 0,
      cols[7].replace(/\s+/g, " ").trim(),
      cols[8].replace(/\s+/g, " ").trim(),
      cols[9].replace(/\s+/g, " ").trim()
    ];
  }

  // =========================================================================
  // GENERADOR AUTOMÁTICO DE HORARIOS SIN TOPES (respetando NRC LIGADOS)
  // =========================================================================
  function getCourseBundles(course, filters) {
    const bundles = [];
    const blockedDays = filters.blockedDays || new Set();
    const minStart = filters.minStartMin || 0;
    const maxEnd = filters.maxEndMin || 24 * 60;
    const profFilter = (filters.preferredProfs && filters.preferredProfs[course.codigo]) || "";
    const onlyPresencial = !!filters.onlyPresencial;

    function sectionPasses(sec) {
      if (onlyPresencial && sec.modalidad !== "PRESENCIAL") return false;
      for (const s of sec.slots) {
        if (blockedDays.has(s.day)) return false;
        if (s.startMin < minStart) return false;
        if (s.endMin > maxEnd) return false;
      }
      return true;
    }

    for (const main of course.mainSections) {
      if (profFilter && main.profesor !== profFilter) continue;
      if (!sectionPasses(main)) continue;

      const linkedTypes = Object.keys(main.linkedByType);
      if (linkedTypes.length === 0) {
        bundles.push({
          codigo: course.codigo,
          main,
          linked: [],
          sections: [main]
        });
      } else {
        // Producto cartesiano de 1 opción por cada tipo ligado (normalmente solo 1 tipo: AYU/TER/LAB/CLI)
        const typeLists = linkedTypes.map(t =>
          main.linkedByType[t].filter(sub => sectionPasses(sub) && !sectionsConflict(main, sub))
        );
        if (typeLists.some(l => l.length === 0)) continue;

        const combos = cartesianProduct(typeLists);
        for (const linkedChoice of combos) {
          // Verificar que las sub-secciones no topen entre sí
          let selfClash = false;
          for (let i = 0; i < linkedChoice.length; i++) {
            for (let j = i + 1; j < linkedChoice.length; j++) {
              if (sectionsConflict(linkedChoice[i], linkedChoice[j])) {
                selfClash = true;
                break;
              }
            }
          }
          if (!selfClash) {
            bundles.push({
              codigo: course.codigo,
              main,
              linked: linkedChoice,
              sections: [main, ...linkedChoice]
            });
          }
        }
      }
    }

    return bundles;
  }

  function cartesianProduct(arrays) {
    return arrays.reduce((acc, curr) => {
      const res = [];
      for (const a of acc) {
        for (const b of curr) {
          res.push([...a, b]);
        }
      }
      return res;
    }, [[]]);
  }

  function scoreSchedule(bundles) {
    const byDay = {};
    let totalClassMins = 0;
    let earliestStart = 24 * 60;
    let latestEnd = 0;

    for (const b of bundles) {
      for (const sec of b.sections) {
        for (const s of sec.slots) {
          if (!byDay[s.day]) byDay[s.day] = [];
          byDay[s.day].push(s);
          totalClassMins += (s.endMin - s.startMin);
          if (s.startMin < earliestStart) earliestStart = s.startMin;
          if (s.endMin > latestEnd) latestEnd = s.endMin;
        }
      }
    }

    const daysCount = Object.keys(byDay).length;
    let gapMins = 0;
    let avgEnd = 0;
    let avgStart = 0;

    for (const day of Object.keys(byDay)) {
      const list = byDay[day].sort((a, b) => a.startMin - b.startMin);
      avgStart += list[0].startMin;
      avgEnd += list[list.length - 1].endMin;
      for (let i = 1; i < list.length; i++) {
        const diff = list[i].startMin - list[i - 1].endMin;
        // Restamos 10 min de recreo normal entre bloques UNAB
        if (diff > 15) gapMins += diff;
      }
    }

    if (daysCount > 0) {
      avgStart /= daysCount;
      avgEnd /= daysCount;
    }

    return {
      daysCount,
      gapMins,
      totalClassMins,
      avgStart,
      avgEnd,
      earliestStart,
      latestEnd
    };
  }

  function generateSchedules(dataset, courseCodes, filters = {}, maxResults = 150) {
    const courseBundles = [];
    for (const code of courseCodes) {
      const course = dataset.coursesByCode[code];
      if (!course) continue;
      const bundles = getCourseBundles(course, filters);
      if (bundles.length === 0) {
        return {
          results: [],
          reason: `El ramo ${code} (${course.titulo}) no tiene secciones disponibles con los filtros aplicados.`
        };
      }
      courseBundles.push({ code, bundles });
    }

    // Ordenar cursos con menos opciones primero para podar el árbol más rápido
    courseBundles.sort((a, b) => a.bundles.length - b.bundles.length);

    const results = [];
    const chosen = [];
    const seenFingerprints = new Set();

    function backtrack(idx, currentSections) {
      if (results.length >= maxResults) return;
      if (idx === courseBundles.length) {
        // Evitar duplicados visuales exactos (ej: 5 ayudantías en el mismo horario con "Por definir")
        const fp = chosen
          .map(b => `${b.codigo}:${b.main.nrc}:${b.linked.map(l => l.slots.map(s => `${s.day}${s.startMin}-${s.endMin}`).join(",")).join("|")}`)
          .sort()
          .join(";");
        if (!seenFingerprints.has(fp)) {
          seenFingerprints.add(fp);
          const copy = [...chosen];
          results.push({
            bundles: copy,
            metrics: scoreSchedule(copy)
          });
        }
        return;
      }

      const { bundles } = courseBundles[idx];
      for (const bundle of bundles) {
        if (results.length >= maxResults) return;
        if (!listsConflict(bundle.sections, currentSections)) {
          chosen.push(bundle);
          backtrack(idx + 1, [...currentSections, ...bundle.sections]);
          chosen.pop();
        }
      }
    }

    backtrack(0, []);

    const sortBy = filters.sortBy || "compact";
    results.sort((a, b) => {
      if (sortBy === "fewestDays") {
        return a.metrics.daysCount - b.metrics.daysCount || a.metrics.gapMins - b.metrics.gapMins;
      }
      if (sortBy === "morning") {
        return a.metrics.avgEnd - b.metrics.avgEnd || a.metrics.gapMins - b.metrics.gapMins;
      }
      if (sortBy === "afternoon") {
        return b.metrics.avgStart - a.metrics.avgStart || a.metrics.gapMins - b.metrics.gapMins;
      }
      // compact (menos ventanas)
      return a.metrics.gapMins - b.metrics.gapMins || a.metrics.daysCount - b.metrics.daysCount;
    });

    return {
      results,
      reason: results.length === 0 ? "No existe ninguna combinación sin tope de horario para los ramos y filtros seleccionados." : ""
    };
  }

  global.UnabParser = {
    DAYS_ORDER,
    DAY_LABELS,
    ACTIVITY_LABELS,
    UNAB_MODULES,
    getActiveModules,
    getSlotModuleBounds,
    calcBlockPx,
    timeToMin,
    minToTime,
    parseLinkedString,
    parseScheduleString,
    slotsOverlap,
    sectionsConflict,
    listsConflict,
    buildDataset,
    parseUnabPdfFile,
    generateSchedules
  };
})(window);
