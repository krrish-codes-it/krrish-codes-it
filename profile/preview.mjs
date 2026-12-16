import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');

function renderReadmeStack(mode, config) {
  const img = (name, width) =>
    `<img src="/profile/cards/${name}-${mode}.svg" alt="${name}" style="width:${width};display:inline-block;vertical-align:top;border-radius:8px;">`;

  return `
  <div class="readme-stack" style="display:flex;flex-direction:column;gap:12px;">
    ${img('header', '100%')}
    ${img('about', '100%')}
    ${img('milestones', '100%')}
    ${img('stack', '100%')}
    <div style="display:flex;justify-content:space-between;gap:2%;">
      ${img('stats', '49%')}
      ${img('languages', '49%')}
    </div>
    ${img('streak', '100%')}
    ${img('projects-heading', '100%')}
    <div style="display:flex;justify-content:space-between;gap:2%;">
      <a href="${config.projects[0].url}" target="_blank" style="width:49%;display:block;">${img('project-1', '100%')}</a>
      <a href="${config.projects[1].url}" target="_blank" style="width:49%;display:block;">${img('project-2', '100%')}</a>
    </div>
    <div style="display:flex;justify-content:space-between;gap:2%;">
      <a href="${config.projects[2].url}" target="_blank" style="width:49%;display:block;">${img('project-3', '100%')}</a>
      <a href="${config.projects[3].url}" target="_blank" style="width:49%;display:block;">${img('project-4', '100%')}</a>
    </div>
    <div style="display:flex;justify-content:space-between;gap:2.6%;">
      ${config.links.slice(0, 4).map((l, i) => `<a href="${l.url}" target="_blank" style="width:23%;display:block;">${img(`link-${i + 1}`, '100%')}</a>`).join('\n      ')}
    </div>
    ${img('footer', '100%')}
  </div>`;
}

