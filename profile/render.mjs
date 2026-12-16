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

// Fallback sample data used ONLY when profile/data/github.json does not exist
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
      const inLongest = w >= 44 && w <= 46 && (w > 44 || d >= 2) && (w < 46 || d <= 4);
      const r = rand();
      let level = 0;
      let count = 0;
      if (inLongest) {
        level = 2 + Math.floor(r * 3);
        count = level * 2 + 1;
      } else if (w > 36 && r > 0.45) {
        level = 1 + Math.floor(r * 3);
        count = level * 2;
      } else if (r > 0.78) {
        level = 1 + Math.floor(r * 2);
        count = level;
      }
      total += count;
      week.push({ date: dateStr, contributionCount: count, level });
    }
    weeks.push(week);
  }
  return {
    isSample: true,
    username,
    followers: 12,
    stats: {
      commits: 184,
      prs: 19,
      issues: 7,
      stars: 14,
      repos: 12,
    },
    calendar: {
      totalContributions: total,
      weeks,
      streaks: {
        current: { length: 5, start: '2026-12-12', end: '2026-12-16' },
        longest: { length: 17, start: '2026-10-20', end: '2026-11-05' },
      },
    },
    languages: [
      { name: 'TypeScript', color: '#3178C6', percent: 34.0 },
      { name: 'JavaScript', color: '#F1E05A', percent: 26.0 },
      { name: 'Python', color: '#3572A5', percent: 22.0 },
      { name: 'HTML', color: '#E34C26', percent: 11.0 },
      { name: 'CSS', color: '#563D7C', percent: 7.0 },
    ],
  };
}

// 5x7 uppercase/lowercase pixel font for the Header name grid
const PIXEL_FONT_5X7 = {
  K: [
    '10001',
    '10010',
    '10100',
    '11000',
    '10100',
    '10010',
    '10001',
  ],
  R: [
    '11110',
    '10001',
    '10001',
    '11110',
    '10100',
    '10010',
    '10001',
  ],
  I: [
    '11111',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
    '11111',
  ],
  S: [
    '01111',
    '10000',
    '10000',
    '01110',
    '00001',
    '00001',
    '11110',
  ],
  H: [
    '10001',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001',
  ],
  A: [
    '01110',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001',
  ],
  J: [
    '00111',
    '00010',
    '00010',
    '00010',
    '10010',
    '10010',
    '01100',
  ],
  r: [
    '00000',
    '00000',
    '10110',
    '11001',
    '10000',
    '10000',
    '10000',
  ],
  i: [
    '00100',
    '00000',
    '01100',
    '00100',
    '00100',
    '00100',
    '01110',
  ],
  s: [
    '00000',
    '00000',
    '01111',
    '10000',
    '01110',
    '00001',
    '11110',
  ],
  h: [
    '10000',
    '10000',
    '10110',
    '11001',
    '10001',
    '10001',
    '10001',
  ],
  ' ': [
    '000',
    '000',
    '000',
    '000',
    '000',
    '000',
    '000',
  ],
};

// Custom 24x24 icon paths when simple-icons does not include a brand
const CUSTOM_ICONS = {
  linkedin: {
    path: 'M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z',
    type: 'fill',
  },
  vscode: {
    path: 'M17.5 2.5L9.2 10.2 4.6 6.7 2.5 7.8v8.4l2.1 1.1 4.6-3.5 8.3 7.7 4-1.9V4.4l-4-1.9zm0 4.3v10.4L11.7 12l5.8-5.2z',
    type: 'fill',
  },
};

const iconLookup = new Map();
for (const key of Object.keys(simpleIcons)) {
  const item = simpleIcons[key];
  if (item && typeof item === 'object' && item.slug && item.path) {
    iconLookup.set(item.slug, item.path);
  }
}

