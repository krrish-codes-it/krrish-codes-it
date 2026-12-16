import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const FONT_REGULAR_PATH = path.join(__dirname, 'fonts', 'JetBrainsMono-Regular.ttf');
const FONT_BOLD_PATH = path.join(__dirname, 'fonts', 'JetBrainsMono-Bold.ttf');

function buildSampleData(username) {
  const today = new Date('2026-12-16T00:00:00Z');
  const weeks = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const offsetDays = (52 - w) * 7 + (6 - d);
      const dt = new Date(today.getTime() - offsetDays * 86400000);
      const dateStr = dt.toISOString().slice(0, 10);
      const r = rand();
      const level = w > 42 && r > 0.5 ? 1 + Math.floor(r * 3) : 0;
      const count = level * 2;
      total += count;
      week.push({ date: dateStr, contributionCount: count, level });
    }
    weeks.push(week);
  }
  return {
    isSample: true,
    username,
    followers: 1,
    stats: { commits: 47, prs: 7, issues: 0, stars: 0, repos: 11 },
    calendar: {
      totalContributions: total,
      weeks,
      streaks: {
        current: { length: 0, start: null, end: null },
        longest: { length: 3, start: '2026-11-28', end: '2026-11-30' },
      },
    },
    languages: [
      { name: 'TypeScript', color: '#3178C6', percent: 44.6 },
      { name: 'JavaScript', color: '#F1E05A', percent: 23.1 },
      { name: 'HTML', color: '#E34C26', percent: 15.0 },
      { name: 'Python', color: '#3572A5', percent: 14.7 },
      { name: 'CSS', color: '#663399', percent: 2.6 },
    ],
  };
}

// 5x7 uppercase pixel font for KRRISH in the contribution-square grid
const PIXEL_FONT_5X7 = {
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

const CUSTOM_ICONS = {
  vscode: {
    path: 'M17.5 2.5L9.2 10.2 4.6 6.7 2.5 7.8v8.4l2.1 1.1 4.6-3.5 8.3 7.7 4-1.9V4.4l-4-1.9zm0 4.3v10.4L11.7 12l5.8-5.2z',
  },
};

const iconLookup = new Map();
for (const key of Object.keys(simpleIcons)) {
  const item = simpleIcons[key];
  if (item && typeof item === 'object' && item.slug && item.path) {
    iconLookup.set(item.slug, item.path);
  }
}

function getIconSvg(slug, color, size = 28) {
  const p = CUSTOM_ICONS[slug]?.path || iconLookup.get(slug);
  if (p) {
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${p}" fill="${color}"/></svg>`;
  }
  return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= maxChars) line += ' ' + w;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

function formatDateRange(start, end) {
  if (!start || !end) return '—';
  const fmt = (s) => {
    const dt = new Date(`${s}T00:00:00Z`);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

// 40x40 portrait grid in 7 purple shades with border-connected wall segmentation
async function samplePortraitGrid(avatarPath) {
  const size = 40;
  const { data } = await sharp(avatarPath)
    .resize(size, size, { fit: 'cover', position: 'center' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgb = (x, y) => {
    const idx = (y * size + x) * 3;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };
  const lumAt = (x, y) => {
    const [r, g, b] = rgb(x, y);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };

  const isBg = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [];
  const isWallCandidate = (x, y) => {
    const [r, g, b] = rgb(x, y);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const isWall = lum >= 112 && (r - b) <= 46 && (r - g) <= 24;
    const isTopFrame = y <= 3 && x >= 11 && x <= 22 && lum < 95;
    return isWall || isTopFrame;
  };

  for (let x = 0; x < size; x++) {
    if (isWallCandidate(x, 0)) { isBg[0][x] = true; queue.push([x, 0]); }
  }
  for (let y = 0; y < 34; y++) {
    if (!isBg[y][0] && isWallCandidate(0, y)) { isBg[y][0] = true; queue.push([0, y]); }
    if (!isBg[y][size - 1] && isWallCandidate(size - 1, y)) { isBg[y][size - 1] = true; queue.push([size - 1, y]); }
  }

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size || isBg[ny][nx]) continue;
      if (ny >= 34 && lumAt(nx, ny) < 120) continue;
      if (isWallCandidate(nx, ny)) {
        isBg[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }

  const levels = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      if (isBg[y][x]) { row.push(0); continue; }
      const lum = lumAt(x, y);
      if (lum >= 205) row.push(1);
      else if (lum >= 165) row.push(2);
      else if (lum >= 132) row.push(3);
      else if (lum >= 95) row.push(4);
      else if (lum >= 55) row.push(5);
      else row.push(6);
    }
    levels.push(row);
  }
  return levels;
}

async function buildFontCss(fontRegularBuf, fontBoldBuf, textSample) {
  const uniqueChars = [...new Set(`${textSample} 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-_()[]{}/+->•·@₹–—◈`)].join('');
  const [regWoff2, boldWoff2] = await Promise.all([
    subsetFont(fontRegularBuf, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(fontBoldBuf, uniqueChars, { targetFormat: 'woff2' }),
  ]);
  return `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${regWoff2.toString('base64')}') format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${boldWoff2.toString('base64')}') format('woff2');
}`;
}

function wrapSvg({ width, height, palette, mode, fontCss, extraCss, body, title }) {
  const dotCol = mode === 'dark' ? '#A855F7' : '#7C3AED';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    ${fontCss}
    svg { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    .sq { transform-box: fill-box; transform-origin: center; }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        stroke-dashoffset: 0 !important;
      }
      .sq, .tile, .commit-row, .fade-in, .leg-row, .stat-box, .pr-body, .lk-wrap, .ft-done {
        transform: none !important;
      }
    }
  </style>
  <defs>
    <pattern id="cardDots" width="18" height="18" patternUnits="userSpaceOnUse">
      <circle cx="9" cy="9" r="0.9" fill="${dotCol}" opacity="${mode === 'dark' ? '0.11' : '0.07'}"/>
    </pattern>
  </defs>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="14" fill="url(#cardDots)"/>
  ${body}
</svg>
`;
}

// 1. HEADER CARD (1280 x 420) — 40x40 purple square portrait + KRRISH in ALL CAPS on square grid
async function renderHeader(config, palette, mode, portraitGrid, fontReg, fontBold) {
  const width = 1280;
  const height = 420;
  const parts = [];

  // Left: 40x40 portrait grid in 7 purple shades
  const cellPitch = 8.5;
  const cellSize = 7;
  const pStartX = 44;
  const pStartY = 40;
  const portraitColors = palette.portrait;

  const mapPortraitColor = (lvl) => {
    if (lvl === 0) return portraitColors[0];
    if (mode === 'light') return portraitColors[lvl];
    return portraitColors[7 - lvl];
  };

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const lvl = portraitGrid[y][x];
      const fill = mapPortraitColor(lvl);
      const px = (pStartX + x * cellPitch).toFixed(1);
      const py = (pStartY + y * cellPitch).toFixed(1);
      const delay = (((x + y) / 78) * 2.0).toFixed(2);
      const cls = lvl === 0 ? 'sq bg-sq' : 'sq pop-sq';
      parts.push(`<rect class="${cls}" x="${px}" y="${py}" width="${cellSize}" height="${cellSize}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`);
    }
  }

  // Right: 5x7 Pixel Name Grid — "KRRISH" in ALL CAPITALS
  const nameText = (config.headerName || 'KRRISH').toUpperCase();
  const glyphs = [...nameText].map((ch) => PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[' ']);
  const textCols = glyphs.reduce((acc, g, idx) => acc + g[0].length + (idx > 0 ? 1 : 0), 0);
  const gridCols = Math.max(41, textCols + 6);
  const gridRows = 11;
  const offsetCol = Math.floor((gridCols - textCols) / 2);
  const offsetRow = 2;

  const isNameSquare = Array.from({ length: gridRows }, () => Array(gridCols).fill(false));
  let curCol = offsetCol;
  for (const glyph of glyphs) {
    const gw = glyph[0].length;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < gw; c++) {
        if (glyph[r][c] === '1') isNameSquare[offsetRow + r][curCol + c] = true;
      }
    }
    curCol += gw + 1;
  }

  const gPitch = 19.6;
  const gSize = 15.2;
  const gStartX = 432;
  const gStartY = 46;
  const nameHighlight = mode === 'dark' ? '#C084FC' : '#7C3AED';
  const nameSweep = mode === 'dark' ? '#F3E8FF' : '#4C1D95';

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const px = (gStartX + c * gPitch).toFixed(1);
      const py = (gStartY + r * gPitch).toFixed(1);
      const randLvl = 1 + Math.floor(nextRand() * 3);
      const randColor = palette.levels[randLvl];
      const emptyColor = palette.levels[0];

      if (isNameSquare[r][c]) {
        const delay = ((c / gridCols) * 1.9 + r * 0.03).toFixed(2);
        parts.push(
          `<rect class="sq name-sq" x="${px}" y="${py}" width="${gSize}" height="${gSize}" rx="3" fill="${nameHighlight}" style="animation-delay:${delay}s;--start-c:${randColor};--end-c:${nameHighlight};--sweep-c:${nameSweep}"/>`
        );
      } else {
        const delay = (((c + r) / (gridCols + gridRows)) * 1.5).toFixed(2);
        parts.push(
          `<rect class="sq graph-bg" x="${px}" y="${py}" width="${gSize}" height="${gSize}" rx="3" fill="${emptyColor}" style="animation-delay:${delay}s;--start-c:${randColor};--end-c:${emptyColor}"/>`
        );
      }
    }
  }

  const infoX = 434;
  parts.push(`<text class="fade-in" x="${infoX}" y="296" font-size="22" font-weight="700" fill="${palette.text}" style="animation-delay:1.4s">${escapeXml(config.fullName)} <tspan font-size="14" font-weight="400" fill="${palette.secondary}">(@${escapeXml(config.username)})</tspan></text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="330" font-size="15.5" font-weight="400" fill="${palette.text}" style="animation-delay:1.6s">${escapeXml(config.role)}</text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="358" font-size="14" font-weight="400" fill="${palette.secondary}" style="animation-delay:1.75s">${escapeXml(config.tagline)}</text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="386" font-size="14" font-weight="700" fill="${palette.levels[3]}" style="animation-delay:1.9s">◈ ${escapeXml(config.location)}</text>`);

  const extraCss = `
    .pop-sq { animation: popSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .bg-sq { animation: fadeBg 12s ease infinite both; }
    .graph-bg { animation: graphToDim 12s ease-in-out infinite both; }
    .name-sq { animation: graphToName 12s ease-in-out infinite both; }
    .fade-in { animation: textPop 12s ease infinite both; }
    @keyframes popSq { 0% { opacity: 0; transform: scale(0.25); } 7% { opacity: 1; transform: scale(1); } 82% { opacity: 1; transform: scale(1); } 90% { opacity: 0; transform: scale(0.35); } 100% { opacity: 0; transform: scale(0.25); } }
    @keyframes fadeBg { 0% { opacity: 0.25; } 7% { opacity: 1; } 82% { opacity: 1; } 90% { opacity: 0.25; } 100% { opacity: 0.25; } }
    @keyframes graphToDim { 0% { fill: var(--start-c); opacity: 0.9; transform: scale(0.85); } 8% { fill: var(--start-c); opacity: 0.95; transform: scale(1); } 20% { fill: var(--end-c); opacity: 0.65; transform: scale(1); } 82% { fill: var(--end-c); opacity: 0.65; transform: scale(1); } 92% { fill: var(--start-c); opacity: 0.35; transform: scale(0.85); } 100% { fill: var(--start-c); opacity: 0.9; transform: scale(0.85); } }
    @keyframes graphToName { 0% { fill: var(--start-c); opacity: 0.85; transform: scale(0.8); } 10% { fill: var(--end-c); opacity: 1; transform: scale(1.06); } 16% { fill: var(--end-c); opacity: 1; transform: scale(1); } 38% { fill: var(--end-c); opacity: 1; transform: scale(1); } 44% { fill: var(--sweep-c); opacity: 1; transform: scale(1.08); } 50% { fill: var(--end-c); opacity: 1; transform: scale(1); } 82% { fill: var(--end-c); opacity: 1; transform: scale(1); } 92% { fill: var(--start-c); opacity: 0.2; transform: scale(0.8); } 100% { fill: var(--start-c); opacity: 0.85; transform: scale(0.8); } }
    @keyframes textPop { 0% { opacity: 0; transform: translateY(6px); } 8% { opacity: 1; transform: translateY(0); } 82% { opacity: 1; transform: translateY(0); } 90% { opacity: 0; transform: translateY(4px); } 100% { opacity: 0; transform: translateY(6px); } }
  `;

  const allText = `${config.fullName} @${config.username} ${config.role} ${config.tagline} ◈ ${config.location}`;
  const fontCss = await buildFontCss(fontReg, fontBold, allText);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `KRRISH (${config.username}) Header Card` });
}

