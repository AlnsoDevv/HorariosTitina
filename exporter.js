// Exportador nativo de horarios a PNG 2x Retina con ajuste dinámico (cero recortes)

(function (global) {
  const THEMES = {
    obsidian: {
      bg: "#0A0A0D",
      cardBg: "#0B0F17",
      cardBorder: "#1E293B",
      timeCellBg: "#0D0D11",
      timeCellBorder: "#27272A",
      dayPillBg: "#111724",
      dayPillBorder: "#1E293B",
      emptyCellBg: "#0E121B",
      emptyCellBorder: "#1A2334",
      blockTag: "#EF4444",
      textPrimary: "#F8FAFC",
      textSecondary: "#94A3B8",
      textMuted: "#64748B",
      typeBadgeBg: "rgba(10, 10, 13, 0.82)",
      typeBadgeText: "#E2E8F0",
      nrcBg: "rgba(16, 185, 129, 0.14)",
      nrcBorder: "rgba(16, 185, 129, 0.35)",
      nrcText: "#6EE7B7",
      summaryRowBg: "#0E131F",
      cardBgAlpha: 0.16,
      cardBorderAlpha: 0.5
    },
    light: {
      bg: "#F8FAFC",
      cardBg: "#FFFFFF",
      cardBorder: "#E2E8F0",
      timeCellBg: "#F1F5F9",
      timeCellBorder: "#E2E8F0",
      dayPillBg: "#F1F5F9",
      dayPillBorder: "#E2E8F0",
      emptyCellBg: "#F8FAFC",
      emptyCellBorder: "#E2E8F0",
      blockTag: "#DC2626",
      textPrimary: "#0F172A",
      textSecondary: "#475569",
      textMuted: "#94A3B8",
      typeBadgeBg: "rgba(15, 23, 42, 0.08)",
      typeBadgeText: "#0F172A",
      nrcBg: "rgba(5, 150, 105, 0.1)",
      nrcBorder: "rgba(5, 150, 105, 0.3)",
      nrcText: "#047857",
      summaryRowBg: "#F8FAFC",
      cardBgAlpha: 0.14,
      cardBorderAlpha: 0.52
    },
    pastel: {
      bg: "#F7F3EC",
      cardBg: "#FDFBF7",
      cardBorder: "#E7DFD3",
      timeCellBg: "#F3ECE1",
      timeCellBorder: "#E7DFD3",
      dayPillBg: "#F3ECE1",
      dayPillBorder: "#E7DFD3",
      emptyCellBg: "#FAF7F2",
      emptyCellBorder: "#EDE6DB",
      blockTag: "#E11D48",
      textPrimary: "#292524",
      textSecondary: "#57534E",
      textMuted: "#A8A29E",
      typeBadgeBg: "rgba(41, 37, 36, 0.08)",
      typeBadgeText: "#292524",
      nrcBg: "rgba(5, 150, 105, 0.1)",
      nrcBorder: "rgba(5, 150, 105, 0.28)",
      nrcText: "#047857",
      summaryRowBg: "#F6EFE5",
      cardBgAlpha: 0.16,
      cardBorderAlpha: 0.5
    }
  };

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function truncateText(ctx, text, maxWidth) {
    const str = String(text || "").trim();
    if (!str || maxWidth <= 8) return "";
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out.trimEnd() + "…";
  }

  function wrapTextLines(ctx, text, maxWidth, maxLines) {
    if (maxWidth <= 10 || maxLines <= 0) return [];
    const words = String(text || "").split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines = [];
    let current = "";

    for (const word of words) {
      const test = current ? current + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) {
          lines.push(current);
          if (lines.length >= maxLines) {
            current = "";
            break;
          }
          current = word;
        } else {
          // Palabra individual más ancha que maxWidth
          lines.push(truncateText(ctx, word, maxWidth));
          if (lines.length >= maxLines) {
            current = "";
            break;
          }
        }
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    // Truncar la última línea si excede maxWidth o quedaron palabras sin caber
    if (lines.length > 0) {
      const lastIdx = lines.length - 1;
      lines[lastIdx] = truncateText(ctx, lines[lastIdx], maxWidth);
    }
    return lines;
  }

  // Calcular módulos exactos a mostrar según las clases del horario actual (sin cortar clases nocturnas ni dejar exceso vacío)
  function getExportModules(selectedSections) {
    const all = UnabParser.UNAB_MODULES;
    let maxEnd = 1050; // Mínimo hasta M10 (17:30) para buena proporción visual
    for (const item of selectedSections) {
      for (const s of item.section.slots) {
        if (s.endMin > maxEnd) maxEnd = s.endMin;
      }
    }
    let count = 10;
    while (count < all.length && all[count - 1].endMin < maxEnd) {
      count++;
    }
    return all.slice(0, count);
  }

  function renderScheduleCanvas(params) {
    const {
      selectedSections,
      days,
      title,
      subtitle,
      themeKey = "obsidian",
      layout = "landscape",
      includeSummary = true
    } = params;

    const theme = THEMES[themeKey] || THEMES.obsidian;
    const scale = 2; // 2x Retina
    const isMobile = layout === "mobile";
    const modules = getExportModules(selectedSections);
    const hasSixDays = days.length >= 6;

    // Ancho dinámico según formato y cantidad de días para que ninguna columna se aplaste ni recorte
    const width = isMobile
      ? (hasSixDays ? 1140 : 1020)
      : (hasSixDays ? 1600 : 1440);

    const outerPad = isMobile ? 24 : 36;
    const cardPad = isMobile ? 18 : 24;
    const headerH = 74;
    const topGridMargin = 14;
    const dayHeaderH = 40;
    const gap = 6;
    const colGap = 8;
    const timeColW = isMobile ? 96 : 108;
    const rowH = isMobile ? 60 : 52;
    const gridH = modules.length * rowH + (modules.length - 1) * gap;

    // Altura exacta de la tarjeta principal (incluyendo todos los márgenes y gaps sin perder ningún píxel)
    const mainCardH = headerH + topGridMargin + dayHeaderH + gap + gridH + cardPad;

    // Altura exacta de la tabla resumen (en móvil usa filas de 2 líneas cómodas; en PC 1 línea)
    const sortedSummary = [...selectedSections].sort((a, b) =>
      a.section.codigo.localeCompare(b.section.codigo) || a.section.tipo.localeCompare(b.section.tipo)
    );
    const summaryHeaderH = 44;
    const summaryRowH = isMobile ? 48 : 34;
    const summaryGap = 20;
    const summaryBoxH = includeSummary && sortedSummary.length > 0
      ? summaryHeaderH + sortedSummary.length * summaryRowH + 16
      : 0;

    const footerH = 34;
    const height = outerPad + mainCardH + (summaryBoxH ? summaryGap + summaryBoxH : 0) + footerH + outerPad;

    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    const font = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    // 1. Fondo completo
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    // 2. Tarjeta principal del horario
    const cardX = outerPad;
    const cardY = outerPad;
    const cardW = width - outerPad * 2;
    roundRectPath(ctx, cardX, cardY, cardW, mainCardH, 16);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const innerX = cardX + cardPad;
    const innerW = cardW - cardPad * 2;

    // 3. Badge derecho con métricas (se mide primero para evitar que el título choque con él)
    const uniqueCourses = new Set(selectedSections.map(i => i.section.codigo)).size;
    let totalMins = 0;
    selectedSections.forEach(i => i.section.slots.forEach(s => { totalMins += (s.endMin - s.startMin); }));
    const hrsStr = (totalMins / 60).toFixed(1).replace(".0", "");
    const statBadge = `${uniqueCourses} ${uniqueCourses === 1 ? "ramo" : "ramos"} · ${selectedSections.length} NRCs · ${hrsStr} hrs`;

    ctx.font = `600 12.5px ${font}`;
    const sbW = ctx.measureText(statBadge).width + 26;
    const sbX = innerX + innerW - sbW;
    const sbY = cardY + 21;
    roundRectPath(ctx, sbX, sbY, sbW, 32, 16);
    ctx.fillStyle = theme.dayPillBg;
    ctx.fill();
    ctx.strokeStyle = theme.dayPillBorder;
    ctx.stroke();
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = "center";
    ctx.fillText(statBadge, sbX + sbW / 2, sbY + 20);
    ctx.textAlign = "left";

    // Título y subtítulo acotados al ancho disponible sin pisar el badge
    const headerTextMaxW = Math.max(200, sbX - innerX - 18);
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `700 ${isMobile ? 20 : 22}px ${font}`;
    ctx.fillText(truncateText(ctx, title || "Mi Horario UNAB", headerTextMaxW), innerX, cardY + 34);

    ctx.fillStyle = theme.textSecondary;
    ctx.font = `500 12.5px ${font}`;
    ctx.fillText(truncateText(ctx, subtitle || "", headerTextMaxW), innerX, cardY + 56);

    // Línea divisoria del header
    ctx.strokeStyle = theme.cardBorder;
    ctx.beginPath();
    ctx.moveTo(cardX, cardY + headerH);
    ctx.lineTo(cardX + cardW, cardY + headerH);
    ctx.stroke();

    // 4. Cabecera de días
    const dayRowY = cardY + headerH + topGridMargin;
    const dayColW = (innerW - timeColW - colGap * days.length) / days.length;

    ctx.fillStyle = theme.textMuted;
    ctx.font = `700 11px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText("MÓDULO", innerX + timeColW / 2, dayRowY + 24);

    days.forEach((d, idx) => {
      const dx = innerX + timeColW + colGap + idx * (dayColW + colGap);
      roundRectPath(ctx, dx, dayRowY, dayColW, dayHeaderH, 8);
      ctx.fillStyle = theme.dayPillBg;
      ctx.fill();
      ctx.strokeStyle = theme.dayPillBorder;
      ctx.stroke();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 13px ${font}`;
      const label = UnabParser.DAY_LABELS[d] || d;
      ctx.fillText(label, dx + dayColW / 2, dayRowY + 25);
    });
    ctx.textAlign = "left";

    // 5. Grilla de módulos exactos UNAB
    const matrixY = dayRowY + dayHeaderH + gap;

    for (let r = 0; r < modules.length; r++) {
      const ry = matrixY + r * (rowH + gap);
      const mod = modules[r];

      // Celda de módulo
      roundRectPath(ctx, innerX, ry, timeColW, rowH, 7);
      ctx.fillStyle = theme.timeCellBg;
      ctx.fill();
      ctx.strokeStyle = theme.timeCellBorder;
      ctx.stroke();

      ctx.fillStyle = theme.blockTag;
      ctx.font = `800 11px ${font}`;
      ctx.textAlign = "left";
      ctx.fillText(mod.id, innerX + 10, ry + rowH / 2 + 4);

      ctx.textAlign = "right";
      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 13px ${font}`;
      ctx.fillText(mod.start, innerX + timeColW - 10, ry + rowH / 2 - 2);

      ctx.fillStyle = theme.textMuted;
      ctx.font = `500 11px ${font}`;
      ctx.fillText(mod.end, innerX + timeColW - 10, ry + rowH / 2 + 14);
      ctx.textAlign = "left";

      // Celdas vacías por día
      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const dx = innerX + timeColW + colGap + dIdx * (dayColW + colGap);
        roundRectPath(ctx, dx, ry, dayColW, rowH, 7);
        ctx.fillStyle = theme.emptyCellBg;
        ctx.fill();
        ctx.strokeStyle = theme.emptyCellBorder;
        ctx.stroke();
      }
    }

    // 6. Bloques de ramos con recorte seguro (ctx.clip) y tipografía adaptable
    const dayBlocks = {};
    days.forEach(d => { dayBlocks[d] = []; });

    for (const item of selectedSections) {
      for (const slot of item.section.slots) {
        if (dayBlocks[slot.day]) dayBlocks[slot.day].push({ section: item.section, color: item.color, slot });
      }
    }

    for (let dIdx = 0; dIdx < days.length; dIdx++) {
      const day = days[dIdx];
      const dx = innerX + timeColW + colGap + dIdx * (dayColW + colGap);
      const blocks = dayBlocks[day].sort((a, b) => a.slot.startMin - b.slot.startMin);

      // Columnas paralelas en caso de tope
      const cols = [];
      for (const blk of blocks) {
        let placed = false;
        for (const col of cols) {
          if (col[col.length - 1].slot.endMin <= blk.slot.startMin) {
            col.push(blk); placed = true; break;
          }
        }
        if (!placed) cols.push([blk]);
      }

      const numCols = Math.max(1, cols.length);
      const colW = dayColW / numCols;

      cols.forEach((col, cIdx) => {
        for (const blk of col) {
          const { section, color, slot } = blk;
          const { startPos, endPos } = UnabParser.getSlotModuleBounds(slot, modules);
          const { top, height: rawBlkH } = UnabParser.calcBlockPx(startPos, endPos, rowH, gap);

          const topY = matrixY + top;
          const blkH = Math.min(rawBlkH, matrixY + gridH - topY);
          const x = dx + cIdx * colW + 1;
          const w = colW - 2;

          ctx.save();
          // Recortar estrictamente al borde redondeado de la tarjeta para que NADA se salga
          roundRectPath(ctx, x, topY, w, blkH, 9);
          ctx.fillStyle = hexToRgba(color, theme.cardBgAlpha);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, theme.cardBorderAlpha);
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.clip();

          // Barra lateral izquierda 4.5px
          ctx.fillStyle = color;
          ctx.fillRect(x, topY, 4.5, blkH);

          const padL = 11;
          const padR = 8;
          const tx = x + padL;
          const tw = Math.max(40, w - padL - padR);

          // Badge de tipo (TEO/AYU/TAL/CLI/TER/LAB) arriba a la derecha
          ctx.font = `800 9.5px ${font}`;
          const tBadgeW = ctx.measureText(section.tipo).width + 10;
          const tBadgeX = x + w - tBadgeW - padR;
          const tBadgeY = topY + 7;
          roundRectPath(ctx, tBadgeX, tBadgeY, tBadgeW, 17, 4);
          ctx.fillStyle = theme.typeBadgeBg;
          ctx.fill();
          ctx.fillStyle = theme.typeBadgeText;
          ctx.textAlign = "center";
          ctx.fillText(section.tipo, tBadgeX + tBadgeW / 2, tBadgeY + 12);
          ctx.textAlign = "left";

          // Fila inferior reservada: Hora + Sala (izq) y NRC pill (der)
          const bottomBaseline = topY + blkH - 10;
          const nrcTxt = section.nrc;
          ctx.font = `700 10px ${monoFont}`;
          const nrcW = ctx.measureText(nrcTxt).width + 12;
          const showNrcPill = tw >= 115;
          const bottomReservedTop = bottomBaseline - 18;

          // Título del ramo (1 o 2 líneas según altura real disponible)
          ctx.fillStyle = theme.textPrimary;
          ctx.font = `700 ${isMobile ? 12 : 12.5}px ${font}`;
          const maxTitleLines = blkH >= 115 ? 2 : 1;
          const titleLines = wrapTextLines(ctx, section.titulo, tw - tBadgeW - 6, maxTitleLines);
          let cursorY = topY + 20;
          for (const line of titleLines) {
            ctx.fillText(line, tx, cursorY);
            cursorY += 15;
          }

          // Profesor (solo si hay espacio vertical limpio antes del pie de tarjeta)
          if (cursorY + 4 < bottomReservedTop - 4) {
            ctx.fillStyle = theme.textSecondary;
            ctx.font = `500 11px ${font}`;
            ctx.fillText(truncateText(ctx, section.profesor, tw), tx, cursorY + 2);
            cursorY += 15;
          }

          // Código + Sección extra si la tarjeta es alta (3+ módulos)
          if (cursorY + 6 < bottomReservedTop - 4) {
            ctx.fillStyle = theme.textMuted;
            ctx.font = `600 10.5px ${monoFont}`;
            ctx.fillText(truncateText(ctx, `${section.codigo} · Sec ${section.seccion}`, tw), tx, cursorY + 2);
          }

          // Dibujar fila inferior (Hora + Sala + Pill NRC)
          if (showNrcPill) {
            const nrcX = x + w - nrcW - padR;
            const nrcY = bottomBaseline - 12;
            roundRectPath(ctx, nrcX, nrcY, nrcW, 17, 8.5);
            ctx.fillStyle = theme.nrcBg;
            ctx.fill();
            ctx.strokeStyle = theme.nrcBorder;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = theme.nrcText;
            ctx.textAlign = "center";
            ctx.fillText(nrcTxt, nrcX + nrcW / 2, nrcY + 12);
            ctx.textAlign = "left";
          }

          ctx.fillStyle = theme.textSecondary;
          ctx.font = `600 10.5px ${font}`;
          const roomTxt = slot.room || section.modalidad;
          const footStr = `${slot.start}–${slot.end} · ${roomTxt}`;
          const footMaxW = showNrcPill ? tw - nrcW - 6 : tw;
          ctx.fillText(truncateText(ctx, footStr, footMaxW), tx, bottomBaseline);

          ctx.restore();
        }
      });
    }

    // 7. Tabla resumen de NRCs (adaptada a PC y a Celular sin superposiciones)
    if (summaryBoxH > 0) {
      const sy = cardY + mainCardH + summaryGap;
      roundRectPath(ctx, cardX, sy, cardW, summaryBoxH, 14);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 13.5px ${font}`;
      ctx.fillText("Resumen de NRCs para Inscripción", innerX, sy + 27);

      let ry = sy + summaryHeaderH;
      for (const { section, color } of sortedSummary) {
        if (isMobile) {
          // Tarjeta compacta de 2 líneas para que nada se superponga en vertical
          roundRectPath(ctx, innerX, ry, innerW, summaryRowH - 6, 8);
          ctx.fillStyle = theme.summaryRowBg;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(innerX + 14, ry + 15, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();

          ctx.fillStyle = theme.nrcText;
          ctx.font = `700 12px ${monoFont}`;
          ctx.fillText(`NRC ${section.nrc}`, innerX + 26, ry + 19);

          ctx.fillStyle = theme.textPrimary;
          ctx.font = `700 12px ${font}`;
          const headTxt = `${section.codigo} (${section.tipo} Sec ${section.seccion}) · ${section.titulo}`;
          ctx.fillText(truncateText(ctx, headTxt, innerW - 210), innerX + 114, ry + 19);

          ctx.textAlign = "right";
          ctx.fillStyle = theme.textMuted;
          ctx.font = `600 11px ${font}`;
          ctx.fillText(section.modalidad, innerX + innerW - 12, ry + 19);
          ctx.textAlign = "left";

          const slotTxt = section.slots.map(s => `${s.day} ${s.start}–${s.end}${s.room ? ` (${s.room})` : ""}`).join(" ; ");
          ctx.fillStyle = theme.textSecondary;
          ctx.font = `500 11px ${font}`;
          ctx.fillText(truncateText(ctx, `${section.profesor} · ${slotTxt}`, innerW - 38), innerX + 26, ry + 35);
        } else {
          // Fila horizontal con anchos proporcionales exactos
          const colNrcX = innerX + 20;
          const colCodeX = innerX + 112;
          const colTitleX = innerX + 295;
          const colTitleW = Math.floor(innerW * 0.30);
          const colProfX = colTitleX + colTitleW + 16;
          const colModW = 92;
          const colProfW = Math.max(100, innerX + innerW - colProfX - colModW - 12);

          const baseLine = ry + 20;

          ctx.beginPath();
          ctx.arc(innerX + 6, baseLine - 4, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();

          ctx.fillStyle = theme.nrcText;
          ctx.font = `700 12px ${monoFont}`;
          ctx.fillText(`NRC ${section.nrc}`, colNrcX, baseLine);

          ctx.fillStyle = theme.textSecondary;
          ctx.font = `600 12px ${font}`;
          ctx.fillText(truncateText(ctx, `${section.codigo} · ${section.tipo} Sec ${section.seccion}`, colTitleX - colCodeX - 10), colCodeX, baseLine);

          ctx.fillStyle = theme.textPrimary;
          ctx.font = `600 12px ${font}`;
          ctx.fillText(truncateText(ctx, section.titulo, colTitleW), colTitleX, baseLine);

          ctx.fillStyle = theme.textSecondary;
          ctx.font = `500 11.5px ${font}`;
          ctx.fillText(truncateText(ctx, section.profesor, colProfW), colProfX, baseLine);

          ctx.textAlign = "right";
          ctx.fillStyle = theme.textMuted;
          ctx.font = `600 11px ${font}`;
          ctx.fillText(section.modalidad, innerX + innerW, baseLine);
          ctx.textAlign = "left";
        }

        ry += summaryRowH;
      }
    }

    // 8. Pie discreto
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 11px ${font}`;
    ctx.fillText("HorariosUNAB · Generado localmente sin registro", cardX + 4, height - 14);

    return canvas;
  }

  function downloadCanvasPng(canvas, filename) {
    const link = document.createElement("a");
    link.download = filename || "mi-horario-unab.png";
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function copyCanvasToClipboard(canvas) {
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
      throw new Error("Tu navegador bloquea copiar imágenes en archivos locales. Usa 'Descargar PNG'.");
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  }

  global.ScheduleExporter = {
    renderScheduleCanvas,
    downloadCanvasPng,
    copyCanvasToClipboard
  };
})(window);