function getIconSvg(slug, color, size = 24) {
  if (CUSTOM_ICONS[slug]) {
    const ic = CUSTOM_ICONS[slug];
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${ic.path}" fill="${color}"/></svg>`;
  }
  const p = iconLookup.get(slug);
  if (p) {
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${p}" fill="${color}"/></svg>`;
  }
  // Fallback line icon
  return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/></svg>`;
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
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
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

// Compute 40x40 portrait shade indices (0..6) from avatar.jpg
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

  // Detect border-connected background pixels (low-chroma wall + top doorframe strip)
  const isBg = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [];
  const isWallCandidate = (x, y) => {
    const [r, g, b] = rgb(x, y);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Warm skin has strong red-green gap (r - g > 24) and r - b > 48; hair/suit are dark (lum < 85)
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
      // Do not flood into bottom collar/suit area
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
      if (isBg[y][x]) {
        row.push(0);
        continue;
      }
      const lum = lumAt(x, y);
      let level;
      if (lum >= 205) level = 1;       // white collar / highlight
      else if (lum >= 165) level = 2;  // bright skin highlight
      else if (lum >= 132) level = 3;  // mid skin tone
      else if (lum >= 95) level = 4;   // shaded skin / cheekbone / nose shadow
      else if (lum >= 55) level = 5;   // stubble / suit / dark shadow
      else level = 6;                  // hair / eyebrows / pupils / mustache

      row.push(level);
    }
    levels.push(row);
  }
  return levels;
}

// Subset JetBrains Mono to the exact characters used inside an SVG
async function buildFontCss(fontRegularBuf, fontBoldBuf, textSample) {
  const uniqueChars = [...new Set(`${textSample} 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-_()[]{}/+->•·@₹–—⚡️`)].join('');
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

function wrapSvg({ width, height, palette, fontCss, extraCss, body, title }) {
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
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
    }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeader(config, palette, mode, portraitGrid, fontReg, fontBold) {
  const width = 1280;
  const height = 420;
  const parts = [];

  // Left: 40x40 portrait grid
  const cellPitch = 8.5;
  const cellSize = 7;
  const pStartX = 44;
  const pStartY = 40;
  const portraitColors = palette.portrait;

  // For dark mode, flip shade intensity so light features (skin/collar) glow in mid/bright reds
  // while keeping background (0) as empty dark square, OR keep high contrast portrait mapping:
  // On dark mode: level 0 -> empty (#24100F), skin highlights -> brightest (#FF5A5E/#E1141A),
  // dark hair/eyes -> subtle deep shade (#3F0F11/#5A0D12) so the face reads naturally!
  const mapPortraitColor = (lvl) => {
    if (lvl === 0) return portraitColors[0];
    if (mode === 'light') return portraitColors[lvl];
    // Dark mode flipped luminance: bright skin (lvl 1..2) -> bright shades (6..5), dark hair (lvl 6) -> dark shade (1)
    const flipped = 7 - lvl;
    return portraitColors[flipped];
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

  // Right: 5x7 Pixel Name Grid ("Krrish")
  const nameText = config.headerName || 'Krrish';
  const glyphs = [...nameText].map((ch) => PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[ch.toUpperCase()] || PIXEL_FONT_5X7[' ']);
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
        if (glyph[r][c] === '1') {
          isNameSquare[offsetRow + r][curCol + c] = true;
        }
      }
    }
    curCol += gw + 1;
  }

  const gPitch = 19.6;
  const gSize = 15.2;
  const gStartX = 432;
  const gStartY = 46;
  const nameHighlight = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const nameSweep = mode === 'dark' ? '#FFE1E0' : '#9A0B10';

  // Deterministic pseudo-random starting contribution levels for the grid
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

  // Role, education, location underneath the pixel grid
  const infoX = 434;
  parts.push(`<text class="fade-in" x="${infoX}" y="294" font-size="22" font-weight="700" fill="${palette.text}" style="animation-delay:1.4s">${escapeXml(config.fullName)} <tspan font-size="14" font-weight="400" fill="${palette.secondary}">(@${escapeXml(config.username)})</tspan></text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="328" font-size="15" font-weight="400" fill="${palette.text}" style="animation-delay:1.6s">${escapeXml(config.role)}</text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="356" font-size="13.5" font-weight="400" fill="${palette.secondary}" style="animation-delay:1.75s">${escapeXml(config.tagline || 'Full-Stack & AI Builder · Hackathon Enthusiast')}</text>`);
  parts.push(`<text class="fade-in" x="${infoX}" y="384" font-size="13.5" font-weight="700" fill="${palette.levels[3]}" style="animation-delay:1.9s">◈ ${escapeXml(config.location)}</text>`);

  const extraCss = `
    .pop-sq { animation: popSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .bg-sq { animation: fadeBg 12s ease infinite both; }
    .graph-bg { animation: graphToDim 12s ease-in-out infinite both; }
    .name-sq { animation: graphToName 12s ease-in-out infinite both; }
    .fade-in { animation: textPop 12s ease infinite both; }
    @keyframes popSq {
      0% { opacity: 0; transform: scale(0.25); }
      7% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      90% { opacity: 0; transform: scale(0.35); }
      100% { opacity: 0; transform: scale(0.25); }
    }
    @keyframes fadeBg {
      0% { opacity: 0.25; }
      7% { opacity: 1; }
      82% { opacity: 1; }
      90% { opacity: 0.25; }
      100% { opacity: 0.25; }
    }
    @keyframes graphToDim {
      0% { fill: var(--start-c); opacity: 0.9; transform: scale(0.85); }
      8% { fill: var(--start-c); opacity: 0.95; transform: scale(1); }
      20% { fill: var(--end-c); opacity: 0.65; transform: scale(1); }
      82% { fill: var(--end-c); opacity: 0.65; transform: scale(1); }
      92% { fill: var(--start-c); opacity: 0.35; transform: scale(0.85); }
      100% { fill: var(--start-c); opacity: 0.9; transform: scale(0.85); }
    }
    @keyframes graphToName {
      0% { fill: var(--start-c); opacity: 0.85; transform: scale(0.8); }
      10% { fill: var(--end-c); opacity: 1; transform: scale(1.06); }
      16% { fill: var(--end-c); opacity: 1; transform: scale(1); }
      38% { fill: var(--end-c); opacity: 1; transform: scale(1); }
      44% { fill: var(--sweep-c); opacity: 1; transform: scale(1.08); }
      50% { fill: var(--end-c); opacity: 1; transform: scale(1); }
      82% { fill: var(--end-c); opacity: 1; transform: scale(1); }
      92% { fill: var(--start-c); opacity: 0.2; transform: scale(0.8); }
      100% { fill: var(--start-c); opacity: 0.85; transform: scale(0.8); }
    }
    @keyframes textPop {
      0% { opacity: 0; transform: translateY(6px); }
      8% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      90% { opacity: 0; transform: translateY(4px); }
      100% { opacity: 0; transform: translateY(6px); }
    }
  `;

  const allText = `${config.fullName} @${config.username} ${config.role} ${config.tagline || ''} ◈ ${config.location}`;
  const fontCss = await buildFontCss(fontReg, fontBold, allText);

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} (${config.username}) Header Card`,
  });
}