// 2. ABOUT CARD (1280 x 312) — git log --graph
async function renderAbout(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 312;
  const commits = config.about;
  const parts = [];

  parts.push(`<text x="36" y="42" font-size="14" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline --decorate main</text>`);
  parts.push(`<rect x="1156" y="24" width="88" height="26" rx="6" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
  parts.push(`<text x="1200" y="41" text-anchor="middle" font-size="12" font-weight="700" fill="${palette.levels[3]}">main</text>`);

  const lineX = 48;
  const startY = 84;
  const rowGap = 46;
  const endY = startY + (commits.length - 1) * rowGap;
  parts.push(`<line class="branch-line" x1="${lineX}" y1="${startY}" x2="${lineX}" y2="${endY}" stroke="${palette.levels[3]}" stroke-width="2.5" stroke-linecap="round" pathLength="1"/>`);

  let textPool = '$ git log --graph --oneline --decorate main ';
  commits.forEach((c, idx) => {
    const y = startY + idx * rowGap;
    const hash = shortHash(c.message);
    const delay = (0.25 + idx * 0.42).toFixed(2);
    const isHead = idx === 0 && c.ref;

    parts.push(`<rect class="sq commit-node" x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${isHead ? palette.levels[3] : palette.levels[2]}" stroke="${palette.card}" stroke-width="2" style="animation-delay:${delay}s"/>`);
    const refPart = isHead ? `(${c.ref}) ` : '';
    const msgDisplay = c.message.length > 94 ? `${c.message.slice(0, 93)}…` : c.message;
    parts.push(`<g class="commit-row" style="animation-delay:${(Number(delay) + 0.08).toFixed(2)}s">`);
    parts.push(`  <text x="76" y="${y + 5}" font-size="14" font-weight="700" fill="${palette.levels[3]}">${hash}</text>`);
    let msgX = 152;
    if (isHead) {
      parts.push(`  <rect x="148" y="${y - 13}" width="124" height="24" rx="5" fill="${palette.levels[0]}" stroke="${palette.levels[2]}"/>`);
      parts.push(`  <text x="210" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${palette.levels[3]}">${escapeXml(c.ref)}</text>`);
      msgX = 284;
    }
    parts.push(`  <text x="${msgX}" y="${y + 5}" font-size="14" fill="${palette.text}">${escapeXml(msgDisplay)}</text>`);
    parts.push(`  <text x="1244" y="${y + 5}" text-anchor="end" font-size="12.5" fill="${palette.secondary}">${escapeXml(c.date)}</text>`);
    parts.push(`</g>`);
    textPool += `${hash} ${refPart}${msgDisplay} ${c.date} `;
  });

  const extraCss = `
    .branch-line { stroke-dasharray: 1; stroke-dashoffset: 1; animation: drawBranch 12s ease-in-out infinite both; }
    .commit-node { animation: popNode 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .commit-row { animation: slideRow 12s ease infinite both; }
    @keyframes drawBranch { 0% { stroke-dashoffset: 1; opacity: 0.2; } 22% { stroke-dashoffset: 0; opacity: 1; } 84% { stroke-dashoffset: 0; opacity: 1; } 92% { stroke-dashoffset: 1; opacity: 0.2; } 100% { stroke-dashoffset: 1; opacity: 0.2; } }
    @keyframes popNode { 0% { opacity: 0; transform: scale(0.2); } 6% { opacity: 1; transform: scale(1.15); } 10% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.2); } 100% { opacity: 0; transform: scale(0.2); } }
    @keyframes slideRow { 0% { opacity: 0; transform: translateX(-8px); } 7% { opacity: 1; transform: translateX(0); } 84% { opacity: 1; transform: translateX(0); } 92% { opacity: 0; transform: translateX(6px); } 100% { opacity: 0; transform: translateX(-8px); } }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} About — Git Log` });
}

