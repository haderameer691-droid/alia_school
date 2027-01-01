// Standalone Arabic RTL PDF generator for Jadwali (zero external dependencies)
// Supports: 1-up Landscape & 2-up Portrait (halves), Mixed-orientation pages, Subject-only, Master, Shaghir, Reports

const FONT_FAM = '"IBM Plex Sans Arabic", Tahoma, "Segoe UI", Arial, sans-serif';

async function ensureFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('400 24px "IBM Plex Sans Arabic"'),
      document.fonts.load('700 24px "IBM Plex Sans Arabic"')
    ]);
    await document.fonts.ready;
  } catch (e) {}
}

function setFont(ctx, sizePt, bold) {
  ctx.font = `${bold ? 700 : 400} ${sizePt}px ${FONT_FAM}`;
}

function lineText(spans) {
  return (spans || []).map(s => (s && s.t != null ? String(s.t) : "")).join(" ").trim();
}

function wrapText(ctx, text, maxW, maxLines) {
  if (!text) return [];
  if (ctx.measureText(text).width <= maxW || maxLines <= 1) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [text];
  const out = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const nxt = cur + " " + words[i];
    if (ctx.measureText(nxt).width <= maxW) {
      cur = nxt;
    } else {
      out.push(cur);
      cur = words[i];
      if (out.length === maxLines - 1) {
        out.push(words.slice(i).join(" "));
        return out;
      }
    }
  }
  if (cur) out.push(cur);
  return out;
}

function drawFittedText(ctx, text, x, y, maxW, sizePt, bold, color, align = "center") {
  if (!text) return;
  let sz = sizePt;
  setFont(ctx, sz, bold);
  const w = ctx.measureText(text).width;
  if (w > maxW && maxW > 6) {
    sz = Math.max(5.5, sz * (maxW / w) * 0.97);
    setFont(ctx, sz, bold);
  }
  ctx.fillStyle = color || "#000000";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function drawCellLines(ctx, lines, cx, cy, cw, ch, isMaster) {
  if (!lines || !lines.length) return;
  const padX = isMaster ? 2 : 4;
  const padY = isMaster ? 1.5 : 3;
  const maxW = Math.max(4, cw - padX * 2);
  const maxH = Math.max(4, ch - padY * 2);

  const raw = [];
  for (const spans of lines) {
    const txt = lineText(spans);
    if (!txt) continue;
    const sp0 = spans.find(s => s && s.t) || spans[0] || {};
    raw.push({
      text: txt,
      size: Number(sp0.s) || 11,
      bold: !!sp0.b,
      color: sp0.c || "#000000"
    });
  }
  if (!raw.length) return;

  const items = [];
  const allowWrap = !isMaster && maxH >= 22 && raw.length <= 2;
  for (const r of raw) {
    setFont(ctx, r.size, r.bold);
    if (allowWrap && ctx.measureText(r.text).width > maxW) {
      const maxL = raw.length === 1 ? 3 : 2;
      const wrapped = wrapText(ctx, r.text, maxW, maxL);
      for (const wline of wrapped) {
        items.push({ text: wline, size: r.size, bold: r.bold, color: r.color });
      }
    } else {
      items.push(r);
    }
  }

  const lineGap = isMaster ? 1.12 : 1.24;
  let totalH = items.reduce((s, it) => s + it.size * lineGap, 0);
  let vScale = 1;
  if (totalH > maxH) {
    vScale = Math.max(0.45, maxH / totalH);
    totalH *= vScale;
  }

  const centerX = cx + cw / 2;
  let curY = cy + (ch - totalH) / 2;
  for (const it of items) {
    const effSz = Math.max(5.5, it.size * vScale);
    const lh = effSz * lineGap;
    drawFittedText(ctx, it.text, centerX, curY + lh / 2, maxW, effSz, it.bold, it.color, "center");
    curY += lh;
  }
}

function drawBarCell(ctx, bar, cx, cy, cw, ch) {
  const padX = 8;
  const bw = Math.max(10, cw - padX * 2);
  const bh = Math.min(12, Math.max(6, ch * 0.45));
  const x = cx + padX;
  const y = cy + (ch - bh) / 2;
  const r = bh / 2;

  const rrect = (rx, ry, rw, rh, rad) => {
    const rr = Math.min(rad, rw / 2, rh / 2);
    ctx.beginPath();
    ctx.moveTo(rx + rr, ry);
    ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rr);
    ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rr);
    ctx.arcTo(rx, ry + rh, rx, ry, rr);
    ctx.arcTo(rx, ry, rx + rw, ry, rr);
    ctx.closePath();
  };

  ctx.fillStyle = "#edf1f6";
  rrect(x, y, bw, bh, r);
  ctx.fill();

  const v = Math.max(0, Math.min(1, Number(bar.v) || 0));
  if (v > 0) {
    const fw = Math.max(bh, bw * v);
    ctx.fillStyle = bar.c || "#1e3a66";
    rrect(x + bw - fw, y, fw, bh, r);
    ctx.fill();
  }

  if (bar.avg != null) {
    const av = Math.max(0, Math.min(1, Number(bar.avg) || 0));
    const ax = x + bw - bw * av;
    ctx.save();
    ctx.strokeStyle = "#4b5563";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([2.5, 2]);
    ctx.beginPath();
    ctx.moveTo(ax, y - 3);
    ctx.lineTo(ax, y + bh + 3);
    ctx.stroke();
    ctx.restore();
  }
}