// 2. ABOUT CARD (1280 x 300) — git log --graph
async function renderAbout(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 300;
  const commits = config.about;
  const parts = [];

  parts.push(`<text x="36" y="42" font-size="13" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline --decorate main</text>`);
  parts.push(`<rect x="1156" y="25" width="88" height="24" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
  parts.push(`<text x="1200" y="41" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.levels[3]}">main</text>`);

  const lineX = 48;
  const startY = 82;
  const rowGap = 44;
  const endY = startY + (commits.length - 1) * rowGap;

  // Vertical branch line drawing down
  parts.push(`<line class="branch-line" x1="${lineX}" y1="${startY}" x2="${lineX}" y2="${endY}" stroke="${palette.levels[3]}" stroke-width="2.5" stroke-linecap="round" pathLength="1"/>`);

  let textPool = '$ git log --graph --oneline --decorate main ';
  commits.forEach((c, idx) => {
    const y = startY + idx * rowGap;
    const hash = shortHash(c.message);
    const delay = (0.25 + idx * 0.42).toFixed(2);
    const isHead = idx === 0 && c.ref;

    // Square commit node
    parts.push(`<rect class="sq commit-node" x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${isHead ? palette.levels[3] : palette.levels[2]}" stroke="${palette.card}" stroke-width="2" style="animation-delay:${delay}s"/>`);

    // Commit row text
    const refPart = isHead ? `(${c.ref}) ` : '';
    const msgDisplay = c.message.length > 96 ? `${c.message.slice(0, 95)}…` : c.message;
    parts.push(`<g class="commit-row" style="animation-delay:${(Number(delay) + 0.08).toFixed(2)}s">`);
    parts.push(`  <text x="76" y="${y + 5}" font-size="13.5" font-weight="700" fill="${palette.levels[3]}">${hash}</text>`);
    let msgX = 148;
    if (isHead) {
      parts.push(`  <rect x="144" y="${y - 12}" width="122" height="22" rx="4" fill="${palette.levels[0]}" stroke="${palette.levels[2]}"/>`);
      parts.push(`  <text x="205" y="${y + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.levels[3]}">${escapeXml(c.ref)}</text>`);
      msgX = 278;
    }
    parts.push(`  <text x="${msgX}" y="${y + 5}" font-size="13.5" font-weight="400" fill="${palette.text}">${escapeXml(msgDisplay)}</text>`);
    parts.push(`  <text x="1244" y="${y + 5}" text-anchor="end" font-size="12" font-weight="400" fill="${palette.secondary}">${escapeXml(c.date)}</text>`);
    parts.push(`</g>`);

    textPool += `${hash} ${refPart}${msgDisplay} ${c.date} `;
  });

  const extraCss = `
    .branch-line {
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: drawBranch 12s ease-in-out infinite both;
    }
    .commit-node { animation: popNode 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .commit-row { animation: slideRow 12s ease infinite both; }
    @keyframes drawBranch {
      0% { stroke-dashoffset: 1; opacity: 0.2; }
      22% { stroke-dashoffset: 0; opacity: 1; }
      84% { stroke-dashoffset: 0; opacity: 1; }
      92% { stroke-dashoffset: 1; opacity: 0.2; }
      100% { stroke-dashoffset: 1; opacity: 0.2; }
    }
    @keyframes popNode {
      0% { opacity: 0; transform: scale(0.2); }
      6% { opacity: 1; transform: scale(1.15); }
      10% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes slideRow {
      0% { opacity: 0; transform: translateX(-8px); }
      7% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; transform: translateX(6px); }
      100% { opacity: 0; transform: translateX(-8px); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} About — Git Log`,
  });
}