// 3. EDUCATION & HACKATHONS CARD (1280 x 348) — large, crisp, spacious typography
async function renderMilestones(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 348;
  const parts = [];
  const edu = config.education;
  const interests = config.interests || [];
  const achievements = config.achievements || [];

  parts.push(`<text x="36" y="42" font-size="14" font-weight="700" fill="${palette.secondary}">EDUCATION &amp; HACKATHONS</text>`);
  parts.push(`<text x="1244" y="42" text-anchor="end" font-size="13.5" font-weight="700" fill="${palette.levels[3]}">${escapeXml(edu.philosophy)}</text>`);

  // Left panel: Education + 6 Focus chips
  parts.push(`<g class="ms-left">`);
  parts.push(`  <rect x="36" y="62" width="548" height="258" rx="12" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
  parts.push(`  <rect x="56" y="84" width="12" height="12" rx="3" fill="${palette.levels[3]}"/>`);
  parts.push(`  <text x="78" y="95" font-size="16" font-weight="700" fill="${palette.text}">${escapeXml(edu.institute)}</text>`);
  parts.push(`  <text x="78" y="120" font-size="13.5" fill="${palette.secondary}">${escapeXml(edu.university)} · ${escapeXml(edu.degree)}</text>`);
  parts.push(`  <line x1="56" y1="140" x2="564" y2="140" stroke="${palette.border}"/>`);
  parts.push(`  <text x="56" y="164" font-size="12.5" font-weight="700" fill="${palette.secondary}">CORE FOCUS</text>`);

  interests.slice(0, 6).forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = 56 + col * 256;
    const cy = 180 + row * 42;
    parts.push(`  <rect class="sq ms-sq" x="${cx}" y="${cy}" width="244" height="32" rx="6" fill="${palette.card}" stroke="${palette.border}" style="animation-delay:${(0.2 + idx * 0.12).toFixed(2)}s"/>`);
    parts.push(`  <rect class="sq ms-sq" x="${cx + 10}" y="${cy + 11}" width="10" height="10" rx="2.5" fill="${palette.levels[1 + (idx % 3)]}" style="animation-delay:${(0.2 + idx * 0.12).toFixed(2)}s"/>`);
    parts.push(`  <text x="${cx + 28}" y="${cy + 21}" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(item)}</text>`);
  });
  parts.push(`</g>`);

  // Right panel: 3 roomy achievement cards
  let textPool = `EDUCATION & HACKATHONS ${edu.philosophy} ${edu.institute} ${edu.university} ${edu.degree} CORE FOCUS ${interests.join(' ')} `;
  achievements.slice(0, 3).forEach((ach, idx) => {
    const ay = 62 + idx * 90;
    const delay = (0.3 + idx * 0.2).toFixed(2);
    parts.push(`<g class="ms-row" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="602" y="${ay}" width="642" height="78" rx="10" fill="${palette.levels[0]}" stroke="${idx === 0 ? palette.levels[3] : palette.border}" stroke-width="${idx === 0 ? 1.5 : 1}"/>`);
    for (let s = 0; s < 3; s++) {
      parts.push(`  <rect class="sq ms-sq" x="${620 + s * 12}" y="${ay + 22}" width="9" height="9" rx="2.2" fill="${palette.levels[idx === 0 ? 3 : 1 + s]}" style="animation-delay:${(0.35 + idx * 0.2 + s * 0.06).toFixed(2)}s"/>`);
    }
    parts.push(`  <text x="666" y="${ay + 31}" font-size="15" font-weight="700" fill="${palette.text}">${escapeXml(ach.title)}</text>`);
    parts.push(`  <text x="666" y="${ay + 55}" font-size="13" fill="${palette.secondary}">${escapeXml(ach.detail)}</text>`);
    parts.push(`  <rect x="1148" y="${ay + 23}" width="78" height="30" rx="6" fill="${palette.card}" stroke="${palette.border}"/>`);
    parts.push(`  <text x="1187" y="${ay + 43}" text-anchor="middle" font-size="13" font-weight="700" fill="${palette.levels[3]}">${escapeXml(ach.badge)}</text>`);
    parts.push(`</g>`);
    textPool += `${ach.title} ${ach.detail} ${ach.badge} `;
  });

  const extraCss = `
    .ms-left { animation: msFade 12s ease infinite both; }
    .ms-row { animation: msSlide 12s ease infinite both; }
    .ms-sq { animation: msPop 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes msFade { 0% { opacity: 0; transform: translateY(6px); } 8% { opacity: 1; transform: translateY(0); } 84% { opacity: 1; transform: translateY(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes msSlide { 0% { opacity: 0; transform: translateX(10px); } 8% { opacity: 1; transform: translateX(0); } 84% { opacity: 1; transform: translateX(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes msPop { 0% { opacity: 0; transform: scale(0.3); } 8% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.3); } 100% { opacity: 0; transform: scale(0.3); } }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Education & Hackathons` });
}

// 4. STACK / ARSENAL CARD (1280 x 332) — 8 large animated square tiles per row
async function renderStack(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 332;
  const tools = config.stack.slice(0, 16);
  const parts = [];

  parts.push(`<text x="36" y="42" font-size="14" font-weight="700" fill="${palette.secondary}">TECH ARSENAL &amp; STACK</text>`);
  parts.push(`<text x="1244" y="42" text-anchor="end" font-size="13" fill="${palette.secondary}">${tools.length} tools · 8 per row</text>`);

  const cols = 8;
  const tileW = 136;
  const tileH = 112;
  const gapX = 16;
  const gapY = 18;
  const startX = 40;
  const startY = 64;
  const iconColor = mode === 'dark' ? '#C084FC' : '#7C3AED';

  let textPool = 'TECH ARSENAL & STACK tools · 8 per row ';
  tools.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileW + gapX);
    const y = startY + r * (tileH + gapY);
    const delay = (idx * 0.14).toFixed(2);
    const iconSvg = getIconSvg(tool.slug, iconColor, 34);
    textPool += `${tool.name} `;

    parts.push(`<g class="sq tile" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="11" fill="${palette.levels[0]}" stroke="${palette.border}" stroke-width="1"/>`);
    parts.push(`  <rect x="${x + 10}" y="${y + 10}" width="8" height="8" rx="2" fill="${palette.levels[2]}"/>`);
    parts.push(`  <g transform="translate(${x + tileW / 2 - 17}, ${y + 24})">${iconSvg}</g>`);
    parts.push(`  <text x="${x + tileW / 2}" y="${y + 90}" text-anchor="middle" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(tool.name)}</text>`);
    parts.push(`</g>`);
  });

  const extraCss = `
    .tile { animation: flipTile 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes flipTile {
      0% { opacity: 0; transform: scaleX(0.05) scaleY(0.9); }
      7% { opacity: 1; transform: scaleX(1) scaleY(1); }
      83% { opacity: 1; transform: scaleX(1) scaleY(1); }
      91% { opacity: 0; transform: scaleX(0.05) scaleY(0.9); }
      100% { opacity: 0; transform: scaleX(0.05) scaleY(0.9); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Tech Arsenal` });
}

// 5. STATS CARD (630 x 360) — public contributions only
async function renderStats(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const parts = [
    `<text x="32" y="42" font-size="14" font-weight="700" fill="${palette.secondary}">PUBLIC GITHUB STATS</text>`,
    data.isSample
      ? `<text x="598" y="42" text-anchor="end" font-size="12" fill="${palette.secondary}">Sample data</text>`
      : `<text x="598" y="42" text-anchor="end" font-size="13" fill="${palette.secondary}">@${escapeXml(config.username)}</text>`,
  ];

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxBlocks = 10;
  const baseY = 276;
  const blockW = 66;
  const blockH = 14;
  const blockGap = 4;
  const colStep = 108;
  const startX = 64;

  let textPool = 'PUBLIC GITHUB STATS Sample data Commits PRs Issues Stars Repos Followers Public repos only ';
  metrics.forEach((m, cIdx) => {
    const cx = startX + cIdx * colStep;
    const val = Math.max(0, Number(m.value) || 0);
    const blocks = val === 0 ? 1 : Math.min(maxBlocks, Math.max(2, Math.round(Math.log10(val + 1) * 4.2)));
    const topY = baseY - blocks * (blockH + blockGap);

    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = val === 0 ? 0 : Math.min(4, 1 + Math.floor((b / Math.max(1, blocks - 1)) * 3.5));
      const fill = palette.levels[shadeIdx];
      const delay = (cIdx * 0.22 + b * 0.08).toFixed(2);
      parts.push(`<rect class="sq drop-blk" x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`);
    }

    const numDelay = (cIdx * 0.22 + blocks * 0.08 + 0.1).toFixed(2);
    parts.push(`<text class="num-pop" x="${cx + blockW / 2}" y="${topY - 8}" text-anchor="middle" font-size="17" font-weight="700" fill="${palette.text}" style="animation-delay:${numDelay}s">${val}</text>`);
    parts.push(`<text x="${cx + blockW / 2}" y="${baseY + 24}" text-anchor="middle" font-size="13" fill="${palette.secondary}">${m.label}</text>`);
    textPool += `${val} ${m.label} `;
  });

  parts.push(`<line x1="32" y1="316" x2="598" y2="316" stroke="${palette.border}" stroke-width="1"/>`);
  parts.push(`<text x="32" y="340" font-size="13" fill="${palette.secondary}">Public repos only · Followers: <tspan font-weight="700" fill="${palette.text}">${data.followers}</tspan></text>`);
  textPool += `${data.followers} @${config.username}`;

  const extraCss = `
    .drop-blk { animation: dropBlk 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .num-pop { animation: numPop 12s ease infinite both; }
    @keyframes dropBlk { 0% { opacity: 0; transform: translateY(-28px) scale(0.85); } 7% { opacity: 1; transform: translateY(0) scale(1); } 83% { opacity: 1; transform: translateY(0) scale(1); } 91% { opacity: 0; transform: translateY(10px) scale(0.85); } 100% { opacity: 0; transform: translateY(-28px) scale(0.85); } }
    @keyframes numPop { 0% { opacity: 0; transform: translateY(-6px); } 8% { opacity: 1; transform: translateY(0); } 83% { opacity: 1; transform: translateY(0); } 91% { opacity: 0; } 100% { opacity: 0; } }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Public GitHub Stats` });
}

// 6. LANGUAGES CARD (630 x 360) — public repositories only
async function renderLanguages(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const parts = [
    `<text x="32" y="42" font-size="14" font-weight="700" fill="${palette.secondary}">PUBLIC LANGUAGES (100 SQUARES)</text>`,
  ];
  if (data.isSample) parts.push(`<text x="598" y="42" text-anchor="end" font-size="12" fill="${palette.secondary}">Sample data</text>`);

  const rawLangs = (data.languages || []).filter((l) => l.percent > 0);
  const top = rawLangs.slice(0, 5);
  if (rawLangs.length > 5) {
    const restPct = rawLangs.slice(5).reduce((s, l) => s + l.percent, 0);
    if (restPct > 0.2) top.push({ name: 'Other', color: palette.secondary, percent: restPct });
  }
  const totalPct = top.reduce((s, l) => s + l.percent, 0) || 1;
  const exact = top.map((l) => ({ ...l, exactSq: (l.percent / totalPct) * 100 }));
  const floored = exact.map((l) => Math.floor(l.exactSq));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const order = exact.map((l, idx) => ({ idx, rem: l.exactSq - floored[idx] })).sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remainder; i++) floored[order[i % order.length].idx] += 1;

  const langShades = mode === 'dark'
    ? ['#D8B4FE', '#A855F7', '#7C3AED', '#4C1D95', '#8B7BA8', '#B2A3CE']
    : ['#4C1D95', '#7C3AED', '#A855F7', '#C084FC', '#6B5B8A', '#9D8CB8'];

  const cellPalette = [];
  top.forEach((l, idx) => {
    const fill = langShades[idx % langShades.length];
    for (let k = 0; k < floored[idx]; k++) cellPalette.push(fill);
  });
  while (cellPalette.length < 100) cellPalette.push(palette.levels[0]);

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const delay = (i * 0.022).toFixed(2);
    parts.push(`<rect class="sq lang-sq" x="${36 + c * 25}" y="${66 + r * 25}" width="20" height="20" rx="4" fill="${cellPalette[i]}" style="animation-delay:${delay}s"/>`);
  }

  let textPool = 'PUBLIC LANGUAGES (100 SQUARES) Sample data 1 square = 1% of public repo code ';
  top.forEach((l, idx) => {
    const y = 82 + idx * 42;
    const fill = langShades[idx % langShades.length];
    const pctStr = `${l.percent.toFixed(1)}%`;
    const delay = (0.25 + idx * 0.18).toFixed(2);
    parts.push(`<g class="leg-row" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="324" y="${y - 13}" width="16" height="16" rx="4" fill="${fill}"/>`);
    parts.push(`  <text x="350" y="${y}" font-size="15" font-weight="700" fill="${palette.text}">${escapeXml(l.name)}</text>`);
    parts.push(`  <text x="596" y="${y}" text-anchor="end" font-size="14" fill="${palette.secondary}">${pctStr}</text>`);
    parts.push(`</g>`);
    textPool += `${l.name} ${pctStr} `;
  });

  parts.push(`<text x="324" y="330" font-size="12.5" fill="${palette.secondary}">1 square = 1% of public repo code</text>`);

  const extraCss = `
    .lang-sq { animation: popLang 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .leg-row { animation: fadeLeg 12s ease infinite both; }
    @keyframes popLang { 0% { opacity: 0; transform: scale(0.2); } 6% { opacity: 1; transform: scale(1.06); } 10% { opacity: 1; transform: scale(1); } 83% { opacity: 1; transform: scale(1); } 91% { opacity: 0; transform: scale(0.2); } 100% { opacity: 0; transform: scale(0.2); } }
    @keyframes fadeLeg { 0% { opacity: 0; transform: translateX(8px); } 8% { opacity: 1; transform: translateX(0); } 83% { opacity: 1; transform: translateX(0); } 91% { opacity: 0; } 100% { opacity: 0; } }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Public Languages` });
}

// 7. STREAK CARD (1280 x 268)
async function renderStreak(config, data, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 268;
  const parts = [`<text x="36" y="40" font-size="14" font-weight="700" fill="${palette.secondary}">CONTRIBUTION STREAK · YEAR IN SQUARES</text>`];
  if (data.isSample) parts.push(`<text x="1244" y="40" text-anchor="end" font-size="12" fill="${palette.secondary}">Sample data</text>`);

  const cal = data.calendar;
  const longest = cal.streaks.longest;
  const current = cal.streaks.current;
  const weeks = cal.weeks.slice(-53);
  const streakBright = mode === 'dark' ? '#D8B4FE' : '#7C3AED';
  const streakGlow = mode === 'dark' ? '#F5F3FF' : '#4C1D95';

  const streakDates = [];
  for (const w of weeks) {
    for (const d of w) {
      if (longest.start && longest.end && d.date >= longest.start && d.date <= longest.end && d.contributionCount > 0) streakDates.push(d.date);
    }
  }
  const streakIdxMap = new Map(streakDates.map((dt, i) => [dt, i]));

  weeks.forEach((w, wIdx) => {
    w.forEach((d, dIdx) => {
      const x = (36 + wIdx * 15.6).toFixed(1);
      const y = (66 + dIdx * 15.6).toFixed(1);
      const fill = palette.levels[d.level ?? 0];
      const sIdx = streakIdxMap.get(d.date);
      if (sIdx !== undefined) {
        const delay = (1.1 + (sIdx / Math.max(1, streakDates.length)) * 1.4).toFixed(2);
        parts.push(`<rect class="sq streak-sq" x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${streakBright}" style="animation-delay:${delay}s;--base-c:${fill};--hi-c:${streakGlow}"/>`);
      } else {
        const delay = ((wIdx / weeks.length) * 1.0).toFixed(2);
        parts.push(`<rect class="sq yr-sq" x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`);
      }
    });
  });

  parts.push(`<text x="36" y="206" font-size="12" fill="${palette.secondary}">Less</text>`);
  palette.levels.forEach((col, i) => parts.push(`<rect x="${76 + i * 16}" y="195" width="12" height="12" rx="2.5" fill="${col}"/>`));
  parts.push(`<text x="164" y="206" font-size="12" fill="${palette.secondary}">More · Longest streak lights up day by day</text>`);

  const panelX = 892;
  const boxes = [
    { label: 'Public Contributions', val: `${cal.totalContributions}`, sub: 'Past 12 months', accent: false },
    { label: 'Current Streak', val: `${current.length} days`, sub: formatDateRange(current.start, current.end), accent: false },
    { label: 'Longest Streak', val: `${longest.length} days`, sub: formatDateRange(longest.start, longest.end), accent: true },
  ];

  let textPool = 'CONTRIBUTION STREAK · YEAR IN SQUARES Sample data Less More · Longest streak lights up day by day ';
  boxes.forEach((b, i) => {
    const by = 56 + i * 64;
    const delay = (0.4 + i * 0.25).toFixed(2);
    parts.push(`<g class="stat-box" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${panelX}" y="${by}" width="352" height="54" rx="8" fill="${palette.levels[0]}" stroke="${b.accent ? palette.levels[3] : palette.border}" stroke-width="${b.accent ? 1.5 : 1}"/>`);
    parts.push(`  <text x="${panelX + 16}" y="${by + 23}" font-size="13" fill="${palette.secondary}">${b.label}</text>`);
    parts.push(`  <text x="${panelX + 16}" y="${by + 42}" font-size="11.5" fill="${palette.secondary}">${escapeXml(b.sub)}</text>`);
    parts.push(`  <text x="${panelX + 336}" y="${by + 34}" text-anchor="end" font-size="18" font-weight="700" fill="${b.accent ? palette.levels[3] : palette.text}">${escapeXml(b.val)}</text>`);
    parts.push(`</g>`);
    textPool += `${b.label} ${b.val} ${b.sub} `;
  });

  const extraCss = `
    .yr-sq { animation: yrPop 12s ease infinite both; }
    .streak-sq { animation: streakLight 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .stat-box { animation: boxSlide 12s ease infinite both; }
    @keyframes yrPop { 0% { opacity: 0; transform: scale(0.3); } 6% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.3); } 100% { opacity: 0; transform: scale(0.3); } }
    @keyframes streakLight { 0% { fill: var(--base-c); opacity: 0; transform: scale(0.4); } 7% { fill: var(--hi-c); opacity: 1; transform: scale(1.25); } 14% { fill: ${streakBright}; opacity: 1; transform: scale(1); } 84% { fill: ${streakBright}; opacity: 1; transform: scale(1); } 92% { fill: var(--base-c); opacity: 0; transform: scale(0.4); } 100% { fill: var(--base-c); opacity: 0; transform: scale(0.4); } }
    @keyframes boxSlide { 0% { opacity: 0; transform: translateX(10px); } 8% { opacity: 1; transform: translateX(0); } 84% { opacity: 1; transform: translateX(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Contribution Streak` });
}

// 8. PROJECTS HEADING (1280 x 76) & PROJECT CARDS (630 x 268)
async function renderProjectsHeading(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 76;
  const parts = [];
  for (let i = 0; i < 6; i++) {
    parts.push(`<rect class="sq p-dot" x="${32 + i * 16}" y="31" width="11" height="11" rx="2.5" fill="${palette.levels[1 + (i % 4)]}" style="animation-delay:${(i * 0.1).toFixed(2)}s"/>`);
  }
  parts.push(`<text x="142" y="43" font-size="16" font-weight="700" fill="${palette.text}">FEATURED PROJECTS</text>`);
  parts.push(`<text x="1244" y="43" text-anchor="end" font-size="13" fill="${palette.secondary}">1NE FLEET · QuickBuy 10M · KisanQueue · DocDrift</text>`);

  const extraCss = `
    .p-dot { animation: pDot 12s ease infinite both; }
    @keyframes pDot { 0% { opacity: 0; transform: scale(0.3); } 7% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.3); } 100% { opacity: 0; transform: scale(0.3); } }
  `;
  const fontCss = await buildFontCss(fontReg, fontBold, 'FEATURED PROJECTS 1NE FLEET · QuickBuy 10M · KisanQueue · DocDrift');
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: 'Featured Projects Heading' });
}

