import fs from 'node:fs/promises';
import path from 'node:path';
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
    stats: { commits: 46, prs: 7, issues: 0, stars: 0, repos: 11 },
    calendar: {
      totalContributions: total,
      weeks,
      streaks: {
        current: { length: 0, start: null, end: null },
        longest: { length: 3, start: '2026-11-28', end: '2026-11-30' },
      },
    },
    languages: [
      { name: 'JavaScript', color: '#F1E05A', percent: 38.0 },
      { name: 'TypeScript', color: '#3178C6', percent: 28.0 },
      { name: 'Python', color: '#3572A5', percent: 20.0 },
      { name: 'HTML', color: '#E34C26', percent: 14.0 },
    ],
  };
}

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

function getIconSvg(slug, color, size = 20) {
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

function formatDateRange(start, end) {
  if (!start || !end) return '—';
  const fmt = (s) => {
    const dt = new Date(`${s}T00:00:00Z`);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

async function buildFontCss(fontRegularBuf, fontBoldBuf, textSample) {
  const uniqueChars = [...new Set(`${textSample} 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-_()[]{}/+->•·@₹–—~|$:"'@#%*=!?\`^&⚡🏆🎓`)].join('');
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

function wrapSvg({ width, height, fontCss, extraCss = '', body, title, radius = 10 }) {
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
      }
    }
  </style>
  <g clip-path="url(#cardClip)">
    <defs><clipPath id="cardClip"><rect x="0" y="0" width="${width}" height="${height}" rx="${radius}"/></clipPath></defs>
    ${body}
  </g>
</svg>
`;
}

function macChrome(width, height, title, mode, borderCol) {
  const bg = mode === 'dark' ? '#0C0809' : '#FBF3EC';
  const titleBar = mode === 'dark' ? '#140C0D' : '#F3E5DE';
  const titleText = mode === 'dark' ? '#9C8481' : '#7A5E5A';
  return `
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${bg}" stroke="${borderCol}" stroke-width="1"/>
  <rect x="1" y="1" width="${width - 2}" height="34" fill="${titleBar}"/>
  <line x1="1" y1="35" x2="${width - 1}" y2="35" stroke="${borderCol}" stroke-width="1"/>
  <circle cx="20" cy="18" r="5.5" fill="#FF5F56"/>
  <circle cx="38" cy="18" r="5.5" fill="#FFBD2E"/>
  <circle cx="56" cy="18" r="5.5" fill="#27C93F"/>
  <text x="${width / 2}" y="22" text-anchor="middle" font-size="12" fill="${titleText}">${escapeXml(title)}</text>`;
}

// Sample avatar.jpg into a crisp crimson ASCII portrait (56 cols x 34 rows, aspect-compensated with fit: 'fill')
async function sampleAsciiPortrait(avatarPath) {
  const cols = 56;
  const rows = 34;
  const { data } = await sharp(avatarPath)
    .resize(cols, rows, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgb = (x, y) => {
    const idx = (y * cols + x) * 3;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };
  const lumAt = (x, y) => {
    const [r, g, b] = rgb(x, y);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };

  const isBg = Array.from({ length: rows }, () => Array(cols).fill(false));
  const queue = [];
  const isWallCandidate = (x, y) => {
    const [r, g, b] = rgb(x, y);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const isWall = lum >= 112 && (r - b) <= 46 && (r - g) <= 24;
    const isTopFrame = y <= 1 && x >= 17 && x <= 30 && lum < 95;
    return isWall || isTopFrame;
  };

  for (let x = 0; x < cols; x++) {
    if (isWallCandidate(x, 0)) { isBg[0][x] = true; queue.push([x, 0]); }
  }
  for (let y = 0; y < 29; y++) {
    if (!isBg[y][0] && isWallCandidate(0, y)) { isBg[y][0] = true; queue.push([0, y]); }
    if (!isBg[y][cols - 1] && isWallCandidate(cols - 1, y)) { isBg[y][cols - 1] = true; queue.push([cols - 1, y]); }
  }

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || isBg[ny][nx]) continue;
      if (ny >= 29 && lumAt(nx, ny) < 120) continue;
      if (isWallCandidate(nx, ny)) {
        isBg[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }

  const lines = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    const tones = [];
    for (let x = 0; x < cols; x++) {
      if (isBg[y][x] || (x <= 1 && y < 30)) {
        line += ' ';
        tones.push(0);
        continue;
      }
      const lum = lumAt(x, y);
      // Invert intensity slightly on dark mode vs light mode? Actually dense chars (@/#) for dark hair/eyes
      // and subtle dots/plus for skin highlights reads best on terminal ASCII!
      if (lum < 45) { line += '@'; tones.push(3); }
      else if (lum < 85) { line += '#'; tones.push(3); }
      else if (lum < 120) { line += '%'; tones.push(2); }
      else if (lum < 150) { line += '*'; tones.push(2); }
      else if (lum < 180) { line += '+'; tones.push(1); }
      else if (lum < 210) { line += ':'; tones.push(1); }
      else { line += '.'; tones.push(1); }
    }
    lines.push({ line, tones });
  }
  return lines;
}

// 1. HERO BANNER (1280 x 168)
async function renderHero(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 168;
  const gradStart = mode === 'dark' ? '#090405' : '#4A080C';
  const gradEnd = mode === 'dark' ? '#6D0D13' : '#9A0B10';
  const waveFill = mode === 'dark' ? '#0D090A' : '#FBF3EC';
  const titleFill = '#FBF3EC';
  const subFill = '#E7C5C2';
  const subtitle = `${config.education.degree} @ ${config.education.institute}, ${config.education.university}`;

  const body = `
    <defs>
      <linearGradient id="heroGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${gradStart}"/>
        <stop offset="55%" stop-color="#3B080B"/>
        <stop offset="100%" stop-color="${gradEnd}"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${width}" height="${height}" fill="url(#heroGrad)"/>
    <path d="M0,142 Q320,168 640,148 T1280,144 L1280,168 L0,168 Z" fill="${waveFill}" opacity="0.28"/>
    <text class="hero-t" x="640" y="84" text-anchor="middle" font-size="52" font-weight="700" letter-spacing="3" fill="${titleFill}">KRRISH RAJ</text>
    <text class="hero-s" x="640" y="122" text-anchor="middle" font-size="16" font-weight="400" fill="${subFill}">${escapeXml(subtitle)}</text>
  `;

  const extraCss = `
    .hero-t { animation: hPop 12s ease infinite both; }
    .hero-s { animation: hPop 12s ease infinite both; animation-delay: 0.2s; }
    @keyframes hPop {
      0% { opacity: 0.4; transform: translateY(4px); }
      10% { opacity: 1; transform: translateY(0); }
      88% { opacity: 1; transform: translateY(0); }
      96% { opacity: 0.4; }
      100% { opacity: 0.4; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, `KRRISH RAJ ${subtitle}`);
  return wrapSvg({ width, height, fontCss, extraCss, body, title: `${config.fullName} Hero Banner` });
}

// 2. SECTION BANNER (1280 x 56)
async function renderBanner(label, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 56;
  const gradEdge = mode === 'dark' ? '#130506' : '#5A0D12';
  const gradMid = mode === 'dark' ? '#520B10' : '#9A0B10';
  const body = `
    <defs>
      <linearGradient id="secGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${gradEdge}"/>
        <stop offset="50%" stop-color="${gradMid}"/>
        <stop offset="100%" stop-color="${gradEdge}"/>
      </linearGradient>
    </defs>
    <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" fill="url(#secGrad)" stroke="${palette.border}"/>
    <text x="640" y="34" text-anchor="middle" font-size="16" font-weight="700" letter-spacing="2" fill="#FBF3EC">${escapeXml(label)}</text>
  `;
  const fontCss = await buildFontCss(fontReg, fontBold, label);
  return wrapSvg({ width, height, fontCss, body, title: label, radius: 8 });
}

// 3. LEFT TERMINAL: ./portrait (630 x 456)
async function renderPortraitTerminal(config, palette, mode, asciiLines, fontReg, fontBold) {
  const width = 630;
  const height = 456;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [macChrome(width, height, `krrish@nst ~ $ ./portrait`, mode, borderCol)];

  const cBright = mode === 'dark' ? '#FF5A5E' : '#9A0B10';
  const cMid = mode === 'dark' ? '#C92027' : '#E1141A';
  const cSoft = mode === 'dark' ? '#6D1418' : '#E58880';

  const startY = 56;
  const lineH = 11.4;
  let charPool = `krrish@nst ~ $ ./portrait `;

  asciiLines.forEach((row, rIdx) => {
    const y = (startY + rIdx * lineH).toFixed(1);
    const delay = (rIdx * 0.04).toFixed(2);
    let xStart = 102;
    const charW = 7.6;
    const spans = [];
    for (let c = 0; c < row.line.length; c++) {
      const ch = row.line[c];
      if (ch === ' ') continue;
      const col = row.tones[c] === 3 ? cBright : row.tones[c] === 2 ? cMid : cSoft;
      spans.push(`<tspan x="${(xStart + c * charW).toFixed(1)}" fill="${col}">${escapeXml(ch)}</tspan>`);
    }
    if (spans.length > 0) {
      parts.push(`<text class="asc-row" y="${y}" font-size="11.5" font-weight="700" style="animation-delay:${delay}s">${spans.join('')}</text>`);
    }
    charPool += row.line;
  });

  const extraCss = `
    .asc-row { animation: ascScan 12s ease infinite both; }
    @keyframes ascScan {
      0% { opacity: 0; }
      8% { opacity: 1; }
      84% { opacity: 1; }
      92% { opacity: 0.15; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, charPool);
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} ASCII Portrait Terminal` });
}

// 4. RIGHT TERMINAL: neofetch (630 x 456)
async function renderNeofetchTerminal(config, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 456;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [macChrome(width, height, `krrish@nst ~ $ neofetch`, mode, borderCol)];

  const accent = mode === 'dark' ? '#FF4D52' : '#C91218';
  const promptCol = mode === 'dark' ? '#E1141A' : '#9A0B10';
  const textCol = palette.text;
  const mutedCol = palette.secondary;
  const pillBg = mode === 'dark' ? '#160D0E' : '#F3E5DE';

  parts.push(`<text x="28" y="68" font-size="13.5" font-weight="700" fill="${promptCol}">krrish@nst:~$ <tspan fill="${textCol}">neofetch</tspan></text>`);

  const rows = [
    ['Institute', 'Newton School of Technology (NST)'],
    ['University', 'Rishihood University · B.Tech CS & AI'],
    ['Location', 'Sonipat, Delhi NCR · India'],
    ['Focus', 'Full-Stack Web · AI/ML · Backend APIs'],
    ['Products', '1NE FLEET · QuickBuy 10M · KisanQueue · DocDrift'],
    ['Stack', 'JS · TS · React · Next.js · Python · FastAPI'],
    ['Awards', 'Zerodha Quizathon 2nd (₹9,100) · SIH Builder'],
    ['Status', '● Building solutions that make a difference'],
  ];

  let pool = `krrish@nst ~ $ neofetch krrish@nst:~$ neofetch ${config.education.philosophy} `;
  rows.forEach(([k, v], idx) => {
    const y = 104 + idx * 28;
    const delay = (0.15 + idx * 0.1).toFixed(2);
    parts.push(`<g class="nf-line" style="animation-delay:${delay}s">`);
    parts.push(`  <text x="28" y="${y}" font-size="13" font-weight="700" fill="${mutedCol}">${escapeXml(k.padEnd(10, ' '))}: <tspan font-weight="700" fill="${idx === 0 || idx === 6 ? accent : textCol}">${escapeXml(v)}</tspan></text>`);
    parts.push(`</g>`);
    pool += `${k}: ${v} `;
  });

  parts.push(`<text class="nf-line" x="28" y="344" font-size="13" font-weight="700" fill="${accent}" style="animation-delay:1.05s">“${escapeXml(config.education.philosophy)}”</text>`);

  // 5 neofetch color palette squares
  const swatches = mode === 'dark'
    ? ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FBF3EC']
    : ['#F1E2DD', '#F08A80', '#E1141A', '#9A0B10', '#1E0B0C'];
  swatches.forEach((col, i) => {
    parts.push(`<rect class="sq nf-sq" x="${28 + i * 34}" y="366" width="26" height="14" rx="4" fill="${col}" style="animation-delay:${(1.15 + i * 0.08).toFixed(2)}s"/>`);
  });

  // 3 bottom outline badges
  const badges = ['⚡ 1NE FLEET', '🏆 ZERODHA ₹9,100', '🎓 NST · RISHIIHOOD'.replace('II', 'I')];
  badges.forEach((b, i) => {
    const bx = 28 + i * 192;
    parts.push(`<g class="nf-line" style="animation-delay:${(1.35 + i * 0.1).toFixed(2)}s">`);
    parts.push(`  <rect x="${bx}" y="398" width="180" height="32" rx="7" fill="${pillBg}" stroke="${borderCol}"/>`);
    parts.push(`  <text x="${bx + 90}" y="418" text-anchor="middle" font-size="11.5" font-weight="700" fill="${textCol}">${escapeXml(b)}</text>`);
    parts.push(`</g>`);
    pool += `${b} `;
  });

  const extraCss = `
    .nf-line { animation: nfPop 12s ease infinite both; }
    .nf-sq { animation: nfSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes nfPop {
      0% { opacity: 0; transform: translateX(-6px); }
      8% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes nfSq {
      0% { opacity: 0; transform: scale(0.3); }
      8% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.3); }
      100% { opacity: 0; transform: scale(0.3); }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, pool);
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Neofetch Terminal` });
}