// 2B. EDUCATION, HACKATHONS & FOCUS CARD (1280 x 332)
async function renderMilestones(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 332;
  const parts = [];
  const edu = config.education;
  const interests = config.interests || [];
  const achievements = config.achievements || [];

  parts.push(`<text x="36" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">EDUCATION, TECHNICAL INTERESTS &amp; HACKATHONS</text>`);
  parts.push(`<text x="1244" y="40" text-anchor="end" font-size="12" font-weight="700" fill="${palette.levels[3]}">${escapeXml(edu.philosophy)}</text>`);

  // Left panel: Education + Technical Interests + Philosophy
  parts.push(`<g class="ms-left">`);
  parts.push(`  <rect x="36" y="58" width="548" height="248" rx="10" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
  parts.push(`  <rect x="54" y="76" width="10" height="10" rx="2.5" fill="${palette.levels[3]}"/>`);
  parts.push(`  <text x="74" y="86" font-size="14.5" font-weight="700" fill="${palette.text}">${escapeXml(edu.institute)}</text>`);
  parts.push(`  <text x="74" y="106" font-size="11.5" fill="${palette.secondary}">${escapeXml(edu.university)} · B.Tech CS &amp; AI</text>`);
  parts.push(`  <line x1="54" y1="120" x2="566" y2="120" stroke="${palette.border}"/>`);
  parts.push(`  <text x="54" y="140" font-size="11.5" font-weight="700" fill="${palette.secondary}">TECHNICAL FOCUS</text>`);

  // 2-column grid of 6 interest chips
  interests.slice(0, 6).forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = 54 + col * 258;
    const cy = 152 + row * 32;
    parts.push(`  <rect class="sq ms-sq" x="${cx}" y="${cy}" width="246" height="25" rx="5" fill="${palette.card}" stroke="${palette.border}" style="animation-delay:${(0.2 + idx * 0.12).toFixed(2)}s"/>`);
    parts.push(`  <rect class="sq ms-sq" x="${cx + 8}" y="${cy + 8}" width="9" height="9" rx="2" fill="${palette.levels[1 + (idx % 3)]}" style="animation-delay:${(0.2 + idx * 0.12).toFixed(2)}s"/>`);
    parts.push(`  <text x="${cx + 24}" y="${cy + 17}" font-size="11.5" fill="${palette.text}">${escapeXml(item)}</text>`);
  });

  const quoteLines = wrapText(`“${edu.quote}”`, 66).slice(0, 2);
  quoteLines.forEach((ql, qIdx) => {
    parts.push(`  <text x="54" y="${268 + qIdx * 17}" font-size="11" fill="${palette.secondary}">${escapeXml(ql)}</text>`);
  });
  parts.push(`</g>`);

  // Right panel: Hackathons & Achievements
  let textPool = `EDUCATION, TECHNICAL INTERESTS & HACKATHONS ${edu.philosophy} ${edu.institute} ${edu.university} B.Tech CS & AI TECHNICAL FOCUS ${interests.join(' ')} ${edu.quote} `;
  achievements.slice(0, 4).forEach((ach, idx) => {
    const ay = 58 + idx * 63;
    const delay = (0.3 + idx * 0.2).toFixed(2);
    parts.push(`<g class="ms-row" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="602" y="${ay}" width="642" height="52" rx="9" fill="${palette.levels[0]}" stroke="${idx === 0 ? palette.levels[3] : palette.border}" stroke-width="${idx === 0 ? 1.4 : 1}"/>`);
    for (let s = 0; s < 3; s++) {
      parts.push(`  <rect class="sq ms-sq" x="${618 + s * 11}" y="${ay + 19}" width="8" height="8" rx="2" fill="${palette.levels[idx === 0 ? 3 : 1 + s]}" style="animation-delay:${(0.35 + idx * 0.2 + s * 0.06).toFixed(2)}s"/>`);
    }
    parts.push(`  <text x="660" y="${ay + 22}" font-size="13.5" font-weight="700" fill="${palette.text}">${escapeXml(ach.title)}</text>`);
    parts.push(`  <text x="660" y="${ay + 40}" font-size="11.5" fill="${palette.secondary}">${escapeXml(ach.detail)}</text>`);
    parts.push(`  <rect x="1156" y="${ay + 14}" width="72" height="24" rx="5" fill="${palette.card}" stroke="${palette.border}"/>`);
    parts.push(`  <text x="1192" y="${ay + 30}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.levels[3]}">${escapeXml(ach.badge)}</text>`);
    parts.push(`</g>`);
    textPool += `${ach.title} ${ach.detail} ${ach.badge} `;
  });

  const extraCss = `
    .ms-left { animation: msFade 12s ease infinite both; }
    .ms-row { animation: msSlide 12s ease infinite both; }
    .ms-sq { animation: msPop 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes msFade {
      0% { opacity: 0; transform: translateY(6px); }
      8% { opacity: 1; transform: translateY(0); }
      84% { opacity: 1; transform: translateY(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes msSlide {
      0% { opacity: 0; transform: translateX(10px); }
      8% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes msPop {
      0% { opacity: 0; transform: scale(0.3); }
      8% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} Education & Hackathons`,
  });
}

// 3. STACK CARD (1280 x 334) — 8 square tiles per row, flipping in one by one
async function renderStack(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 334;
  const tools = config.stack.slice(0, 16);
  const parts = [];

  parts.push(`<text x="36" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">TECH STACK &amp; WORKFLOW</text>`);
  parts.push(`<text x="1244" y="40" text-anchor="end" font-size="12" fill="${palette.secondary}">${tools.length} tools · 8 per row</text>`);

  const cols = 8;
  const tileW = 136;
  const tileH = 104;
  const gapX = 16;
  const gapY = 16;
  const startX = 40;
  const startY = 62;
  const iconColor = mode === 'dark' ? '#FF5A5E' : '#E1141A';

  let textPool = `TECH STACK & WORKFLOW tools · 8 per row ${config.extraTools || ''} `;
  tools.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileW + gapX);
    const y = startY + r * (tileH + gapY);
    const delay = (idx * 0.14).toFixed(2);
    const iconSvg = getIconSvg(tool.slug, iconColor, 30);
    textPool += `${tool.name} `;

    parts.push(`<g class="sq tile" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${palette.levels[0]}" stroke="${palette.border}" stroke-width="1"/>`);
    parts.push(`  <rect x="${x + 10}" y="${y + 10}" width="7" height="7" rx="1.8" fill="${palette.levels[2]}"/>`);
    parts.push(`  <g transform="translate(${x + tileW / 2 - 15}, ${y + 22})">${iconSvg}</g>`);
    parts.push(`  <text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" font-size="12" font-weight="700" fill="${palette.text}">${escapeXml(tool.name)}</text>`);
    parts.push(`</g>`);
  });

  if (config.extraTools) {
    parts.push(`<text x="40" y="314" font-size="11.5" fill="${palette.secondary}">Environment &amp; tools: <tspan fill="${palette.text}">${escapeXml(config.extraTools)}</tspan></text>`);
  }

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
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} Tech Stack`,
  });
}

// 4. STATS CARD (630 x 360) — half width, towers of stacked blocks dropping in
async function renderStats(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const parts = [];

  parts.push(`<text x="32" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">GITHUB STATS</text>`);
  if (data.isSample) {
    parts.push(`<rect x="502" y="23" width="96" height="22" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
    parts.push(`<text x="550" y="38" text-anchor="middle" font-size="10.5" font-weight="700" fill="${palette.secondary}">Sample data</text>`);
  } else {
    parts.push(`<text x="598" y="40" text-anchor="end" font-size="12" fill="${palette.secondary}">@${escapeXml(config.username)}</text>`);
  }

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxBlocks = 10;
  const baseY = 278;
  const blockW = 66;
  const blockH = 14;
  const blockGap = 4;
  const colStep = 108;
  const startX = 64;

  let textPool = 'GITHUB STATS Sample data Commits PRs Issues Stars Repos Followers ';
  metrics.forEach((m, cIdx) => {
    const cx = startX + cIdx * colStep;
    const val = Math.max(0, Number(m.value) || 0);
    // Log scale so small counts (e.g., 7 PRs, 12 repos) still show clear towers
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
    parts.push(`<text class="num-pop" x="${cx + blockW / 2}" y="${topY - 8}" text-anchor="middle" font-size="16" font-weight="700" fill="${palette.text}" style="animation-delay:${numDelay}s">${val}</text>`);
    parts.push(`<text x="${cx + blockW / 2}" y="${baseY + 22}" text-anchor="middle" font-size="12" font-weight="400" fill="${palette.secondary}">${m.label}</text>`);
    textPool += `${val} ${m.label} `;
  });

  parts.push(`<line x1="32" y1="316" x2="598" y2="316" stroke="${palette.border}" stroke-width="1"/>`);
  parts.push(`<text x="32" y="340" font-size="12" fill="${palette.secondary}">Log-scale towers · Followers: <tspan font-weight="700" fill="${palette.text}">${data.followers}</tspan></text>`);
  textPool += `Log-scale towers · Followers: ${data.followers} @${config.username}`;

  const extraCss = `
    .drop-blk { animation: dropBlk 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .num-pop { animation: numPop 12s ease infinite both; }
    @keyframes dropBlk {
      0% { opacity: 0; transform: translateY(-28px) scale(0.85); }
      7% { opacity: 1; transform: translateY(0) scale(1); }
      83% { opacity: 1; transform: translateY(0) scale(1); }
      91% { opacity: 0; transform: translateY(10px) scale(0.85); }
      100% { opacity: 0; transform: translateY(-28px) scale(0.85); }
    }
    @keyframes numPop {
      0% { opacity: 0; transform: translateY(-6px); }
      8% { opacity: 1; transform: translateY(0); }
      83% { opacity: 1; transform: translateY(0); }
      91% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} GitHub Stats`,
  });
}

// 5. LANGUAGES CARD (630 x 360) — half width, 10x10 grid where each square is 1%
async function renderLanguages(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const parts = [];

  parts.push(`<text x="32" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">LANGUAGES (100 SQUARES = 100%)</text>`);
  if (data.isSample) {
    parts.push(`<rect x="502" y="23" width="96" height="22" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
    parts.push(`<text x="550" y="38" text-anchor="middle" font-size="10.5" font-weight="700" fill="${palette.secondary}">Sample data</text>`);
  }

  // Group top 5 + Other and compute exact 100-square allocation via Hamilton method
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
  const order = exact
    .map((l, idx) => ({ idx, rem: l.exactSq - floored[idx] }))
    .sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remainder; i++) {
    floored[order[i % order.length].idx] += 1;
  }

  // Distinct shades for up to 6 languages from the palette + language color dot
  const langShades = mode === 'dark'
    ? ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#C97B78', '#A98F8B']
    : ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#7A5E5A', '#C89E99'];

  const cellPalette = [];
  top.forEach((l, idx) => {
    const count = floored[idx];
    const fill = langShades[idx % langShades.length];
    for (let k = 0; k < count; k++) cellPalette.push(fill);
  });
  while (cellPalette.length < 100) cellPalette.push(palette.levels[0]);

  const gX = 36;
  const gY = 66;
  const pitch = 25;
  const sqSize = 20;

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gX + c * pitch;
    const y = gY + r * pitch;
    const delay = (i * 0.022).toFixed(2);
    parts.push(`<rect class="sq lang-sq" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="4" fill="${cellPalette[i]}" style="animation-delay:${delay}s"/>`);
  }

  // Legend on the right
  const legX = 324;
  const legY = 78;
  let textPool = 'LANGUAGES (100 SQUARES = 100%) Sample data 1 square = 1% of repo code ';
  top.forEach((l, idx) => {
    const y = legY + idx * 38;
    const fill = langShades[idx % langShades.length];
    const pctStr = `${l.percent.toFixed(1)}%`;
    const delay = (0.25 + idx * 0.18).toFixed(2);
    parts.push(`<g class="leg-row" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${legX}" y="${y - 12}" width="15" height="15" rx="3.5" fill="${fill}"/>`);
    parts.push(`  <text x="${legX + 26}" y="${y}" font-size="14" font-weight="700" fill="${palette.text}">${escapeXml(l.name)}</text>`);
    parts.push(`  <text x="596" y="${y}" text-anchor="end" font-size="13.5" font-weight="400" fill="${palette.secondary}">${pctStr}</text>`);
    parts.push(`</g>`);
    textPool += `${l.name} ${pctStr} `;
  });

  parts.push(`<text x="${legX}" y="324" font-size="11.5" fill="${palette.secondary}">1 square = 1% of repo code</text>`);

  const extraCss = `
    .lang-sq { animation: popLang 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .leg-row { animation: fadeLeg 12s ease infinite both; }
    @keyframes popLang {
      0% { opacity: 0; transform: scale(0.2); }
      6% { opacity: 1; transform: scale(1.06); }
      10% { opacity: 1; transform: scale(1); }
      83% { opacity: 1; transform: scale(1); }
      91% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes fadeLeg {
      0% { opacity: 0; transform: translateX(8px); }
      8% { opacity: 1; transform: translateX(0); }
      83% { opacity: 1; transform: translateX(0); }
      91% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} Languages Breakdown`,
  });
}

// 6. STREAK CARD (1280 x 268) — full year graph + longest streak lighting up + stats
async function renderStreak(config, data, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 268;
  const parts = [];
  const cal = data.calendar;
  const longest = cal.streaks.longest;
  const current = cal.streaks.current;

  parts.push(`<text x="36" y="38" font-size="13" font-weight="700" fill="${palette.secondary}">CONTRIBUTION STREAK · YEAR IN SQUARES</text>`);
  if (data.isSample) {
    parts.push(`<rect x="1148" y="21" width="96" height="22" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
    parts.push(`<text x="1196" y="36" text-anchor="middle" font-size="10.5" font-weight="700" fill="${palette.secondary}">Sample data</text>`);
  }

  const weeks = cal.weeks.slice(-53);
  const gX = 36;
  const gY = 66;
  const pitch = 15.6;
  const sqSize = 12;
  const streakBright = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const streakGlow = mode === 'dark' ? '#FFE1E0' : '#9A0B10';

  // Collect longest-streak dates in chronological order for sequential highlight delay
  const streakDates = [];
  for (const w of weeks) {
    for (const d of w) {
      if (longest.start && longest.end && d.date >= longest.start && d.date <= longest.end && d.contributionCount > 0) {
        streakDates.push(d.date);
      }
    }
  }
  const streakIdxMap = new Map(streakDates.map((dt, i) => [dt, i]));

  weeks.forEach((w, wIdx) => {
    w.forEach((d, dIdx) => {
      const x = (gX + wIdx * pitch).toFixed(1);
      const y = (gY + dIdx * pitch).toFixed(1);
      const fill = palette.levels[d.level ?? 0];
      const sIdx = streakIdxMap.get(d.date);
      if (sIdx !== undefined) {
        const delay = (1.1 + (sIdx / Math.max(1, streakDates.length)) * 1.4).toFixed(2);
        parts.push(`<rect class="sq streak-sq" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${streakBright}" style="animation-delay:${delay}s;--base-c:${fill};--hi-c:${streakGlow}"/>`);
      } else {
        const delay = ((wIdx / weeks.length) * 1.0).toFixed(2);
        parts.push(`<rect class="sq yr-sq" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`);
      }
    });
  });

  // Legend below graph
  parts.push(`<text x="36" y="204" font-size="11.5" fill="${palette.secondary}">Less</text>`);
  palette.levels.forEach((col, i) => {
    parts.push(`<rect x="${74 + i * 16}" y="193" width="12" height="12" rx="2.5" fill="${col}"/>`);
  });
  parts.push(`<text x="160" y="204" font-size="11.5" fill="${palette.secondary}">More · Longest streak highlights day by day</text>`);

  // Right metrics panel
  const panelX = 892;
  const boxes = [
    { label: 'Total Contributions', val: `${cal.totalContributions}`, sub: 'Past 12 months', accent: false },
    { label: 'Current Streak', val: `${current.length} days`, sub: formatDateRange(current.start, current.end), accent: false },
    { label: 'Longest Streak', val: `${longest.length} days`, sub: formatDateRange(longest.start, longest.end), accent: true },
  ];

  let textPool = 'CONTRIBUTION STREAK · YEAR IN SQUARES Sample data Less More · Longest streak highlights day by day ';
  boxes.forEach((b, i) => {
    const by = 58 + i * 62;
    const delay = (0.4 + i * 0.25).toFixed(2);
    parts.push(`<g class="stat-box" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${panelX}" y="${by}" width="352" height="52" rx="8" fill="${palette.levels[0]}" stroke="${b.accent ? palette.levels[3] : palette.border}" stroke-width="${b.accent ? 1.5 : 1}"/>`);
    parts.push(`  <text x="${panelX + 16}" y="${by + 22}" font-size="12" font-weight="400" fill="${palette.secondary}">${b.label}</text>`);
    parts.push(`  <text x="${panelX + 16}" y="${by + 40}" font-size="11" fill="${palette.secondary}">${escapeXml(b.sub)}</text>`);
    parts.push(`  <text x="${panelX + 336}" y="${by + 33}" text-anchor="end" font-size="18" font-weight="700" fill="${b.accent ? palette.levels[3] : palette.text}">${escapeXml(b.val)}</text>`);
    parts.push(`</g>`);
    textPool += `${b.label} ${b.val} ${b.sub} `;
  });

  const extraCss = `
    .yr-sq { animation: yrPop 12s ease infinite both; }
    .streak-sq { animation: streakLight 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .stat-box { animation: boxSlide 12s ease infinite both; }
    @keyframes yrPop {
      0% { opacity: 0; transform: scale(0.3); }
      6% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes streakLight {
      0% { fill: var(--base-c); opacity: 0; transform: scale(0.4); }
      7% { fill: var(--hi-c); opacity: 1; transform: scale(1.25); }
      14% { fill: ${streakBright}; opacity: 1; transform: scale(1); }
      84% { fill: ${streakBright}; opacity: 1; transform: scale(1); }
      92% { fill: var(--base-c); opacity: 0; transform: scale(0.4); }
      100% { fill: var(--base-c); opacity: 0; transform: scale(0.4); }
    }
    @keyframes boxSlide {
      0% { opacity: 0; transform: translateX(10px); }
      8% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${config.fullName} Contribution Streak`,
  });
}