async function renderProjectCard(proj, idx, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 268;
  const parts = [];
  const descLines = wrapText(proj.description, 62).slice(0, 5);
  const baseDelay = (idx * 0.25).toFixed(2);

  for (let i = 0; i < 4; i++) {
    const fill = palette.levels[1 + ((i + idx) % 4)];
    parts.push(`<rect class="sq pr-sq" x="${532 + i * 16}" y="24" width="11" height="11" rx="2.5" fill="${fill}" style="animation-delay:${(Number(baseDelay) + i * 0.08).toFixed(2)}s"/>`);
  }

  parts.push(`<g class="pr-body" style="animation-delay:${baseDelay}s">`);
  parts.push(`  <rect x="28" y="22" width="14" height="14" rx="3" fill="${palette.levels[3]}"/>`);
  parts.push(`  <text x="52" y="34" font-size="17" font-weight="700" fill="${palette.text}">${escapeXml(proj.name)}</text>`);
  descLines.forEach((line, lIdx) => {
    parts.push(`  <text x="28" y="${70 + lIdx * 24}" font-size="13.5" fill="${palette.secondary}">${escapeXml(line)}</text>`);
  });

  const footY = 230;
  parts.push(`  <circle cx="34" cy="${footY - 4}" r="5.5" fill="${proj.languageColor || palette.levels[3]}"/>`);
  parts.push(`  <text x="48" y="${footY}" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(proj.language)}</text>`);

  let tagRight = 602;
  for (let t = proj.tags.length - 1; t >= 0; t--) {
    const tag = proj.tags[t];
    const tagW = Math.max(66, tag.length * 8 + 22);
    const tx = tagRight - tagW;
    parts.push(`  <rect x="${tx}" y="${footY - 17}" width="${tagW}" height="25" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
    parts.push(`  <text x="${tx + tagW / 2}" y="${footY}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.levels[3]}">${escapeXml(tag)}</text>`);
    tagRight = tx - 8;
  }
  parts.push(`</g>`);

  const extraCss = `
    .pr-sq { animation: prSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .pr-body { animation: prFade 12s ease infinite both; }
    @keyframes prSq { 0% { opacity: 0; transform: scale(0.2); } 7% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.2); } 100% { opacity: 0; transform: scale(0.2); } }
    @keyframes prFade { 0% { opacity: 0; transform: translateY(6px); } 8% { opacity: 1; transform: translateY(0); } 84% { opacity: 1; transform: translateY(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
  `;

  const textPool = `${proj.name} ${descLines.join(' ')} ${proj.language} ${proj.tags.join(' ')}`;
  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${proj.name} Project Card` });
}

// 9B. CONTRIBUTION ARENA · PAC-SNAKE (1280 x 272)
async function renderArena(config, data, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 272;
  const cal = data.calendar;
  const weeks = cal.weeks.slice(-53);
  const parts = [];

  parts.push(`<text x="36" y="38" font-size="14" font-weight="700" fill="${palette.secondary}">CONTRIBUTION ARENA · PAC-SNAKE</text>`);
  parts.push(`<text x="1244" y="38" text-anchor="end" font-size="12.5" fill="${palette.levels[3]}">SCORE: ${cal.totalContributions * 10} · PUBLIC GRAPH</text>`);

  const gX = 36;
  const gY = 56;
  const pitch = 22.8;
  const sqSize = 17;
  const emptyCol = palette.levels[0];
  const flashCol = mode === 'dark' ? '#F5F3FF' : '#4C1D95';

  // Build serpentine path progress percentage (0..89) for each (col, row)
  const cellPct = (col, row) => {
    const rowStart = row * 13;
    const progressInRow = row % 2 === 0 ? col / 52 : (52 - col) / 52;
    return Math.min(89, Math.max(1, Math.round(rowStart + progressInRow * 11)));
  };

  const usedBuckets = new Set();
  const pelletColor = mode === 'dark' ? '#6D28D9' : '#C084FC';

  weeks.forEach((w, wIdx) => {
    w.forEach((d, dIdx) => {
      const x = (gX + wIdx * pitch).toFixed(1);
      const y = (gY + dIdx * pitch).toFixed(1);
      const cx = (gX + wIdx * pitch + sqSize / 2).toFixed(1);
      const cy = (gY + dIdx * pitch + sqSize / 2).toFixed(1);
      const lvl = d.level ?? 0;
      const fill = palette.levels[lvl];
      const p = cellPct(wIdx, dIdx);
      usedBuckets.add(p);
      if (lvl > 0) {
        parts.push(`<rect class="sq eat-${p}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${fill}" style="--orig:${fill}"/>`);
      } else {
        parts.push(`<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${emptyCol}" opacity="0.68"/>`);
        if ((wIdx + dIdx) % 3 === 0) {
          parts.push(`<circle class="pellet-${p}" cx="${cx}" cy="${cy}" r="2.2" fill="${pelletColor}" opacity="0.75"/>`);
        }
      }
    });
  });

  // Trailing snake body segments + Pac-Man chomper gliding along the 7-row serpentine grid
  // Static SVG transform places them neatly inside row 3 for static renderers / reduced-motion
  const segColors = mode === 'dark'
    ? ['#6D28D9', '#7C3AED', '#A855F7', '#C084FC']
    : ['#C084FC', '#A855F7', '#7C3AED', '#5B21B6'];

  const xLeft = (gX + sqSize / 2).toFixed(1);
  const xRight = (gX + 52 * pitch + sqSize / 2).toFixed(1);
  const rowY = (r) => (gY + r * pitch + sqSize / 2).toFixed(1);

  segColors.forEach((sc, sIdx) => {
    const delay = ((4 - sIdx) * 0.09).toFixed(2);
    const staticX = (gX + (18 + sIdx) * pitch + sqSize / 2).toFixed(1);
    parts.push(`<g class="pac-runner" transform="translate(${staticX}, ${rowY(3)})" style="animation-delay:${delay}s"><rect x="-7" y="-7" width="14" height="14" rx="4" fill="${sc}"/></g>`);
  });

  const pacFill = mode === 'dark' ? '#E9D5FF' : '#4C1D95';
  const pacEye = mode === 'dark' ? '#1B1130' : '#F8F5FF';
  const pacStaticX = (gX + 22 * pitch + sqSize / 2).toFixed(1);
  parts.push(`
    <g class="pac-runner" transform="translate(${pacStaticX}, ${rowY(3)})">
      <g class="pac-dir">
        <path class="jaw-top" d="M 0,0 L 10,-6 A 11,11 0 1,0 -10,-3 Z" fill="${pacFill}"/>
        <path class="jaw-bot" d="M 0,0 L -10,3 A 11,11 0 1,0 10,6 Z" fill="${pacFill}"/>
        <circle cx="2" cy="-5" r="1.8" fill="${pacEye}"/>
      </g>
    </g>
  `);

  // Tiny playful pixel ghost cruising along the bottom HUD lane
  const ghostCol = mode === 'dark' ? '#A855F7' : '#7C3AED';
  parts.push(`
    <g class="ghost-patrol" transform="translate(640, 236)">
      <path d="M0,10 C0,3 4,0 9,0 C14,0 18,3 18,10 L18,17 L14.5,14 L11.5,17 L9,14 L6.5,17 L3.5,14 L0,17 Z" fill="${ghostCol}"/>
      <circle cx="6" cy="7" r="2" fill="#F8F5FF"/>
      <circle cx="12" cy="7" r="2" fill="#F8F5FF"/>
      <circle cx="6.8" cy="7" r="1" fill="#170B2B"/>
      <circle cx="12.8" cy="7" r="1" fill="#170B2B"/>
    </g>
  `);

  parts.push(`<line x1="36" y1="226" x2="1244" y2="226" stroke="${palette.border}" stroke-width="1"/>`);
  parts.push(`<text x="36" y="250" font-size="12" fill="${palette.secondary}">PLAYER 1: <tspan font-weight="700" fill="${palette.text}">@${escapeXml(config.username)}</tspan> · CHOMP MODE ACTIVE</text>`);
  parts.push(`<text x="1244" y="250" text-anchor="end" font-size="12" fill="${palette.secondary}">14s ARCADE LOOP · RESPAWNS EVERY CYCLE</text>`);

  const runnerFrames = [
    `0%   { transform: translate(${xLeft}px, ${rowY(0)}px); opacity: 1; }`,
    `11%  { transform: translate(${xRight}px, ${rowY(0)}px); opacity: 1; }`,
    `13%  { transform: translate(${xRight}px, ${rowY(1)}px); opacity: 1; }`,
    `24%  { transform: translate(${xLeft}px, ${rowY(1)}px); opacity: 1; }`,
    `26%  { transform: translate(${xLeft}px, ${rowY(2)}px); opacity: 1; }`,
    `37%  { transform: translate(${xRight}px, ${rowY(2)}px); opacity: 1; }`,
    `39%  { transform: translate(${xRight}px, ${rowY(3)}px); opacity: 1; }`,
    `50%  { transform: translate(${xLeft}px, ${rowY(3)}px); opacity: 1; }`,
    `52%  { transform: translate(${xLeft}px, ${rowY(4)}px); opacity: 1; }`,
    `63%  { transform: translate(${xRight}px, ${rowY(4)}px); opacity: 1; }`,
    `65%  { transform: translate(${xRight}px, ${rowY(5)}px); opacity: 1; }`,
    `76%  { transform: translate(${xLeft}px, ${rowY(5)}px); opacity: 1; }`,
    `78%  { transform: translate(${xLeft}px, ${rowY(6)}px); opacity: 1; }`,
    `89%  { transform: translate(${xRight}px, ${rowY(6)}px); opacity: 1; }`,
    `92%  { transform: translate(${xRight}px, ${rowY(6)}px); opacity: 0; }`,
    `96%  { transform: translate(${xLeft}px, ${rowY(0)}px); opacity: 0; }`,
    `100% { transform: translate(${xLeft}px, ${rowY(0)}px); opacity: 1; }`,
  ].join('\n    ');

  const eatRules = [...usedBuckets]
    .sort((a, b) => a - b)
    .map((p) => {
      const pFlash = Math.min(91, p + 1);
      const pGone = Math.min(92, p + 3);
      return `
    .eat-${p} { animation: kfEat${p} 14s linear infinite; }
    .pellet-${p} { animation: kfPel${p} 14s linear infinite; }
    @keyframes kfEat${p} {
      0%, ${p}% { fill: var(--orig); transform: scale(1); opacity: 1; }
      ${pFlash}% { fill: ${flashCol}; transform: scale(1.25); opacity: 1; }
      ${pGone}%, 93% { fill: ${emptyCol}; transform: scale(0.8); opacity: 0.48; }
      97%, 100% { fill: var(--orig); transform: scale(1); opacity: 1; }
    }
    @keyframes kfPel${p} {
      0%, ${p}% { opacity: 0.75; }
      ${pFlash}%, 93% { opacity: 0; }
      97%, 100% { opacity: 0.75; }
    }`;
    })
    .join('');

  const extraCss = `
    .pac-runner { animation: pacPath 14s linear infinite both; }
    .pac-dir { animation: pacFace 14s steps(1, end) infinite; }
    .jaw-top { transform-origin: 0 0; animation: chompTop 0.32s ease-in-out infinite alternate; }
    .jaw-bot { transform-origin: 0 0; animation: chompBot 0.32s ease-in-out infinite alternate; }
    .ghost-patrol { animation: ghostMove 14s ease-in-out infinite alternate; }
    @keyframes pacPath { ${runnerFrames} }
    @keyframes pacFace {
      0%, 11% { transform: scaleX(1); }
      12%, 24% { transform: scaleX(-1); }
      25%, 37% { transform: scaleX(1); }
      38%, 50% { transform: scaleX(-1); }
      51%, 63% { transform: scaleX(1); }
      64%, 76% { transform: scaleX(-1); }
      77%, 100% { transform: scaleX(1); }
    }
    @keyframes chompTop { from { transform: rotate(0deg); } to { transform: rotate(-28deg); } }
    @keyframes chompBot { from { transform: rotate(0deg); } to { transform: rotate(28deg); } }
    @keyframes ghostMove {
      0% { transform: translate(520px, 236px); }
      100% { transform: translate(860px, 236px); }
    }
    ${eatRules}
  `;

  const textPool = `CONTRIBUTION ARENA · PAC-SNAKE SCORE: ${cal.totalContributions * 10} · PUBLIC GRAPH PLAYER 1: @${config.username} · CHOMP MODE ACTIVE 14s ARCADE LOOP · RESPAWNS EVERY CYCLE`;
  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Contribution Arena Pac-Snake` });
}

// 9. LINK BUTTONS (300 x 96) & FOOTER (1280 x 104)
async function renderLinkCard(link, idx, palette, mode, fontReg, fontBold) {
  const width = 300;
  const height = 96;
  const iconColor = mode === 'dark' ? '#C084FC' : '#7C3AED';
  const delay = (idx * 0.18).toFixed(2);
  const parts = [
    `<g class="lk-wrap" style="animation-delay:${delay}s">`,
    `  <rect x="18" y="22" width="52" height="52" rx="10" fill="${palette.levels[0]}" stroke="${palette.border}"/>`,
    `  <g transform="translate(31, 35)">${getIconSvg(link.slug, iconColor, 26)}</g>`,
    `  <text x="86" y="44" font-size="15.5" font-weight="700" fill="${palette.text}">${escapeXml(link.name)}</text>`,
    `  <text x="86" y="66" font-size="12" fill="${palette.secondary}">${escapeXml(link.label)}</text>`,
    `  <rect class="sq lk-sq" x="268" y="20" width="10" height="10" rx="2.5" fill="${palette.levels[3]}" style="animation-delay:${(idx * 0.18 + 0.1).toFixed(2)}s"/>`,
    `</g>`,
  ];
  const extraCss = `
    .lk-wrap { animation: lkPop 12s ease infinite both; }
    .lk-sq { animation: lkSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes lkPop { 0% { opacity: 0; transform: translateY(6px); } 8% { opacity: 1; transform: translateY(0); } 84% { opacity: 1; transform: translateY(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes lkSq { 0% { opacity: 0; transform: scale(0.2); } 8% { opacity: 1; transform: scale(1.2); } 12% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.2); } 100% { opacity: 0; transform: scale(0.2); } }
  `;
  const fontCss = await buildFontCss(fontReg, fontBold, `${link.name} ${link.label}`);
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: `${link.name} Link Button` });
}

async function renderFooter(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 104;
  const parts = [`<text class="ft-cmd" x="36" y="58" font-size="15" font-weight="700" fill="${palette.text}">$ git push origin main</text>`];
  for (let i = 0; i < 34; i++) {
    const x = 278 + i * 21;
    const delay = (0.35 + (i / 34) * 1.6).toFixed(2);
    const fill = palette.levels[1 + Math.floor((i / 34) * 3.5)];
    parts.push(`<rect x="${x}" y="42" width="15" height="15" rx="3" fill="${palette.levels[0]}"/>`);
    parts.push(`<rect class="sq ft-sq" x="${x}" y="42" width="15" height="15" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`);
  }
  parts.push(`<text class="ft-done" x="1244" y="58" text-anchor="end" font-size="14.5" font-weight="700" fill="${palette.levels[3]}">Everything up-to-date</text>`);
  const extraCss = `
    .ft-cmd { animation: ftCmd 12s ease infinite both; }
    .ft-sq { animation: ftSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .ft-done { animation: ftDone 12s ease infinite both; }
    @keyframes ftCmd { 0% { opacity: 0; } 5% { opacity: 1; } 84% { opacity: 1; } 92% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes ftSq { 0% { opacity: 0; transform: scale(0.2); } 5% { opacity: 1; transform: scale(1.1); } 9% { opacity: 1; transform: scale(1); } 84% { opacity: 1; transform: scale(1); } 92% { opacity: 0; transform: scale(0.2); } 100% { opacity: 0; transform: scale(0.2); } }
    @keyframes ftDone { 0%, 16% { opacity: 0; transform: translateX(8px); } 22% { opacity: 1; transform: translateX(0); } 84% { opacity: 1; transform: translateX(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
  `;
  const fontCss = await buildFontCss(fontReg, fontBold, '$ git push origin main Everything up-to-date');
  return wrapSvg({ width, height, palette, mode, fontCss, extraCss, body: parts.join('\n  '), title: 'Footer — git push origin main' });
}

function pictureTag(baseName, alt, widthAttr) {
  return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg">\n  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg">\n  <img src="profile/cards/${baseName}-dark.svg" alt="${escapeXml(alt)}" width="${widthAttr}">\n</picture>`;
}

function buildReadme(config) {
  const projects = config.projects.slice(0, 4);
  const links = config.links.slice(0, 4);
  const projLink = (i) => `<a href="${escapeXml(projects[i].url)}">${pictureTag(`project-${i + 1}`, `${projects[i].name} project card`, '49%')}</a>`;
  const btnLink = (i) => `<a href="${escapeXml(links[i].url)}">${pictureTag(`link-${i + 1}`, `${links[i].name} link button`, '23%')}</a>`;

  const privRows = config.privateProjects
    .map((p) => `| ${p.num} | **${p.name}** — ${p.summary} | \`${p.repoLabel}\` | ${p.highlight} |`)
    .join('\n');

  const pubRows = config.publicProjects
    .map((p) => `| ${p.num} | **${p.name}** — ${p.summary} | [${p.repo}](${p.url}) | ${p.stack} |`)
    .join('\n');

  return `<div align="center">

${pictureTag('header', 'KRRISH — animated contribution-square portrait and name header', '100%')}

${pictureTag('about', `${config.fullName} git log bio and timeline`, '100%')}

${pictureTag('milestones', `${config.fullName} education and hackathon achievements`, '100%')}

${pictureTag('stack', `${config.fullName} tech arsenal tiles`, '100%')}

<p>
${pictureTag('stats', `${config.fullName} public GitHub stats towers`, '49%')}
${pictureTag('languages', `${config.fullName} 100-square public language breakdown`, '49%')}
</p>

${pictureTag('streak', `${config.fullName} contribution calendar and streak`, '100%')}

${pictureTag('projects-heading', 'Featured Projects heading', '100%')}

<p>
${projLink(0)}
${projLink(1)}
</p>

<p>
${projLink(2)}
${projLink(3)}
</p>

</div>

### Featured private projects

| # | Project | Repository | Highlight |
| :--- | :--- | :--- | :--- |
${privRows}

### Public repositories

| # | Project | Repository | Stack |
| :--- | :--- | :--- | :--- |
${pubRows}

<div align="center">

${pictureTag('arena', `${config.fullName} Pac-Snake Contribution Arena`, '100%')}

<p>
${btnLink(0)}
${btnLink(1)}
${btnLink(2)}
${btnLink(3)}
</p>

${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}

</div>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  let data;
  try {
    data = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
  } catch {
    data = buildSampleData(config.username);
  }

  const [fontReg, fontBold, portraitGrid] = await Promise.all([
    fs.readFile(FONT_REGULAR_PATH),
    fs.readFile(FONT_BOLD_PATH),
    samplePortraitGrid(path.join(ROOT, config.avatar)),
  ]);

  await fs.mkdir(CARDS_DIR, { recursive: true });
  const existing = await fs.readdir(CARDS_DIR);
  await Promise.all(existing.filter((f) => f.endsWith('.svg')).map((f) => fs.unlink(path.join(CARDS_DIR, f))));

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const palette = config.colors[mode];
    const renderers = [
      ['header', renderHeader(config, palette, mode, portraitGrid, fontReg, fontBold)],
      ['about', renderAbout(config, palette, mode, fontReg, fontBold)],
      ['milestones', renderMilestones(config, palette, mode, fontReg, fontBold)],
      ['stack', renderStack(config, palette, mode, fontReg, fontBold)],
      ['stats', renderStats(config, data, palette, mode, fontReg, fontBold)],
      ['languages', renderLanguages(config, data, palette, mode, fontReg, fontBold)],
      ['streak', renderStreak(config, data, palette, mode, fontReg, fontBold)],
      ['projects-heading', renderProjectsHeading(config, palette, mode, fontReg, fontBold)],
      ['arena', renderArena(config, data, palette, mode, fontReg, fontBold)],
      ['footer', renderFooter(config, palette, mode, fontReg, fontBold)],
      ...config.projects.slice(0, 4).map((p, i) => [`project-${i + 1}`, renderProjectCard(p, i, palette, mode, fontReg, fontBold)]),
      ...config.links.slice(0, 4).map((l, i) => [`link-${i + 1}`, renderLinkCard(l, i, palette, mode, fontReg, fontBold)]),
    ];

    const resolved = await Promise.all(renderers.map(async ([name, promise]) => [name, await promise]));
    for (const [name, svg] of resolved) {
      writes.push(fs.writeFile(path.join(CARDS_DIR, `${name}-${mode}.svg`), svg));
    }
  }

  writes.push(fs.writeFile(path.join(ROOT, 'README.md'), buildReadme(config)));
  await Promise.all(writes);
  console.log(`Rendered ${writes.length - 1} purple square-grid SVG cards (light & dark) and README.md.`);
}

main().catch((err) => {
  console.error('Render failed:', err);
  process.exit(1);
});