// 5. ARSENAL BADGES STRIP (1280 x 114)
async function renderArsenal(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 114;
  const tools = config.stack;
  const parts = [];
  const bg = mode === 'dark' ? '#140B0C' : '#F3E5DE';
  const iconCol = mode === 'dark' ? '#FF5A5E' : '#E1141A';

  let pool = '';
  const row1 = tools.slice(0, 9);
  const row2 = tools.slice(9);

  const renderRow = (items, y) => {
    const gap = 10;
    const widths = items.map((t) => Math.max(96, t.name.length * 8.2 + 46));
    const totalW = widths.reduce((a, b) => a + b, 0) + (items.length - 1) * gap;
    let x = (width - totalW) / 2;
    items.forEach((t, idx) => {
      const w = widths[idx];
      const delay = ((y > 50 ? 0.45 : 0) + idx * 0.08).toFixed(2);
      parts.push(`<g class="ars-badge" style="animation-delay:${delay}s">`);
      parts.push(`  <rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="36" rx="5" fill="${bg}" stroke="${palette.border}"/>`);
      parts.push(`  <g transform="translate(${(x + 12).toFixed(1)}, ${y + 9})">${getIconSvg(t.slug, iconCol, 18)}</g>`);
      parts.push(`  <text x="${(x + 38).toFixed(1)}" y="${y + 22}" font-size="11.5" font-weight="700" fill="${palette.text}">${escapeXml(t.name.toUpperCase())}</text>`);
      parts.push(`</g>`);
      pool += `${t.name.toUpperCase()} `;
      x += w + gap;
    });
  };

  renderRow(row1, 14);
  renderRow(row2, 62);

  const extraCss = `
    .ars-badge { animation: arsPop 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    @keyframes arsPop {
      0% { opacity: 0; transform: translateY(6px); }
      7% { opacity: 1; transform: translateY(0); }
      84% { opacity: 1; transform: translateY(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const fontCss = await buildFontCss(fontReg, fontBold, pool);
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: 'Tech Arsenal Badges' });
}

// 6. THE BUILDER TERMINAL (1280 x 264)
async function renderBuilderTerminal(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 264;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const accent = mode === 'dark' ? '#FF4D52' : '#C91218';
  const parts = [macChrome(width, height, `krrish@nst: ~/builder (zsh)`, mode, borderCol)];

  const lines = [
    { y: 66, text: 'krrish@nst:~/builder $ cat profile.md --verbose', color: accent, bold: true },
    { y: 94, text: 'First-year B.Tech CS & AI student at Newton School of Technology (NST), Rishihood University.', color: palette.text, bold: true },
    { y: 118, text: 'Learning by building real systems across AI, backend APIs, full-stack web apps & campus mobility —', color: palette.secondary, bold: false },
    { y: 140, text: 'from 1NE FLEET (Capacitor 8 + Convex Cloud) to KisanQueue (SIH26032) and DocDrift (Team Lead @ BIG 4).', color: palette.secondary, bold: false },
  ];

  lines.forEach((l, i) => {
    parts.push(`<text class="bld-line" x="32" y="${l.y}" font-size="13.5" font-weight="${l.bold ? 700 : 400}" fill="${l.color}" style="animation-delay:${(i * 0.12).toFixed(2)}s">${escapeXml(l.text)}</text>`);
  });

  parts.push(`<line x1="32" y1="162" x2="1248" y2="162" stroke="${borderCol}" stroke-dasharray="4 4"/>`);

  const visionLines = [
    { y: 190, text: 'krrish@nst:~/vision $ cat vision.md', color: accent, bold: true },
    { y: 216, text: 'Combining computer science fundamentals, artificial intelligence, and product thinking to solve real problems.', color: palette.text, bold: false },
    { y: 240, text: `“${config.education.quote}”`, color: accent, bold: true },
  ];

  visionLines.forEach((l, i) => {
    parts.push(`<text class="bld-line" x="32" y="${l.y}" font-size="13.5" font-weight="${l.bold ? 700 : 400}" fill="${l.color}" style="animation-delay:${(0.55 + i * 0.12).toFixed(2)}s">${escapeXml(l.text)}</text>`);
  });

  const extraCss = `
    .bld-line { animation: bldFade 12s ease infinite both; }
    @keyframes bldFade {
      0% { opacity: 0; transform: translateX(-6px); }
      8% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const pool = [...lines, ...visionLines].map((l) => l.text).join(' ') + ' krrish@nst: ~/builder (zsh)';
  const fontCss = await buildFontCss(fontReg, fontBold, pool);
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: 'The Builder Profile Terminal' });
}