// 7A. PROJECTS HEADING CARD (1280 x 76)
async function renderProjectsHeading(config, palette, fontReg, fontBold) {
  const width = 1280;
  const height = 76;
  const parts = [];
  const textPool = 'FEATURED PROJECTS 1NE FLEET · QuickBuy 10M · KisanQueue · DocDrift ';

  for (let i = 0; i < 6; i++) {
    const delay = (i * 0.1).toFixed(2);
    parts.push(`<rect class="sq p-dot" x="${32 + i * 16}" y="31" width="11" height="11" rx="2.5" fill="${palette.levels[Math.min(4, 1 + (i % 4))]}" style="animation-delay:${delay}s"/>`);
  }
  parts.push(`<text x="140" y="42" font-size="15" font-weight="700" fill="${palette.text}">FEATURED PROJECTS</text>`);
  parts.push(`<text x="1248" y="42" text-anchor="end" font-size="12" fill="${palette.secondary}">1NE FLEET · QuickBuy 10M · KisanQueue · DocDrift</text>`);

  const extraCss = `
    .p-dot { animation: pDot 12s ease infinite both; }
    @keyframes pDot {
      0% { opacity: 0; transform: scale(0.3); }
      7% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: 'Featured Projects Heading',
  });
}

// 7B. PROJECT CARD (630 x 268) — half width
async function renderProjectCard(proj, idx, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 268;
  const parts = [];

  const descLines = wrapText(proj.description, 65).slice(0, 6);
  const baseDelay = (idx * 0.25).toFixed(2);

  // Animated corner contribution mosaic
  for (let i = 0; i < 4; i++) {
    const fill = palette.levels[1 + ((i + idx) % 4)];
    parts.push(`<rect class="sq pr-sq" x="${532 + i * 16}" y="24" width="11" height="11" rx="2.5" fill="${fill}" style="animation-delay:${(Number(baseDelay) + i * 0.08).toFixed(2)}s"/>`);
  }

  parts.push(`<g class="pr-body" style="animation-delay:${baseDelay}s">`);
  parts.push(`  <rect x="28" y="22" width="14" height="14" rx="3" fill="${palette.levels[3]}"/>`);
  parts.push(`  <text x="52" y="34" font-size="16" font-weight="700" fill="${palette.text}">${escapeXml(proj.name)}</text>`);

  descLines.forEach((line, lIdx) => {
    parts.push(`  <text x="28" y="${66 + lIdx * 22}" font-size="12.5" fill="${palette.secondary}">${escapeXml(line)}</text>`);
  });

  // Footer row: language dot + tags
  const footY = 230;
  parts.push(`  <circle cx="34" cy="${footY - 4}" r="5.5" fill="${proj.languageColor || palette.levels[3]}"/>`);
  parts.push(`  <text x="48" y="${footY}" font-size="12.5" font-weight="700" fill="${palette.text}">${escapeXml(proj.language)}</text>`);

  let tagRight = 602;
  for (let t = proj.tags.length - 1; t >= 0; t--) {
    const tag = proj.tags[t];
    const tagW = Math.max(66, tag.length * 7.8 + 20);
    const tx = tagRight - tagW;
    parts.push(`  <rect x="${tx}" y="${footY - 17}" width="${tagW}" height="24" rx="5" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
    parts.push(`  <text x="${tx + tagW / 2}" y="${footY - 1}" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.levels[3]}">${escapeXml(tag)}</text>`);
    tagRight = tx - 8;
  }
  parts.push(`</g>`);

  const extraCss = `
    .pr-sq { animation: prSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .pr-body { animation: prFade 12s ease infinite both; }
    @keyframes prSq {
      0% { opacity: 0; transform: scale(0.2); }
      7% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes prFade {
      0% { opacity: 0; transform: translateY(6px); }
      8% { opacity: 1; transform: translateY(0); }
      84% { opacity: 1; transform: translateY(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const textPool = `${proj.name} ${descLines.join(' ')} ${proj.language} ${proj.tags.join(' ')}`;
  const fontCss = await buildFontCss(fontReg, fontBold, textPool);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${proj.name} Project Card`,
  });
}