function renderRegion(ctx, page, originY, wPt, regionH, compact) {
  const tbl = page.table || {};
  const isMaster = !!tbl.master;
  const mx = isMaster || compact ? 14 : 18;
  const mt = compact ? 8 : isMaster ? 10 : 14;
  const mb = compact ? 8 : isMaster ? 10 : 14;
  const cw = wPt - mx * 2;
  const topY = originY + mt;
  const botLimitY = originY + regionH - mb;

  // 1. Header
  const headTitleSz = compact ? 13 : isMaster ? 14 : 16.5;
  const headSubSz = compact ? 12 : isMaster ? 11.5 : 14;
  const hasSub = !!(page.sub && String(page.sub).trim());
  const headH = compact ? (hasSub ? 32 : 20) : isMaster ? (hasSub ? 34 : 22) : (hasSub ? 44 : 30);

  const rightLines = (page.right || []).filter(Boolean);
  if (rightLines.length) {
    const rx = wPt - mx;
    const step = compact || isMaster ? 11.5 : 14;
    let ry = topY + (headH - rightLines.length * step) / 2 + step / 2;
    for (const rl of rightLines) {
      drawFittedText(ctx, String(rl), rx, ry, cw * 0.28, compact ? 10.5 : isMaster ? 11 : 12.5, true, "#000000", "right");
      ry += step;
    }
  }

  const metaLines = (page.meta || []).filter(Boolean);
  if (metaLines.length) {
    const lx = mx;
    const step = compact || isMaster ? 10.5 : 13;
    let ly = topY + (headH - metaLines.length * step) / 2 + step / 2;
    for (const ml of metaLines) {
      drawFittedText(ctx, String(ml), lx, ly, cw * 0.26, compact ? 9 : isMaster ? 9.5 : 11, false, "#111111", "left");
      ly += step;
    }
  }

  const centerMaxW = cw * (rightLines.length || metaLines.length ? 0.50 : 0.96);
  if (hasSub) {
    drawFittedText(ctx, String(page.title || ""), wPt / 2, topY + headH * 0.28, centerMaxW, headTitleSz, true, "#000000", "center");
    drawFittedText(ctx, String(page.sub), wPt / 2, topY + headH * 0.74, cw * 0.86, headSubSz, true, "#111111", "center");
  } else {
    drawFittedText(ctx, String(page.title || ""), wPt / 2, topY + headH * 0.50, centerMaxW, headTitleSz, true, "#000000", "center");
  }

  const headLineY = topY + headH + 2.5;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = compact ? 1.2 : 1.4;
  ctx.beginPath();
  ctx.moveTo(mx, headLineY);
  ctx.lineTo(wPt - mx, headLineY);
  ctx.stroke();

  // 2. Reserve bottom for note + foot
  const footItems = Array.isArray(page.foot) ? page.foot : [];
  const footH = footItems.length ? (compact ? 32 : isMaster ? 32 : 46) : 0;
  const noteH = page.note ? (compact ? 14 : 18) : 0;
  const tableTop = headLineY + (compact || isMaster ? 5 : 8);
  const tableBottom = botLimitY - footH - noteH - (footH || noteH ? 4 : 0);
  const availH = Math.max(50, tableBottom - tableTop);

  // 3. Table layout (RTL: col 0 is rightmost)
  const colsSpec = tbl.cols || [];
  const wtsSpec = tbl.wts || [];
  const numCols = colsSpec.length;
  let actualTableBottom = tableTop;

  if (numCols > 0) {
    let fixedSum = 0;
    let flexSum = 0;
    for (let c = 0; c < numCols; c++) {
      if (colsSpec[c] > 0) fixedSum += colsSpec[c];
      else flexSum += (wtsSpec[c] || 1);
    }
    const remW = Math.max(0, cw - fixedSum);
    const colW = new Array(numCols);
    const scaleFixed = fixedSum > cw ? (cw / fixedSum) : 1;
    for (let c = 0; c < numCols; c++) {
      if (colsSpec[c] > 0) colW[c] = colsSpec[c] * scaleFixed;
      else colW[c] = flexSum > 0 ? remW * ((wtsSpec[c] || 1) / flexSum) : 0;
    }

    const colRight = new Array(numCols);
    const colLeft = new Array(numCols);
    let rx = wPt - mx;
    for (let c = 0; c < numCols; c++) {
      colRight[c] = rx;
      colLeft[c] = rx - colW[c];
      rx = colLeft[c];
    }

    const heads = tbl.heads || (tbl.head ? [tbl.head] : []);
    const rows = tbl.rows || [];
    const baseHeadH = tbl.headH || (compact ? 20 : 22);
    const headRowH = heads.length ? Math.min(baseHeadH, (availH * 0.30) / heads.length) : 0;
    const headsTotalH = heads.length * headRowH;
    const bodyAvailH = Math.max(20, availH - headsTotalH);
    const rawBodyRowH = rows.length ? bodyAvailH / rows.length : 0;
    const bodyRowH = tbl.maxRowH ? Math.min(rawBodyRowH, tbl.maxRowH) : rawBodyRowH;

    const allRows = [
      ...heads.map(hrow => ({ isHead: true, thick: false, cells: Array.isArray(hrow) ? hrow : (hrow.cells || []), h: headRowH })),
      ...rows.map(r => ({ isHead: false, thick: !!r.thick, cells: Array.isArray(r) ? r : (r.cells || []), h: bodyRowH }))
    ];

    const rowY = new Array(allRows.length + 1);
    rowY[0] = tableTop;
    for (let r = 0; r < allRows.length; r++) rowY[r + 1] = rowY[r] + allRows[r].h;
    actualTableBottom = rowY[allRows.length];

    const covered = Array.from({ length: allRows.length }, () => new Uint8Array(numCols));

    for (let r = 0; r < allRows.length; r++) {
      const row = allRows[r];
      const cells = row.cells;
      for (let c = 0; c < numCols; c++) {
        if (covered[r][c]) continue;
        const cell = c < cells.length ? cells[c] : null;

        if (cell === null || cell === undefined) {
          const cx = colLeft[c];
          const cwCell = colW[c];
          const cy = rowY[r];
          const chCell = row.h;
          if (row.isHead) {
            ctx.fillStyle = tbl.headBg || "#e8e8e8";
            ctx.fillRect(cx, cy, cwCell, chCell);
          }
          ctx.strokeStyle = "#222222";
          ctx.lineWidth = 0.65;
          ctx.strokeRect(cx, cy, cwCell, chCell);
          continue;
        }

        const rspan = Math.max(1, Math.min(allRows.length - r, Number(cell.rspan || cell.span) || 1));
        const cspan = Math.max(1, Math.min(numCols - c, Number(cell.cspan) || 1));
        for (let rr = r; rr < r + rspan; rr++) {
          for (let cc = c; cc < c + cspan; cc++) {
            covered[rr][cc] = 1;
          }
        }

        const cx = colLeft[c + cspan - 1];
        const cwCell = colRight[c] - cx;
        const cy = rowY[r];
        const chCell = rowY[r + rspan] - cy;

        const bg = cell.bg || (row.isHead ? (tbl.headBg || "#e8e8e8") : null);
        if (bg) {
          ctx.fillStyle = bg;
          ctx.fillRect(cx, cy, cwCell, chCell);
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(cx + 0.5, cy + 0.5, Math.max(0, cwCell - 1), Math.max(0, chCell - 1));
        ctx.clip();

        if (cell.bar) {
          drawBarCell(ctx, cell.bar, cx, cy, cwCell, chCell);
        } else if (cell.up && cell.lines && cell.lines.length) {
          const sp0 = (cell.lines[0] && cell.lines[0][0]) || {};
          const txt = cell.lines.map(lineText).filter(Boolean).join(" ");
          ctx.save();
          ctx.translate(cx + cwCell / 2, cy + chCell / 2);
          ctx.rotate(-Math.PI / 2);
          drawFittedText(ctx, txt, 0, 0, Math.max(10, chCell - 6), Number(sp0.s) || 12, !!sp0.b, sp0.c || "#000000", "center");
          ctx.restore();
        } else if (cell.lines && cell.lines.length) {
          drawCellLines(ctx, cell.lines, cx, cy, cwCell, chCell, isMaster && !row.isHead);
        }
        ctx.restore();

        ctx.strokeStyle = "#222222";
        ctx.lineWidth = 0.65;
        ctx.strokeRect(cx, cy, cwCell, chCell);
      }
    }

    ctx.strokeStyle = "#000000";

    if (heads.length > 0) {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, rowY[heads.length]);
      ctx.lineTo(wPt - mx, rowY[heads.length]);
      ctx.stroke();
    }

    ctx.lineWidth = 1.4;
    for (let r = heads.length; r < allRows.length; r++) {
      if (allRows[r].thick && r > heads.length) {
        ctx.beginPath();
        ctx.moveTo(mx, rowY[r]);
        ctx.lineTo(wPt - mx, rowY[r]);
        ctx.stroke();
      }
    }

    const vlines = Array.isArray(tbl.vlines) ? tbl.vlines : [];
    ctx.lineWidth = 1.5;
    for (const vc of vlines) {
      if (vc >= 0 && vc < numCols - 1) {
        const vx = colLeft[vc];
        ctx.beginPath();
        ctx.moveTo(vx, tableTop);
        ctx.lineTo(vx, actualTableBottom);
        ctx.stroke();
      }
    }

    ctx.lineWidth = 1.6;
    ctx.strokeRect(mx, tableTop, cw, actualTableBottom - tableTop);
  }

  // 4. Optional note under table
  let curBotY = actualTableBottom + (compact ? 3 : 5);
  if (page.note) {
    drawFittedText(ctx, String(page.note), wPt - mx, curBotY + (compact ? 6 : 8), cw, compact ? 9.5 : 11, true, "#000000", "right");
    curBotY += noteH;
  }

  // 5. Footer signatures
  if (footItems.length) {
    const fy = Math.max(curBotY + 3, botLimitY - footH + 2);
    const nF = footItems.length;
    const leftSingle = nF === 1 && footItems[0] && footItems[0].align === "left";
    const slotW = leftSingle ? Math.min(200, cw * 0.36) : cw / nF;
    const lblSz = compact || isMaster ? 9.5 : 11.5;
    const nmSz = compact || isMaster ? 10 : 12.5;

    for (let i = 0; i < nF; i++) {
      const item = footItems[i];
      if (!item || item.empty) continue;
      const cx = leftSingle ? (mx + slotW * 0.5) : ((wPt - mx) - slotW * (i + 0.5));

      if (item.nameFirst) {
        if (item.name) {
          drawFittedText(ctx, String(item.name), cx, fy + (compact || isMaster ? 8 : 11), slotW - 10, nmSz + 1, true, "#000000", "center");
        }
        drawFittedText(ctx, String(item.label || ""), cx, fy + (compact || isMaster ? 21 : 28), slotW - 10, lblSz + 0.5, true, "#111111", "center");
      } else {
        drawFittedText(ctx, String(item.label || ""), cx, fy + 5, slotW - 10, lblSz, false, "#111111", "center");
        if (item.plain) {
          drawFittedText(ctx, String(item.name || ""), cx, fy + (compact || isMaster ? 20 : 30), slotW - 10, nmSz, true, "#000000", "center");
        } else {
          const lineY = fy + (compact || isMaster ? 17 : 26);
          const halfL = Math.min(72, slotW * 0.36);
          ctx.save();
          ctx.strokeStyle = "#333333";
          ctx.lineWidth = 0.8;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(cx - halfL, lineY);
          ctx.lineTo(cx + halfL, lineY);
          ctx.stroke();
          ctx.restore();
          if (item.name) {
            drawFittedText(ctx, String(item.name), cx, lineY + (compact || isMaster ? 8.5 : 11), slotW - 10, nmSz, true, "#000000", "center");
          }
        }
      }
    }
  }
}