// 7. EDUCATION & ACHIEVEMENTS TERMINAL (1280 x 284)
async function renderEducationTerminal(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 284;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const accent = mode === 'dark' ? '#FF4D52' : '#C91218';
  const parts = [macChrome(width, height, `krrish@nst: ~/education (zsh)`, mode, borderCol)];

  parts.push(`<text class="ed-line" x="32" y="66" font-size="13.5" font-weight="700" fill="${accent}">krrish@nst:~/education $ cat degree-information.md --verbose</text>`);
  parts.push(`<text class="ed-line" x="32" y="96" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.12s">Degree     : <tspan font-weight="700" fill="${palette.text}">${escapeXml(config.education.degree)}</tspan></text>`);
  parts.push(`<text class="ed-line" x="32" y="122" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.22s">Campus     : <tspan font-weight="700" fill="${accent}">${escapeXml(config.education.institute)}</tspan>, <tspan fill="${palette.text}">${escapeXml(config.education.university)}</tspan></text>`);
  parts.push(`<text class="ed-line" x="780" y="122" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.28s">Status : <tspan font-weight="700" fill="${palette.text}">${escapeXml(config.education.status)}</tspan></text>`);

  parts.push(`<line x1="32" y1="146" x2="1248" y2="146" stroke="${borderCol}" stroke-dasharray="4 4"/>`);

  parts.push(`<text class="ed-line" x="32" y="174" font-size="13.5" font-weight="700" fill="${accent}" style="animation-delay:0.4s">krrish@nst:~/awards $ cat hackathons.log</text>`);
  parts.push(`<text class="ed-line" x="32" y="202" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.5s">Zerodha Varsity Quizathon : <tspan font-weight="700" fill="${palette.text}">2nd Prize (₹9,100 prize money)</tspan> · Financial &amp; analytical challenge</text>`);
  parts.push(`<text class="ed-line" x="32" y="228" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.6s">SIH26187 (MHA) : <tspan fill="${palette.text}">Border Surveillance CCTV</tspan>   |   SIH26032 (Consumer Affairs) : <tspan fill="${palette.text}">Farmer Procurement (KisanQueue)</tspan></text>`);
  parts.push(`<text class="ed-line" x="32" y="254" font-size="13.5" fill="${palette.secondary}" style="animation-delay:0.7s">SIH26003 (DoNER) : <tspan fill="${palette.text}">Dementia-focused cognitive games &amp; memory assistance</tspan></text>`);

  const extraCss = `
    .ed-line { animation: edFade 12s ease infinite both; }
    @keyframes edFade {
      0% { opacity: 0; transform: translateX(-6px); }
      8% { opacity: 1; transform: translateX(0); }
      84% { opacity: 1; transform: translateX(0); }
      92% { opacity: 0; }
      100% { opacity: 0; }
    }
  `;

  const pool = `krrish@nst: ~/education (zsh) cat degree-information.md --verbose ${config.education.degree} ${config.education.institute} ${config.education.university} ${config.education.status} cat hackathons.log Zerodha Varsity Quizathon 2nd Prize (₹9,100 prize money) SIH26187 SIH26032 SIH26003 Border Surveillance Farmer Procurement Dementia`;
  const fontCss = await buildFontCss(fontReg, fontBold, pool);
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: 'Education & Hackathons Terminal' });
}