// 8. LINK BUTTON CARD (300 x 96) — quarter width (23% in README)
async function renderLinkCard(link, idx, palette, mode, fontReg, fontBold) {
  const width = 300;
  const height = 96;
  const parts = [];
  const iconColor = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const iconSvg = getIconSvg(link.slug, iconColor, 26);
  const delay = (idx * 0.18).toFixed(2);

  parts.push(`<g class="lk-wrap" style="animation-delay:${delay}s">`);
  parts.push(`  <rect x="18" y="22" width="52" height="52" rx="10" fill="${palette.levels[0]}" stroke="${palette.border}"/>`);
  parts.push(`  <g transform="translate(31, 35)">${iconSvg}</g>`);
  parts.push(`  <text x="86" y="44" font-size="15" font-weight="700" fill="${palette.text}">${escapeXml(link.name)}</text>`);
  parts.push(`  <text x="86" y="65" font-size="11.5" fill="${palette.secondary}">${escapeXml(link.label)}</text>`);
  parts.push(`  <rect class="sq lk-sq" x="268" y="20" width="10" height="10" rx="2.5" fill="${palette.levels[3]}" style="animation-delay:${(idx * 0.18 + 0.1).toFixed(2)}s"/>`);
  parts.push(`</g>`);

  const extraCss = `
    .lk-wrap { animation: lkPop 12s ease infinite both; }
    .lk-sq { animation: lkSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes lkPop {
      0% { opacity: 0; transform: translateY(6px); }
      8% { opacity: 1; transform: translateY(0); }
      84% { opacity: 1; transform: translateY(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes lkSq {
      0% { opacity: 0; transform: scale(0.2); }
      8% { opacity: 1; transform: scale(1.2); }
      12% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, `${link.name} ${link.label}`);
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: `${link.name} Link Button`,
  });
}

// 9. FOOTER CARD (1280 x 104) — git push origin main + square bar + Everything up-to-date
async function renderFooter(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 104;
  const parts = [];

  parts.push(`<text class="ft-cmd" x="36" y="58" font-size="14.5" font-weight="700" fill="${palette.text}">$ git push origin main</text>`);

  const barCount = 34;
  const barX = 278;
  const barY = 42;
  const pitch = 21;
  const sqSize = 15;

  for (let i = 0; i < barCount; i++) {
    const x = barX + i * pitch;
    const delay = (0.35 + (i / barCount) * 1.6).toFixed(2);
    const fill = palette.levels[1 + Math.floor((i / barCount) * 3.5)];
    parts.push(`<rect x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${palette.levels[0]}"/>`);
    parts.push(`<rect class="sq ft-sq" x="${x}" y="${barY}" width="${sqSize}" height="${sqSize}" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`);
  }

  parts.push(`<text class="ft-done" x="1244" y="58" text-anchor="end" font-size="14" font-weight="700" fill="${palette.levels[3]}">Everything up-to-date</text>`);

  const extraCss = `
    .ft-cmd { animation: ftCmd 12s ease infinite both; }
    .ft-sq { animation: ftSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .ft-done { animation: ftDone 12s ease infinite both; }
    @keyframes ftCmd {
      0% { opacity: 0; }
      5% { opacity: 1; }
      84% { opacity: 1; }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes ftSq {
      0% { opacity: 0; transform: scale(0.2); }
      5% { opacity: 1; transform: scale(1.1); }
      9% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes ftDone {
      0%, 16% { opacity: 0; transform: translateX(8px); }
      22% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, '$ git push origin main Everything up-to-date');
  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    extraCss,
    body: parts.join('\n  '),
    title: 'Footer — git push origin main',
  });
}

function pictureTag(baseName, alt, widthAttr) {
  return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg">\n  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg">\n  <img src="profile/cards/${baseName}-dark.svg" alt="${escapeXml(alt)}" width="${widthAttr}">\n</picture>`;
}

