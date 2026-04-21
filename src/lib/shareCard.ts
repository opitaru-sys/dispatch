import type { DispatchItem } from './locApi';

/** Wrap text to fit within maxWidth pixels. Returns array of lines. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatDate(dateStr: string): string {
  if (dateStr.length !== 8) return dateStr;
  const y = parseInt(dateStr.substring(0, 4));
  const m = parseInt(dateStr.substring(4, 6)) - 1;
  const d = parseInt(dateStr.substring(6, 8));
  return new Date(y, m, d).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
  });
}

/** Strip "(City, State.)" location suffix from a newspaper title. */
function cleanTitle(title: string): string {
  return title.replace(/\s*\([^)]+\)\s*$/, '').trim();
}

/** Load an image element, respecting CORS. Rejects after 8 s. */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => reject(new Error('timeout')), 8000);
    img.onload  = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('load failed')); };
    img.src = url;
  });
}

/** Draw an image cropped to fill a rect (CSS object-fit: cover). */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number, y: number, w: number, h: number,
) {
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const boxAspect = w / h;
  let sw: number, sh: number, sx: number, sy: number;
  if (imgAspect > boxAspect) {
    // image is wider — fit by height, crop sides
    sh = img.naturalHeight;
    sw = img.naturalHeight * boxAspect;
    sx = (img.naturalWidth - sw) / 2;
    sy = 0;
  } else {
    // image is taller — fit by width, crop bottom
    sw = img.naturalWidth;
    sh = img.naturalWidth / boxAspect;
    sx = 0;
    sy = 0; // crop from top so the masthead stays visible
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout A — split card with newspaper image on the right
// ─────────────────────────────────────────────────────────────────────────────

function drawSplitCard(
  ctx: CanvasRenderingContext2D,
  item: DispatchItem,
  newsImg: HTMLImageElement,
  W: number, H: number,
) {
  const SPLIT = Math.round(W * 0.44); // left dark panel ends here
  const PAD = 46;

  // ── Right panel — newspaper image ──────────────────────────────────────────
  ctx.save();
  ctx.beginPath();
  ctx.rect(SPLIT, 0, W - SPLIT, H);
  ctx.clip();

  // Draw image with slight sepia
  ctx.filter = 'sepia(0.25) contrast(1.05) brightness(0.92)';
  drawImageCover(ctx, newsImg, SPLIT, 0, W - SPLIT, H);
  ctx.filter = 'none';

  // Feather from left edge of image panel
  const feather = ctx.createLinearGradient(SPLIT, 0, SPLIT + 100, 0);
  feather.addColorStop(0, 'rgba(10,10,10,1)');
  feather.addColorStop(1, 'rgba(10,10,10,0)');
  ctx.fillStyle = feather;
  ctx.fillRect(SPLIT, 0, 100, H);

  // Light dark overlay so the image isn't too stark
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(SPLIT, 0, W - SPLIT, H);

  ctx.restore();

  // ── Left panel — dark background ───────────────────────────────────────────
  const bgGrad = ctx.createLinearGradient(0, 0, SPLIT, 0);
  bgGrad.addColorStop(0, '#0C0C0C');
  bgGrad.addColorStop(1, '#111111');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, SPLIT, H);

  // Thin burgundy divider line
  ctx.fillStyle = '#8B1A1A';
  ctx.fillRect(SPLIT - 2, 0, 2, H);

  // Outer border (left panel only)
  const inset = 18;
  ctx.strokeStyle = 'rgba(244,237,216,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(inset, inset, SPLIT - inset * 2 - 2, H - inset * 2);

  // ── DISPATCH masthead ───────────────────────────────────────────────────────
  ctx.textAlign = 'center';
  const centerX = SPLIT / 2;

  // Pick masthead font size that fits comfortably
  const mastheadMaxW = SPLIT - PAD * 2;
  let mastheadSize = 52;
  ctx.font = `900 ${mastheadSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText('DISPATCH').width > mastheadMaxW && mastheadSize > 28) {
    mastheadSize -= 2;
    ctx.font = `900 ${mastheadSize}px "Playfair Display", Georgia, serif`;
  }
  ctx.fillStyle = '#F4EDD8';
  ctx.fillText('DISPATCH', centerX, inset + 42);

  // Rule pair below masthead
  const ruleY = inset + 54;
  ctx.strokeStyle = 'rgba(244,237,216,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(inset + 8, ruleY); ctx.lineTo(SPLIT - inset - 10, ruleY); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(244,237,216,0.22)';
  ctx.beginPath(); ctx.moveTo(inset + 8, ruleY + 5); ctx.lineTo(SPLIT - inset - 10, ruleY + 5); ctx.stroke();

  // ── Newspaper title ─────────────────────────────────────────────────────────
  const cleanedTitle = cleanTitle(item.title);
  const titleMaxW = SPLIT - PAD * 2;
  let fontSize = 36;
  let titleLines: string[] = [];
  for (let size = fontSize; size >= 18; size -= 2) {
    ctx.font = `700 ${size}px "Playfair Display", Georgia, serif`;
    const candidate = wrapText(ctx, cleanedTitle.toUpperCase(), titleMaxW);
    if (candidate.length <= 4) { fontSize = size; titleLines = candidate; break; }
    titleLines = candidate;
  }
  if (titleLines.length > 4) {
    titleLines = titleLines.slice(0, 4);
    titleLines[3] = titleLines[3].replace(/\s+\S+$/, '\u2026');
  }

  // Vertically centre title block in the middle zone
  const dateStripH = 52;
  const titleZoneTop = ruleY + 18;
  const titleZoneBot = H - inset - dateStripH - 10;
  const lineH = fontSize * 1.35;
  const titleBlockH = titleLines.length * lineH;
  const titleStartY = titleZoneTop + (titleZoneBot - titleZoneTop - titleBlockH) / 2 + lineH * 0.85;

  ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, serif`;
  ctx.fillStyle = '#F4EDD8';
  titleLines.forEach((line, i) => {
    ctx.fillText(line, centerX, titleStartY + i * lineH);
  });

  // ── Date / city strip ───────────────────────────────────────────────────────
  const stripY = H - inset - dateStripH;

  ctx.strokeStyle = 'rgba(244,237,216,0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(inset + 8, stripY); ctx.lineTo(SPLIT - inset - 10, stripY); ctx.stroke();

  const city = (item.city[0] ?? '').toUpperCase();
  const dateStr = formatDate(item.date).toUpperCase();

  ctx.font = '600 12px "Playfair Display", Georgia, serif';
  ctx.fillStyle = 'rgba(244,237,216,0.48)';
  if (city) {
    ctx.fillText(city, centerX, stripY + 18);
    ctx.fillStyle = 'rgba(244,237,216,0.32)';
    ctx.font = '400 11px "Playfair Display", Georgia, serif';
    ctx.fillText(dateStr, centerX, stripY + 34);
  } else {
    ctx.fillText(dateStr, centerX, stripY + 26);
  }

  // Attribution
  ctx.font = '400 10px "Playfair Display", Georgia, serif';
  ctx.fillStyle = 'rgba(244,237,216,0.18)';
  ctx.fillText('dispatch.surge.sh', centerX, H - inset + 6);
}

// ─────────────────────────────────────────────────────────────────────────────
// Layout B — text-only fallback (dark, no image)
// ─────────────────────────────────────────────────────────────────────────────

function drawTextOnlyCard(
  ctx: CanvasRenderingContext2D,
  item: DispatchItem,
  W: number, H: number,
) {
  const PAD = 52;
  const innerL = PAD;
  const innerR = W - PAD;

  // Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#141414');
  bgGrad.addColorStop(1, '#0A0A0A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, W * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  const inset = 22;
  ctx.strokeStyle = 'rgba(244,237,216,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  ctx.strokeStyle = 'rgba(244,237,216,0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(inset + 6, inset + 6, W - (inset + 6) * 2, H - (inset + 6) * 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4EDD8';
  ctx.font = '900 76px "Playfair Display", Georgia, serif';
  ctx.fillText('DISPATCH', W / 2, 92);

  const accentY = 110;
  ctx.fillStyle = '#8B1A1A';
  ctx.fillRect(innerL, accentY, innerR - innerL, 3);
  ctx.fillStyle = 'rgba(139,26,26,0.32)';
  ctx.fillRect(innerL, accentY + 7, innerR - innerL, 1);

  ctx.font = 'italic 400 17px "Playfair Display", Georgia, serif';
  ctx.fillStyle = 'rgba(244,237,216,0.35)';
  ctx.fillText('Every front page. Every day. Since 1770.', W / 2, accentY + 24);

  const cleanedTitle = cleanTitle(item.title);
  const titleMaxW = W - PAD * 2.6;
  let fontSize = 62;
  let titleLines: string[] = [];
  for (let size = fontSize; size >= 28; size -= 4) {
    ctx.font = `700 ${size}px "Playfair Display", Georgia, serif`;
    const candidate = wrapText(ctx, cleanedTitle.toUpperCase(), titleMaxW);
    if (candidate.length <= 3) { fontSize = size; titleLines = candidate; break; }
    titleLines = candidate;
  }
  if (titleLines.length > 3) {
    titleLines = titleLines.slice(0, 3);
    titleLines[2] = titleLines[2].replace(/\s+\S+$/, '\u2026');
  }

  const datePanelH = 68;
  const titleZoneTop = accentY + 42;
  const titleZoneBot = H - inset - datePanelH - 12;
  const lineH = fontSize * 1.3;
  const titleBlockH = titleLines.length * lineH;
  const titleStartY = titleZoneTop + (titleZoneBot - titleZoneTop - titleBlockH) / 2 + lineH * 0.82;

  ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, serif`;
  ctx.fillStyle = '#F4EDD8';
  titleLines.forEach((line, i) => ctx.fillText(line, W / 2, titleStartY + i * lineH));

  const panelY = H - inset - datePanelH;
  ctx.fillStyle = '#8B1A1A';
  ctx.fillRect(innerL, panelY - 4, innerR - innerL, 2);

  const city = (item.city[0] ?? '').toUpperCase();
  const meta = city ? `${city}  \u00B7  ${formatDate(item.date).toUpperCase()}` : formatDate(item.date).toUpperCase();
  ctx.font = '600 17px "Playfair Display", Georgia, serif';
  ctx.fillStyle = 'rgba(244,237,216,0.52)';
  ctx.fillText(meta, W / 2, panelY + 26);

  ctx.font = '400 13px "Playfair Display", Georgia, serif';
  ctx.fillStyle = 'rgba(244,237,216,0.2)';
  ctx.fillText('dispatch.surge.sh  \u00B7  Powered by the Library of Congress', W / 2, panelY + 50);
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a 1200×630 share card.
 * If the newspaper image loads successfully (CORS), draws a split layout
 * with the image on the right. Falls back to a text-only dark card.
 */
export async function generateShareCard(item: DispatchItem): Promise<Blob> {
  await document.fonts.ready;

  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Try to load the newspaper image
  let newsImg: HTMLImageElement | null = null;
  const imgUrl = item.imageUrls?.[0] ?? item.imageUrl;
  if (imgUrl) {
    try {
      newsImg = await loadImage(imgUrl);
    } catch {
      // Image unavailable or CORS-blocked — fall back to text card
    }
  }

  if (newsImg) {
    drawSplitCard(ctx, item, newsImg, W, H);
  } else {
    drawTextOnlyCard(ctx, item, W, H);
  }

  // toBlob can throw if the canvas was tainted (CORS); handle gracefully
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png');
    } catch {
      // Canvas tainted — redraw as text-only and retry
      ctx.clearRect(0, 0, W, H);
      drawTextOnlyCard(ctx, item, W, H);
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png');
    }
  });
}

/** Trigger a browser download of a Blob as a named PNG file. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