// 8. STATS CARD (630 x 360) — public contributions only
async function renderStats(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${palette.card}" stroke="${borderCol}"/>`,
    `<text x="32" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">PUBLIC GITHUB STATS</text>`,
    data.isSample
      ? `<text x="598" y="40" text-anchor="end" font-size="11.5" fill="${palette.secondary}">Sample data</text>`
      : `<text x="598" y="40" text-anchor="end" font-size="12" fill="${palette.secondary}">@${escapeXml(config.username)}</text>`,
  ];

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
    parts.push(`<text class="num-pop" x="${cx + blockW / 2}" y="${topY - 8}" text-anchor="middle" font-size="16" font-weight="700" fill="${palette.text}" style="animation-delay:${numDelay}s">${val}</text>`);
    parts.push(`<text x="${cx + blockW / 2}" y="${baseY + 22}" text-anchor="middle" font-size="12" fill="${palette.secondary}">${m.label}</text>`);
    textPool += `${val} ${m.label} `;
  });

  parts.push(`<line x1="32" y1="316" x2="598" y2="316" stroke="${borderCol}" stroke-width="1"/>`);
  parts.push(`<text x="32" y="340" font-size="12" fill="${palette.secondary}">Public repos only · Followers: <tspan font-weight="700" fill="${palette.text}">${data.followers}</tspan></text>`);
  textPool += `${data.followers} @${config.username}`;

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
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Public GitHub Stats` });
}

// 9. LANGUAGES CARD (630 x 360) — public repositories only
async function renderLanguages(config, data, palette, mode, fontReg, fontBold) {
  const width = 630;
  const height = 360;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${palette.card}" stroke="${borderCol}"/>`,
    `<text x="32" y="40" font-size="13" font-weight="700" fill="${palette.secondary}">PUBLIC LANGUAGES (100 SQUARES)</text>`,
  ];
  if (data.isSample) {
    parts.push(`<text x="598" y="40" text-anchor="end" font-size="11.5" fill="${palette.secondary}">Sample data</text>`);
  }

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
    ? ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#C97B78', '#A98F8B']
    : ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#7A5E5A', '#C89E99'];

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
    const y = 78 + idx * 38;
    const fill = langShades[idx % langShades.length];
    const pctStr = `${l.percent.toFixed(1)}%`;
    const delay = (0.25 + idx * 0.18).toFixed(2);
    parts.push(`<g class="leg-row" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="324" y="${y - 12}" width="15" height="15" rx="3.5" fill="${fill}"/>`);
    parts.push(`  <text x="350" y="${y}" font-size="14" font-weight="700" fill="${palette.text}">${escapeXml(l.name)}</text>`);
    parts.push(`  <text x="596" y="${y}" text-anchor="end" font-size="13.5" fill="${palette.secondary}">${pctStr}</text>`);
    parts.push(`</g>`);
    textPool += `${l.name} ${pctStr} `;
  });

  parts.push(`<text x="324" y="324" font-size="11.5" fill="${palette.secondary}">1 square = 1% of public repo code</text>`);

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
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Public Languages` });
}

// 10. STREAK CARD (1280 x 268)
async function renderStreak(config, data, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 268;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${palette.card}" stroke="${borderCol}"/>`,
    `<text x="36" y="38" font-size="13" font-weight="700" fill="${palette.secondary}">CONTRIBUTION STREAK · YEAR IN SQUARES</text>`,
  ];
  if (data.isSample) {
    parts.push(`<text x="1244" y="38" text-anchor="end" font-size="11.5" fill="${palette.secondary}">Sample data</text>`);
  }

  const cal = data.calendar;
  const longest = cal.streaks.longest;
  const current = cal.streaks.current;
  const weeks = cal.weeks.slice(-53);
  const streakBright = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const streakGlow = mode === 'dark' ? '#FFE1E0' : '#9A0B10';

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

  parts.push(`<text x="36" y="204" font-size="11.5" fill="${palette.secondary}">Less</text>`);
  palette.levels.forEach((col, i) => parts.push(`<rect x="${74 + i * 16}" y="193" width="12" height="12" rx="2.5" fill="${col}"/>`));
  parts.push(`<text x="160" y="204" font-size="11.5" fill="${palette.secondary}">More · Longest streak highlights day by day</text>`);

  const panelX = 892;
  const boxes = [
    { label: 'Public Contributions', val: `${cal.totalContributions}`, sub: 'Past 12 months', accent: false },
    { label: 'Current Streak', val: `${current.length} days`, sub: formatDateRange(current.start, current.end), accent: false },
    { label: 'Longest Streak', val: `${longest.length} days`, sub: formatDateRange(longest.start, longest.end), accent: true },
  ];

  let textPool = 'CONTRIBUTION STREAK · YEAR IN SQUARES Sample data Less More · Longest streak highlights day by day ';
  boxes.forEach((b, i) => {
    const by = 58 + i * 62;
    const delay = (0.4 + i * 0.25).toFixed(2);
    parts.push(`<g class="stat-box" style="animation-delay:${delay}s">`);
    parts.push(`  <rect x="${panelX}" y="${by}" width="352" height="52" rx="8" fill="${palette.levels[0]}" stroke="${b.accent ? palette.levels[3] : borderCol}" stroke-width="${b.accent ? 1.5 : 1}"/>`);
    parts.push(`  <text x="${panelX + 16}" y="${by + 22}" font-size="12" fill="${palette.secondary}">${b.label}</text>`);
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
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${config.fullName} Contribution Streak` });
}

// 11. LINK BUTTONS (300 x 96) & FOOTER (1280 x 104)
async function renderLinkCard(link, idx, palette, mode, fontReg, fontBold) {
  const width = 300;
  const height = 96;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const iconColor = mode === 'dark' ? '#FF5A5E' : '#E1141A';
  const delay = (idx * 0.18).toFixed(2);
  const parts = [
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${palette.card}" stroke="${borderCol}"/>`,
    `<g class="lk-wrap" style="animation-delay:${delay}s">`,
    `  <rect x="18" y="22" width="52" height="52" rx="10" fill="${palette.levels[0]}" stroke="${borderCol}"/>`,
    `  <g transform="translate(31, 35)">${getIconSvg(link.slug, iconColor, 26)}</g>`,
    `  <text x="86" y="44" font-size="15" font-weight="700" fill="${palette.text}">${escapeXml(link.name)}</text>`,
    `  <text x="86" y="65" font-size="11.5" fill="${palette.secondary}">${escapeXml(link.label)}</text>`,
    `  <rect class="sq lk-sq" x="268" y="20" width="10" height="10" rx="2.5" fill="${palette.levels[3]}" style="animation-delay:${(idx * 0.18 + 0.1).toFixed(2)}s"/>`,
    `</g>`,
  ];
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
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: `${link.name} Button` });
}