function renderPageToCanvas(canvas, ctx, page, wPt, hPt, scale) {
  canvas.width = Math.round(wPt * scale);
  canvas.height = Math.round(hPt * scale);

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.direction = "rtl";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, wPt, hPt);

  if (Array.isArray(page.halves) && page.halves.length) {
    const gap = 10;
    const halfH = (hPt - gap) / 2;
    renderRegion(ctx, page.halves[0], 0, wPt, halfH, true);
    if (page.halves[1]) {
      const midY = halfH + gap / 2;
      ctx.save();
      ctx.strokeStyle = "#888888";
      ctx.lineWidth = 0.9;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(14, midY);
      ctx.lineTo(wPt - 14, midY);
      ctx.stroke();
      ctx.restore();
      renderRegion(ctx, page.halves[1], halfH + gap, wPt, halfH, true);
    }
  } else {
    renderRegion(ctx, page, 0, wPt, hPt, false);
  }
}

async function canvasToJpegBytes(canvas, quality = 0.92) {
  const blob = await new Promise(resolve => {
    try {
      canvas.toBlob(b => resolve(b), "image/jpeg", quality);
    } catch (e) {
      resolve(null);
    }
  });
  if (blob && blob.arrayBuffer) {
    return new Uint8Array(await blob.arrayBuffer());
  }
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const b64 = dataUrl.split(",")[1];
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function buildPdf(pagesData) {
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const pushStr = s => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = b => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xFF, 0xFF, 0xFF, 0xFF, 0x0A]));

  const N = pagesData.length;
  const totalObjs = 2 + N * 3;
  const offsets = new Array(totalObjs + 1).fill(0);

  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const kids = [];
  for (let i = 0; i < N; i++) kids.push(`${3 + i * 3} 0 R`);
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${N} >>\nendobj\n`);

  for (let i = 0; i < N; i++) {
    const p = pagesData[i];
    const pageObj = 3 + i * 3;
    const imgObj = 4 + i * 3;
    const contObj = 5 + i * 3;
    const wStr = p.wPt.toFixed(2);
    const hStr = p.hPt.toFixed(2);

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n` +
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wStr} ${hStr}] ` +
      `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> ` +
      `/Contents ${contObj} 0 R >>\nendobj\n`
    );

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n` +
      `<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`
    );
    pushBytes(p.jpeg);
    pushStr("\nendstream\nendobj\n");

    const streamStr = `q\n${wStr} 0 0 ${hStr} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contObj] = offset;
    pushStr(`${contObj} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  }

  const xrefPos = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  }

  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.length;
  }
  return out;
}

