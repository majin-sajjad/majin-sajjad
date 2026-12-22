#!/usr/bin/env node
/**
 * Zero-dependency GitHub-accurate local preview server for majin-sajjad/majin-sajjad.
 * Renders README.md inside an authentic 896px GitHub Dark/Light profile frame with
 * live <picture> dark/light theme switching and SVG compatibility audit status.
 */

import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { auditRepo } from "./verify-svgs.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const args = process.argv.slice(2);
let port = 3030;
let label = "main";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--port" && args[i + 1]) port = Number(args[++i]);
  if (args[i] === "--label" && args[i + 1]) label = args[++i];
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

/**
 * Lightweight GitHub-flavored Markdown -> HTML pass for Profile READMEs
 * (preserves raw HTML blocks like <picture>, <div align="center">, <table>, <a>, <img>, <details>
 * and renders headings, links, bold/code/images, horizontal rules, and paragraphs).
 */
function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inCode = false;
  let codeBuf = [];

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const t = line.trim();
    if (!t) {
      out.push("");
      continue;
    }
    if (/^<\/?(div|p|picture|source|img|a|table|thead|tbody|tr|th|td|details|summary|br|hr|h[1-6]|sub|sup|span|strong|em|code|pre|kbd|section|figure|figcaption|ul|ol|li|!--)/i.test(t)) {
      out.push(line);
      continue;
    }
    if (/^---+$/.test(t)) {
      out.push("<hr />");
      continue;
    }
    const hm = line.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      const lvl = hm[1].length;
      out.push(`<h${lvl}>${inlineMd(hm[2])}</h${lvl}>`);
      continue;
    }
    if (/^[-*]\s+/.test(t)) {
      out.push(`<li>${inlineMd(t.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    out.push(`<p>${inlineMd(line)}</p>`);
  }
  return out.join("\n");
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMd(s) {
  return s
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2" />')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function buildHtml(theme = "dark") {
  const readmeRaw = existsSync(join(ROOT, "README.md"))
    ? readFileSync(join(ROOT, "README.md"), "utf8")
    : "# README.md missing";
  let summary = "Telemetry unavailable";
  try {
    const { year, totals } = JSON.parse(readFileSync(join(ROOT, "data/stats.json"), "utf8"));
    summary = `${year}: ${totals.year.toLocaleString("en-US")} · 12M: ${totals.rolling12m.toLocaleString("en-US")}`;
  } catch {
    // The preview still works while the snapshot is being refreshed.
  }
  const audit = auditRepo(ROOT);
  let body = renderMarkdown(readmeRaw);
  // Bust SVG cache so live edits refresh immediately
  const ts = Date.now();
  body = body.replace(/(src|srcset)="(\.?\/?assets\/[^"?]+)"/g, `$1="$2?t=${ts}"`);

  return `<!doctype html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>majin-sajjad — GitHub Profile Preview (${escapeHtml(label)})</title>
<style>
  :root {
    --gh-bg: #0d1117;
    --gh-canvas-subtle: #161b22;
    --gh-border: #30363d;
    --gh-border-muted: #21262d;
    --gh-fg: #e6edf3;
    --gh-fg-muted: #8b949e;
    --gh-accent: #58a6ff;
    --gh-btn-bg: #21262d;
    --gh-btn-border: #363b42;
  }
  html[data-theme="light"] {
    --gh-bg: #ffffff;
    --gh-canvas-subtle: #f6f8fa;
    --gh-border: #d0d7de;
    --gh-border-muted: #d8dee4;
    --gh-fg: #1f2328;
    --gh-fg-muted: #656d76;
    --gh-accent: #0969da;
    --gh-btn-bg: #f6f8fa;
    --gh-btn-border: #d0d7de;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--gh-bg);
    color: var(--gh-fg);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 24px;
    background: var(--gh-canvas-subtle);
    border-bottom: 1px solid var(--gh-border);
    font-size: 13px;
  }
  .topbar-left { display: flex; align-items: center; gap: 12px; }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--gh-border);
    background: var(--gh-bg);
    font-size: 12px;
    font-weight: 600;
  }
  .pill.ok { color: #3fb950; border-color: rgba(63, 185, 80, 0.4); }
  .pill.err { color: #f85149; border-color: rgba(248, 81, 73, 0.5); }
  .theme-btn {
    cursor: pointer;
    padding: 5px 12px;
    border-radius: 6px;
    border: 1px solid var(--gh-btn-border);
    background: var(--gh-btn-bg);
    color: var(--gh-fg);
    font-size: 12px;
    font-weight: 600;
  }
  .gh-layout {
    max-width: 1280px;
    margin: 28px auto 64px;
    padding: 0 24px;
    display: grid;
    grid-template-columns: 296px minmax(0, 896px);
    gap: 28px;
    align-items: start;
  }
  @media (max-width: 980px) {
    .gh-layout { grid-template-columns: 1fr; }
    .gh-sidebar { display: none; }
  }
  @media (max-width: 760px) {
    .topbar, .topbar-left { flex-wrap: wrap; gap: 8px; }
    .topbar { padding: 10px 16px; }
    .topbar-left > span:last-child { display: none; }
  }
  .gh-sidebar {
    position: sticky;
    top: 72px;
  }
  .avatar {
    width: 260px;
    height: 260px;
    border-radius: 50%;
    border: 1px solid var(--gh-border);
    background: radial-gradient(circle at 35% 30%, #2b3446, #0d1117 75%);
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 56px;
    font-weight: 700;
    color: #e6edf3;
    letter-spacing: -0.04em;
    margin-bottom: 16px;
  }
  .gh-name { font-size: 24px; font-weight: 600; margin: 0; line-height: 1.25; }
  .gh-readme-box {
    border: 1px solid var(--gh-border);
    border-radius: 6px;
    background: var(--gh-bg);
    overflow: hidden;
  }
  .gh-readme-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    font-size: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--gh-fg-muted);
    border-bottom: 1px solid var(--gh-border-muted);
  }
  .markdown-body {
    padding: 24px;
    max-width: 896px;
    word-wrap: break-word;
  }
  .markdown-body img { display: block; max-width: 100%; height: auto; }
  .markdown-body picture { display: block; margin-bottom: 12px; }
  @media (max-width: 760px) {
    .gh-layout { grid-template-columns: minmax(0, 1fr); padding: 0 8px; margin-top: 12px; }
    .markdown-body { padding: 10px; }
    .gh-readme-head { padding: 10px; }
    .gh-readme-head span:last-child { display: none; }
  }
  .markdown-body a { color: var(--gh-accent); text-decoration: none; }
  .markdown-body a:hover { text-decoration: underline; }
  .markdown-body hr { height: 1px; border: 0; background: var(--gh-border-muted); margin: 20px 0; }
  .markdown-body table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  .markdown-body td, .markdown-body th { padding: 6px 10px; border: 1px solid var(--gh-border-muted); }
  .markdown-body table[border="0"] td,
  .markdown-body table[border="0"] th,
  .markdown-body .no-border td { border: 0; }
  .markdown-body pre {
    padding: 14px 16px;
    border-radius: 6px;
    background: var(--gh-canvas-subtle);
    border: 1px solid var(--gh-border-muted);
    overflow-x: auto;
    font-size: 12.5px;
  }
  .markdown-body code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 88%;
  }
  .markdown-body details { margin: 12px 0; }
  .markdown-body summary { cursor: pointer; font-weight: 600; color: var(--gh-fg-muted); }