function buildHtml(config, ghData) {
  const followers = ghData?.followers ?? 1;
  const reposCount = ghData?.stats?.repos ?? 11;

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${config.username} (${config.fullName}) · GitHub Profile Preview</title>
  <style>
    :root[data-theme="dark"] {
      --bg: #0d1117;
      --header-bg: #010409;
      --card-bg: #0d1117;
      --subtle-bg: #161b22;
      --border: #30363d;
      --text: #e6edf3;
      --muted: #8b949e;
      --accent: #ff5a5e;
      --btn-bg: #21262d;
    }
    :root[data-theme="light"] {
      --bg: #ffffff;
      --header-bg: #f6f8fa;
      --card-bg: #ffffff;
      --subtle-bg: #f6f8fa;
      --border: #d0d7de;
      --text: #1f2328;
      --muted: #656d76;
      --accent: #e1141a;
      --btn-bg: #f6f8fa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
    }
    .gh-topbar {
      background: var(--header-bg);
      border-bottom: 1px solid var(--border);
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .gh-brand { display: flex; align-items: center; gap: 12px; font-weight: 600; font-size: 15px; }
    .gh-nav { display: flex; gap: 20px; font-size: 13px; color: var(--muted); }
    .gh-nav span.active { color: var(--text); font-weight: 600; border-bottom: 2px solid var(--accent); padding-bottom: 4px; }
    .theme-btn {
      background: var(--btn-bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .layout {
      max-width: 1240px;
      margin: 28px auto;
      padding: 0 24px 64px;
      display: grid;
      grid-template-columns: 280px 1fr;
      gap: 28px;
      align-items: start;
    }
    @media (max-width: 980px) {
      .layout { grid-template-columns: 1fr; }
    }
    .sidebar { display: flex; flex-direction: column; gap: 14px; }
    .avatar-wrap { position: relative; width: 260px; height: 260px; }
    .avatar {
      width: 260px; height: 260px; border-radius: 50%;
      border: 2px solid var(--border); object-fit: cover; background: var(--subtle-bg);
    }
    .status-pill {
      margin-top: -10px;
      background: var(--subtle-bg);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 6px 12px;
      font-size: 12px;
      color: var(--muted);
      width: fit-content;
    }
    .name-h1 { font-size: 24px; font-weight: 700; margin: 4px 0 0; }
    .handle-h2 { font-size: 18px; font-weight: 300; color: var(--muted); margin: 0; }
    .bio { font-size: 14px; line-height: 1.5; margin: 4px 0; }
    .meta-list { display: flex; flex-direction: column; gap: 7px; font-size: 13px; color: var(--muted); }
    .meta-list strong { color: var(--text); }
    .side-box {
      border-top: 1px solid var(--border);
      padding-top: 12px;
      font-size: 12.5px;
    }
    .side-box h3 { font-size: 13px; margin: 0 0 8px; }
    .pill {
      display: inline-block;
      border: 1px solid var(--border);
      background: var(--subtle-bg);
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11.5px;
      margin: 2px 4px 2px 0;
    }
    .readme-box {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--card-bg);
      padding: 20px;
    }
    .readme-header {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
    }
    .mode-panel { display: none; }
    html[data-theme="dark"] .mode-dark { display: block; }
    html[data-theme="light"] .mode-light { display: block; }
    .pins-grid {
      margin-top: 24px;
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
    }
    .pin-card {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
      background: var(--card-bg);
    }
    .pin-card a { color: var(--accent); font-weight: 600; text-decoration: none; font-size: 14px; }
    .pin-card p { margin: 6px 0 10px; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
  </style>
</head>
<body>
  <header class="gh-topbar">
    <div class="gh-brand">
      <svg height="24" viewBox="0 0 16 16" width="24" fill="currentColor"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>
      <span>${config.username}</span>
    </div>
    <nav class="gh-nav">
      <span class="active">Overview</span>
      <span>Repositories (${reposCount})</span>
      <span>Projects</span>
      <span>Stars</span>
    </nav>
    <button class="theme-btn" id="toggleTheme" type="button">Switch to Light Mode</button>
  </header>

  <main class="layout">
    <aside class="sidebar">
      <div class="avatar-wrap">
        <img class="avatar" src="https://github.com/${config.username}.png" onerror="this.onerror=null;this.src='/profile/avatar.jpg'" alt="${config.fullName} GitHub Avatar">
      </div>
      <div class="status-pill">🚀 Building 1NE FLEET &amp; AI Systems</div>
      <div>
        <h1 class="name-h1">${config.fullName}</h1>
        <p class="handle-h2">${config.username}</p>
      </div>
      <p class="bio">${config.role} · ${config.tagline}</p>
      <div class="meta-list">
        <div>👥 <strong>${followers}</strong> follower · NST / Rishihood</div>
        <div>🎓 Newton School of Technology</div>
        <div>🏛️ Rishihood University</div>
        <div>📍 ${config.location}</div>
        <div>✉️ krrishska@gmail.com</div>
      </div>
      <div class="side-box">
        <h3>Highlights</h3>
        <span class="pill">🏆 Zerodha Quizathon 2nd (₹9,100)</span>
        <span class="pill">⚡ SIH26187 · SIH26032 · SIH26003</span>
        <span class="pill">🚗 1NE FLEET Builder</span>
        <span class="pill">🧭 DocDrift Team Lead (BIG 4)</span>
      </div>
    </aside>

    <section>
      <div class="readme-box">
        <div class="readme-header">
          <span>${config.username} / README.md</span>
          <span>12s CSS Square Loop · Animated SVG Cards</span>
        </div>
        <div class="mode-panel mode-dark">${renderReadmeStack('dark', config)}</div>
        <div class="mode-panel mode-light">${renderReadmeStack('light', config)}</div>
      </div>

      <div class="pins-grid">
        ${config.projects.map((p) => `
          <div class="pin-card">
            <a href="${p.url}" target="_blank">${p.name}</a>
            <p>${p.description}</p>
            <span style="font-size:12px;color:var(--muted);">● ${p.language} · ${p.tags.join(' · ')}</span>
          </div>
        `).join('')}
      </div>
    </section>
  </main>

  <script>
    const btn = document.getElementById('toggleTheme');
    btn.addEventListener('click', () => {
      const root = document.documentElement;
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      btn.textContent = next === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
    });
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/') {
      const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
      let ghData = null;
      try {
        ghData = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
      } catch {
        ghData = null;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildHtml(config, ghData));
      return;
    }

    if (reqPath === '/profile/avatar.jpg') {
      const data = await fs.readFile(path.join(__dirname, 'avatar.jpg'));
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      res.end(data);
      return;
    }

    if (reqPath.startsWith('/profile/cards/') && reqPath.endsWith('.svg')) {
      const safeFile = path.basename(reqPath);
      const svgPath = path.join(ROOT, 'profile', 'cards', safeFile);
      const data = await fs.readFile(svgPath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(data);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
});

const port = Number(process.env.PORT || 4321);
server.listen(port, '127.0.0.1', () => {
  console.log(`GitHub Profile UI preview running at http://127.0.0.1:${port}`);
});