export async function makePdf(doc, onProgress) {
  if (!doc || !Array.isArray(doc.pages) || !doc.pages.length) {
    throw new Error("لا توجد صفحات لتصديرها");
  }
  await ensureFonts();

  const isA3 = doc.paper === "A3";
  const shortSide = isA3 ? 841.89 : 595.28;
  const longSide = isA3 ? 1190.55 : 841.89;
  const scale = isA3 ? 2.0 : 2.5;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas غير مدعوم");

  const total = doc.pages.length;
  const pagesData = [];

  for (let i = 0; i < total; i++) {
    if (typeof onProgress === "function") {
      try { onProgress(i + 1, total); } catch (e) {}
    }
    const page = doc.pages[i];
    const portrait = page.portrait != null ? !!page.portrait : !!doc.portrait;
    const wPt = portrait ? shortSide : longSide;
    const hPt = portrait ? longSide : shortSide;

    renderPageToCanvas(canvas, ctx, page, wPt, hPt, scale);
    const jpeg = await canvasToJpegBytes(canvas, 0.92);
    pagesData.push({
      jpeg,
      wPt,
      hPt,
      pxW: canvas.width,
      pxH: canvas.height
    });
    await new Promise(r => setTimeout(r, 0));
  }

  canvas.width = 1;
  canvas.height = 1;

  return buildPdf(pagesData);
}

if (typeof window !== "undefined") {
  window.JadwaliPdfGen = { makePdf };
}
