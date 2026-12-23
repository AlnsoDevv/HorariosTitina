// Exportador nativo de horarios a PNG 2x Retina con estética HorariosUDP y módulos exactos UNAB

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
      typeBadgeBg: "rgba(10, 10, 13, 0.78)",
      typeBadgeText: "#E2E8F0",
      nrcBg: "rgba(16, 185, 129, 0.14)",
      nrcBorder: "rgba(16, 185, 129, 0.35)",
      nrcText: "#6EE7B7",
      cardBgAlpha: 0.16,
      cardBorderAlpha: 0.48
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
      cardBgAlpha: 0.14,
      cardBorderAlpha: 0.5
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
      cardBgAlpha: 0.16,
      cardBorderAlpha: 0.48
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

  function wrapTextLines(ctx, text, maxWidth, maxLines) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const test = current ? current + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length === maxLines) {
      let last = lines[maxLines - 1];
      while (ctx.measureText(last).width > maxWidth && last.length > 3) {
        last = last.slice(0, -2) + "…";
      }
      lines[maxLines - 1] = last;
    }
    return lines;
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
    const scale = 2;
    const isMobile = layout === "mobile";
    const modules = UnabParser.getActiveModules(selectedSections);

    const width = isMobile ? 960 : 1400;
    const outerPad = isMobile ? 24 : 34;
    const cardPad = isMobile ? 16 : 22;
    const headerH = 68;
    const dayHeaderH = 38;
    const gap = 6;
    const colGap = 8;
    const timeColW = isMobile ? 92 : 104;
    const rowH = isMobile ? 56 : 48;
    const gridH = modules.length * rowH + (modules.length - 1) * gap;

    const summaryRowH = 32;
    const summaryHeaderH = 38;
    const summaryGap = 20;
    const summaryBoxH = includeSummary && selectedSections.length > 0
      ? summaryHeaderH + selectedSections.length * summaryRowH + 14
      : 0;

    const footerH = 32;
    const mainCardH = headerH + dayHeaderH + 12 + gridH + cardPad;
    const height = outerPad + mainCardH + (summaryBoxH ? summaryGap + summaryBoxH : 0) + footerH + outerPad;

    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    const font = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    // Fondo general
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    // Tarjeta principal del horario
    const cardX = outerPad;
    const cardY = outerPad;
    const cardW = width - outerPad * 2;
    roundRectPath(ctx, cardX, cardY, cardW, mainCardH, 16);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Encabezado dentro de la tarjeta
    const innerX = cardX + cardPad;
    const innerW = cardW - cardPad * 2;

    ctx.fillStyle = theme.textPrimary;
    ctx.font = `700 ${isMobile ? 20 : 22}px ${font}`;
    ctx.fillText(title || "Mi Horario UNAB", innerX, cardY + 33);

    ctx.fillStyle = theme.textSecondary;
    ctx.font = `500 12.5px ${font}`;
    ctx.fillText(subtitle || "", innerX, cardY + 53);

    // Badge derecho con métricas
    const uniqueCourses = new Set(selectedSections.map(i => i.section.codigo)).size;
    let totalMins = 0;
    selectedSections.forEach(i => i.section.slots.forEach(s => { totalMins += (s.endMin - s.startMin); }));
    const hrsStr = (totalMins / 60).toFixed(1).replace(".0", "");
    const statBadge = `${uniqueCourses} ${uniqueCourses === 1 ? "ramo" : "ramos"} · ${selectedSections.length} NRCs · ${hrsStr} hrs`;

    ctx.font = `600 12px ${font}`;
    const sbW = ctx.measureText(statBadge).width + 24;
    const sbX = innerX + innerW - sbW;
    const sbY = cardY + 18;
    roundRectPath(ctx, sbX, sbY, sbW, 30, 15);
    ctx.fillStyle = theme.dayPillBg;
    ctx.fill();
    ctx.strokeStyle = theme.dayPillBorder;
    ctx.stroke();
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = "center";
    ctx.fillText(statBadge, sbX + sbW / 2, sbY + 19);
    ctx.textAlign = "left";

    // Línea divisoria header
    ctx.strokeStyle = theme.cardBorder;
    ctx.beginPath();
    ctx.moveTo(cardX, cardY + headerH);
    ctx.lineTo(cardX + cardW, cardY + headerH);
    ctx.stroke();

    // Cabecera de días
    const dayRowY = cardY + headerH + 12;
    const dayColW = (innerW - timeColW - colGap * days.length) / days.length;

    ctx.fillStyle = theme.textMuted;
    ctx.font = `700 10.5px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText("MÓDULO", innerX + timeColW / 2, dayRowY + 23);

    days.forEach((d, idx) => {
      const dx = innerX + timeColW + colGap + idx * (dayColW + colGap);
      roundRectPath(ctx, dx, dayRowY, dayColW, dayHeaderH, 8);
      ctx.fillStyle = theme.dayPillBg;
      ctx.fill();
      ctx.strokeStyle = theme.dayPillBorder;
      ctx.stroke();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `600 13px ${font}`;
      const label = UnabParser.DAY_LABELS[d] || d;
      ctx.fillText(isMobile && days.length > 5 ? label.slice(0, 3) : label, dx + dayColW / 2, dayRowY + 24);
    });
    ctx.textAlign = "left";

    // Grilla de módulos exactos UNAB (M1..M12/M13)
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
      ctx.font = `800 10.5px ${font}`;
      ctx.textAlign = "left";
      ctx.fillText(mod.id, innerX + 10, ry + rowH / 2 + 4);

      ctx.textAlign = "right";
      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 12.5px ${font}`;
      ctx.fillText(mod.start, innerX + timeColW - 10, ry + rowH / 2 - 2);

      ctx.fillStyle = theme.textMuted;
      ctx.font = `500 10.5px ${font}`;
      ctx.fillText(mod.end, innerX + timeColW - 10, ry + rowH / 2 + 13);
      ctx.textAlign = "left";

      // Celdas vacías de cada día
      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const dx = innerX + timeColW + colGap + dIdx * (dayColW + colGap);
        roundRectPath(ctx, dx, ry, dayColW, rowH, 7);
        ctx.fillStyle = theme.emptyCellBg;
        ctx.fill();
        ctx.strokeStyle = theme.emptyCellBorder;
        ctx.stroke();
      }
    }

    // Bloques de cursos por día alineados exactamente a los módulos UNAB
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
          const { top, height } = UnabParser.calcBlockPx(startPos, endPos, rowH, gap);

          const topY = matrixY + top;
          const blkH = height;
          const x = dx + cIdx * colW + 1;
          const w = colW - 2;

          // Fondo de tarjeta translúcida
          roundRectPath(ctx, x, topY, w, blkH, 9);
          ctx.fillStyle = hexToRgba(color, theme.cardBgAlpha);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, theme.cardBorderAlpha);
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Barra lateral 4px
          roundRectPath(ctx, x, topY, 4.5, blkH, 4);
          ctx.fillStyle = color;
          ctx.fill();

          const tx = x + 11;
          const tw = w - 18;

          // Badge tipo (arriba derecha)
          ctx.font = `800 9.5px ${font}`;
          const tBadgeW = ctx.measureText(section.tipo).width + 10;
          const tBadgeX = x + w - tBadgeW - 7;
          const tBadgeY = topY + 7;
          roundRectPath(ctx, tBadgeX, tBadgeY, tBadgeW, 17, 4);
          ctx.fillStyle = theme.typeBadgeBg;
          ctx.fill();
          ctx.fillStyle = theme.typeBadgeText;
          ctx.textAlign = "center";
          ctx.fillText(section.tipo, tBadgeX + tBadgeW / 2, tBadgeY + 12);
          ctx.textAlign = "left";

          // Título del ramo
          ctx.fillStyle = theme.textPrimary;
          ctx.font = `700 12px ${font}`;
          const titleLines = wrapTextLines(ctx, section.titulo, tw - tBadgeW - 4, blkH >= 96 ? 2 : 1);
          let ty = topY + 19;
          for (const line of titleLines) {
            ctx.fillText(line, tx, ty);
            ty += 15;
          }

          // Profesor
          if (blkH >= 64) {
            ctx.fillStyle = theme.textSecondary;
            ctx.font = `500 11px ${font}`;
            const profLine = wrapTextLines(ctx, section.profesor, tw, 1)[0] || "";
            ctx.fillText(profLine, tx, ty + 1);
          }

          // Fila inferior: Sec + Sala + Horario (izq) y Pill NRC (der)
          const bottomY = topY + blkH - 10;
          const nrcTxt = section.nrc;
          ctx.font = `700 10px ui-monospace, Menlo, monospace`;
          const nrcW = ctx.measureText(nrcTxt).width + 12;
          const nrcX = x + w - nrcW - 7;
          const nrcY = bottomY - 12;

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

          ctx.fillStyle = theme.textSecondary;
          ctx.font = `500 10.5px ${font}`;
          const roomTxt = slot.room || section.modalidad;
          const footStr = `${slot.start}–${slot.end} · ${roomTxt}`;
          ctx.fillText(wrapTextLines(ctx, footStr, tw - nrcW - 6, 1)[0] || "", tx, bottomY);
        }
      });
    }

    // Tabla resumen de NRCs (opcional)
    if (summaryBoxH > 0) {
      const sy = cardY + mainCardH + summaryGap;
      roundRectPath(ctx, cardX, sy, cardW, summaryBoxH, 14);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 13px ${font}`;
      ctx.fillText("Resumen de NRCs para Inscripción", innerX, sy + 24);

      const sorted = [...selectedSections].sort((a, b) =>
        a.section.codigo.localeCompare(b.section.codigo) || a.section.tipo.localeCompare(b.section.tipo)
      );

      let ry = sy + summaryHeaderH + 14;
      for (const { section, color } of sorted) {
        ctx.beginPath();
        ctx.arc(innerX + 6, ry - 4, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        ctx.fillStyle = theme.nrcText;
        ctx.font = `700 12px ui-monospace, Menlo, monospace`;
        ctx.fillText(`NRC ${section.nrc}`, innerX + 20, ry);

        ctx.fillStyle = theme.textSecondary;
        ctx.font = `600 12px ${font}`;
        ctx.fillText(`${section.codigo} · ${section.tipo} Sec ${section.seccion}`, innerX + 105, ry);

        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 12px ${font}`;
        const titleW = isMobile ? 250 : 410;
        ctx.fillText(wrapTextLines(ctx, section.titulo, titleW, 1)[0] || "", innerX + 285, ry);

        const profX = innerX + 285 + titleW + 16;
        const profW = innerW - (profX - innerX) - 105;
        if (profW > 80) {
          ctx.fillStyle = theme.textSecondary;
          ctx.font = `500 11.5px ${font}`;
          ctx.fillText(wrapTextLines(ctx, section.profesor, profW, 1)[0] || "", profX, ry);
        }

        ctx.textAlign = "right";
        ctx.fillStyle = theme.textMuted;
        ctx.font = `600 11px ${font}`;
        ctx.fillText(section.modalidad, innerX + innerW, ry);
        ctx.textAlign = "left";

        ry += summaryRowH;
      }
    }

    // Marca discreta al pie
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