function buildReadme(config) {
  const projects = config.projects.slice(0, 4);
  const links = config.links.slice(0, 4);

  const projLink = (i) =>
    `<a href="${escapeXml(projects[i].url)}">${pictureTag(`project-${i + 1}`, `${projects[i].name} project card`, '49%')}</a>`;

  const btnLink = (i) =>
    `<a href="${escapeXml(links[i].url)}">${pictureTag(`link-${i + 1}`, `${links[i].name} link button`, '23%')}</a>`;

  return `<div align="center">

${pictureTag('header', `${config.fullName} animated contribution-square portrait and name header`, '100%')}

${pictureTag('about', `${config.fullName} git log bio and timeline`, '100%')}

${pictureTag('milestones', `${config.fullName} education, technical focus and hackathon achievements`, '100%')}

${pictureTag('stack', `${config.fullName} tech stack tiles`, '100%')}

<p>
${pictureTag('stats', `${config.fullName} GitHub stats towers`, '49%')}
${pictureTag('languages', `${config.fullName} 100-square language breakdown`, '49%')}
</p>

${pictureTag('streak', `${config.fullName} annual contribution calendar and streak`, '100%')}

${pictureTag('projects-heading', 'Featured Projects heading', '100%')}

<p>
${projLink(0)}
${projLink(1)}
</p>

<p>
${projLink(2)}
${projLink(3)}
</p>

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

  const modes = ['light', 'dark'];
  const writes = [];

  for (const mode of modes) {
    const palette = config.colors[mode];
    const renderers = [
      ['header', renderHeader(config, palette, mode, portraitGrid, fontReg, fontBold)],
      ['about', renderAbout(config, palette, mode, fontReg, fontBold)],
      ['milestones', renderMilestones(config, palette, mode, fontReg, fontBold)],
      ['stack', renderStack(config, palette, mode, fontReg, fontBold)],
      ['stats', renderStats(config, data, palette, mode, fontReg, fontBold)],
      ['languages', renderLanguages(config, data, palette, mode, fontReg, fontBold)],
      ['streak', renderStreak(config, data, palette, mode, fontReg, fontBold)],
      ['projects-heading', renderProjectsHeading(config, palette, fontReg, fontBold)],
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
  console.log(`Rendered ${writes.length - 1} SVG cards (light & dark) and README.md (${data.isSample ? 'sample data' : 'live GitHub data'}).`);
}

main().catch((err) => {
  console.error('Render failed:', err);
  process.exit(1);
});