async function renderFooter(config, palette, mode, fontReg, fontBold) {
  const width = 1280;
  const height = 104;
  const borderCol = mode === 'dark' ? '#4C1A1E' : palette.border;
  const parts = [
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${palette.card}" stroke="${borderCol}"/>`,
    `<text class="ft-cmd" x="36" y="58" font-size="14.5" font-weight="700" fill="${palette.text}">$ git push origin main</text>`,
  ];

  const barCount = 34;
  for (let i = 0; i < barCount; i++) {
    const x = 278 + i * 21;
    const delay = (0.35 + (i / barCount) * 1.6).toFixed(2);
    const fill = palette.levels[1 + Math.floor((i / barCount) * 3.5)];
    parts.push(`<rect x="${x}" y="42" width="15" height="15" rx="3" fill="${palette.levels[0]}"/>`);
    parts.push(`<rect class="sq ft-sq" x="${x}" y="42" width="15" height="15" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`);
  }

  parts.push(`<text class="ft-done" x="1244" y="58" text-anchor="end" font-size="14" font-weight="700" fill="${palette.levels[3]}">Everything up-to-date</text>`);
  const extraCss = `
    .ft-cmd { animation: ftCmd 12s ease infinite both; }
    .ft-sq { animation: ftSq 12s cubic-bezier(0.22,1,0.36,1) infinite both; }
    .ft-done { animation: ftDone 12s ease infinite both; }
    @keyframes ftCmd { 0% { opacity: 0; } 5% { opacity: 1; } 84% { opacity: 1; } 92% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes ftSq {
      0% { opacity: 0; transform: scale(0.2); }
      5% { opacity: 1; transform: scale(1.1); }
      9% { opacity: 1; transform: scale(1); }
      84% { opacity: 1; transform: scale(1); }
      92% { opacity: 0; transform: scale(0.2); }
      100% { opacity: 0; transform: scale(0.2); }
    }
    @keyframes ftDone { 0%, 16% { opacity: 0; transform: translateX(8px); } 22% { opacity: 1; transform: translateX(0); } 84% { opacity: 1; transform: translateX(0); } 92% { opacity: 0; } 100% { opacity: 0; } }
  `;
  const fontCss = await buildFontCss(fontReg, fontBold, '$ git push origin main Everything up-to-date');
  return wrapSvg({ width, height, fontCss, extraCss, body: parts.join('\n  '), title: 'Footer — git push origin main' });
}