</style>
</head>
<body>
  <div class="topbar">
    <div class="topbar-left">
      <strong>github.com/majin-sajjad</strong>
      <span class="pill">${escapeHtml(label)}</span>
      <span class="pill ${audit.issues.length ? "err" : "ok"}">${
        audit.issues.length
          ? `${audit.issues.length} SVG/Privacy issues`
          : `GitHub SVG Audit OK (${audit.svgCount} SVGs)`
      }</span>
      <span style="color:var(--gh-fg-muted)">${escapeHtml(summary)}</span>
    </div>
    <div>
      <button class="theme-btn" id="toggleTheme">Switch to ${theme === "dark" ? "Light" : "Dark"} Theme</button>
    </div>
  </div>
  <main class="gh-layout">
    <aside class="gh-sidebar">
      <div class="avatar" aria-hidden="true">&gt;_</div>
      <h1 class="gh-name">majin-sajjad</h1>
    </aside>
    <section class="gh-readme-box">
      <div class="gh-readme-head">
        <span>majin-sajjad / <strong>README.md</strong></span>
        <span>896px GitHub container</span>
      </div>
      <article class="markdown-body" id="readme">${body}</article>
    </section>
  </main>
  <script>
    function applyPictureTheme(mode) {
      document.documentElement.setAttribute("data-theme", mode);
      document.getElementById("toggleTheme").textContent =
        "Switch to " + (mode === "dark" ? "Light" : "Dark") + " Theme";
      document.querySelectorAll("picture").forEach((pic) => {
        pic.querySelectorAll("source").forEach((source) => {
          const media = source.dataset.origMedia || source.media;
          if (!media.includes("prefers-color-scheme")) return;
          source.dataset.origMedia = media;
          source.media = media.includes("prefers-color-scheme: " + mode) ? "all" : "not all";
        });
      });
    }
    const urlTheme = new URLSearchParams(location.search).get("theme") || "${theme}";
    applyPictureTheme(urlTheme);
    document.getElementById("toggleTheme").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyPictureTheme(next);
    });
  </script>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || "/", `http://127.0.0.1:${port}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (pathname === "/" || pathname === "/index.html") {
    const theme = urlObj.searchParams.get("theme") === "light" ? "light" : "dark";
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(buildHtml(theme));
    return;
  }
  if (pathname === "/api/audit") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(auditRepo(ROOT), null, 2));
    return;
  }

  const safePath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = resolve(ROOT, safePath.replace(/^\/+/, ""));
  if (!full.startsWith(ROOT) || !existsSync(full) || !statSync(full).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }
  const mime = MIME[extname(full).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store" });
  res.end(readFileSync(full));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`GitHub Profile preview (${label}) listening at http://127.0.0.1:${port}`);
});