function pictureTag(baseName, alt, widthAttr) {
  return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg">\n  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg">\n  <img src="profile/cards/${baseName}-dark.svg" alt="${escapeXml(alt)}" width="${widthAttr}">\n</picture>`;
}

function buildReadme(config) {
  const privRows = config.privateProjects
    .map((p) => `| ${p.num} | **${p.name}** — ${p.summary} | \`${p.repoLabel}\` | ${p.highlight} |`)
    .join('\n');

  const pubRows = config.publicProjects
    .map((p) => `| ${p.num} | **${p.name}** — ${p.summary} | [${p.repo}](${p.url}) | ${p.stack} |`)
    .join('\n');

  const linkRow = config.links
    .slice(0, 4)
    .map((l, i) => `<a href="${escapeXml(l.url)}">${pictureTag(`link-${i + 1}`, `${l.name} link button`, '23%')}</a>`)
    .join('\n');

  return `<div align="center">

${pictureTag('hero', `${config.fullName} — B.Tech CS & AI @ Newton School of Technology, Rishihood University`, '100%')}

<p>
${pictureTag('portrait', `${config.fullName} terminal ASCII portrait`, '49%')}
${pictureTag('neofetch', `${config.fullName} neofetch profile terminal`, '49%')}
</p>

${pictureTag('banner-built', "WHAT I'VE BUILT", '100%')}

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

${pictureTag('banner-arsenal', 'ARSENAL', '100%')}

${pictureTag('arsenal', `${config.fullName} tech stack arsenal`, '100%')}

${pictureTag('banner-builder', 'THE BUILDER', '100%')}

${pictureTag('builder', `${config.fullName} builder profile & vision terminal`, '100%')}

${pictureTag('banner-education', 'EDUCATION & HACKATHONS', '100%')}

${pictureTag('education', `${config.fullName} education & hackathon achievements terminal`, '100%')}

${pictureTag('banner-stats', 'GITHUB STATS', '100%')}

<p>
${pictureTag('stats', `${config.fullName} public GitHub stats`, '49%')}
${pictureTag('languages', `${config.fullName} public repository languages`, '49%')}
</p>

${pictureTag('streak', `${config.fullName} contribution calendar and streak`, '100%')}

<p>
${linkRow}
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

  const [fontReg, fontBold, asciiLines] = await Promise.all([
    fs.readFile(FONT_REGULAR_PATH),
    fs.readFile(FONT_BOLD_PATH),
    sampleAsciiPortrait(path.join(ROOT, config.avatar)),
  ]);

  // Clean previous SVG files so no stale cards linger
  await fs.mkdir(CARDS_DIR, { recursive: true });
  const existing = await fs.readdir(CARDS_DIR);
  await Promise.all(existing.filter((f) => f.endsWith('.svg')).map((f) => fs.unlink(path.join(CARDS_DIR, f))));

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const palette = config.colors[mode];
    const tasks = [
      ['hero', renderHero(config, palette, mode, fontReg, fontBold)],
      ['portrait', renderPortraitTerminal(config, palette, mode, asciiLines, fontReg, fontBold)],
      ['neofetch', renderNeofetchTerminal(config, palette, mode, fontReg, fontBold)],
      ['banner-built', renderBanner("WHAT I'VE BUILT", palette, mode, fontReg, fontBold)],
      ['banner-arsenal', renderBanner('ARSENAL', palette, mode, fontReg, fontBold)],
      ['arsenal', renderArsenal(config, palette, mode, fontReg, fontBold)],
      ['banner-builder', renderBanner('THE BUILDER', palette, mode, fontReg, fontBold)],
      ['builder', renderBuilderTerminal(config, palette, mode, fontReg, fontBold)],
      ['banner-education', renderBanner('EDUCATION & HACKATHONS', palette, mode, fontReg, fontBold)],
      ['education', renderEducationTerminal(config, palette, mode, fontReg, fontBold)],
      ['banner-stats', renderBanner('GITHUB STATS', palette, mode, fontReg, fontBold)],
      ['stats', renderStats(config, data, palette, mode, fontReg, fontBold)],
      ['languages', renderLanguages(config, data, palette, mode, fontReg, fontBold)],
      ['streak', renderStreak(config, data, palette, mode, fontReg, fontBold)],
      ['footer', renderFooter(config, palette, mode, fontReg, fontBold)],
      ...config.links.slice(0, 4).map((l, i) => [`link-${i + 1}`, renderLinkCard(l, i, palette, mode, fontReg, fontBold)]),
    ];

    const resolved = await Promise.all(tasks.map(async ([name, p]) => [name, await p]));
    for (const [name, svg] of resolved) {
      writes.push(fs.writeFile(path.join(CARDS_DIR, `${name}-${mode}.svg`), svg));
    }
  }

  writes.push(fs.writeFile(path.join(ROOT, 'README.md'), buildReadme(config)));
  await Promise.all(writes);
  console.log(`Rendered ${writes.length - 1} SVG cards (light & dark) and README.md (${data.isSample ? 'sample data' : 'live public GitHub data'}).`);
}

main().catch((err) => {
  console.error('Render failed:', err);
  process.exit(1);
});
