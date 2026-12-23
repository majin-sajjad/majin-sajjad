#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MONTHS, findBrokenValue, isCalendarDate, isYear, stripSprites } from "./guards.mjs";

const root = new URL("../", import.meta.url);
const snapshot = JSON.parse(readFileSync(new URL("data/stats.json", root), "utf8"));
const stats = snapshot !== null && typeof snapshot === "object" ? snapshot : {};
// A degenerate snapshot (empty year, missing months, bad numbers) must still
// render plain zeros. Every figure below reads from these normalized values.
const count = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);
const year = isYear(stats.year) ? stats.year : new Date().getUTCFullYear();
const peakDay = stats.totals?.peakDay ?? {};
const totals = {
  year: count(stats.totals?.year),
  rolling12m: count(stats.totals?.rolling12m),
  activeDays: count(stats.totals?.activeDays),
  longestStreak: count(stats.totals?.longestStreak),
  peakDay: {
    // An impossible or wrong-year date would print as a different day.
    date: isCalendarDate(peakDay.date) && peakDay.date.startsWith(`${year}-`) ? peakDay.date : `${year}-01-01`,
    count: count(peakDay.count),
  },
};
const monthly = MONTHS.map((name, i) => {
  const entry = Array.isArray(stats.monthly) ? stats.monthly[i] : null;
  return { month: name, total: count(entry?.total) };
});
const calendar = { weeks: Array.isArray(stats.calendar?.weeks) ? stats.calendar.weeks.filter(Array.isArray) : [] };
const number = new Intl.NumberFormat("en-US").format;
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format;
const px = (n) => +n.toFixed(2);
const themes = {
  dark: {
    paper: "#070a10",
    raised: "#0b0f17",
    line: "#1e293b",
    ink: "#e6edf3",
    body: "#b9c8d6",
    muted: "#97acc0",
    term: "#7ef2a6",
    bull: "#39ff7f",
    gold: "#F5C451",
    cyan: "#22D3EE",
    acid: "#1CFF7A",
    crimson: "#FF1E56",
  },
  light: {
    paper: "#ffffff",
    raised: "#f4f7f9",
    line: "#bcc9d1",
    ink: "#070a10",
    body: "#20303d",
    muted: "#425965",
    term: "#145a38",
    bull: "#007a3d",
    gold: "#895000",
    cyan: "#02698c",
    acid: "#007346",
    crimson: "#c20e43",
  },
};

function gradient(id, colors, direction = "vertical") {
  const axis = direction === "vertical" ? 'x2="0" y2="1"' : 'x2="1" y2="0"';
  const stops = colors
    .map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`)
    .join("");
  return `<linearGradient id="${id}" ${axis}>${stops}</linearGradient>`;
}

function glow(id, color) {
  return `<radialGradient id="${id}"><stop stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}

function svg(t, height, defs, body, motion = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="848" height="${height}" viewBox="0 0 848 ${height}" fill="${t.ink}">
<style>
text { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif }
.mono, .mono text { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace }

${motion}
</style>
<defs>
${gradient("panel", [t.raised, t.paper])}
${defs}
</defs>
${body}
</svg>\n`;
}

function frame(t, height, x = 0, width = 848, accent = t.cyan) {
  const w = width - 1, h = height - 1;
  const corners = `M0 28V10L10 0H42M${w - 42} ${h}h32l10 -10v-18`;
  return `<g transform="translate(${x + .5} .5)">
<path d="M0 10 10 0H${w}V${h - 10}l-10 10H0Z" fill="url(#panel)" stroke="${t.line}"/>
<path d="${corners}" fill="none" stroke="${accent}" stroke-width="5" opacity=".12"/>
<path d="${corners}" fill="none" stroke="${accent}" stroke-width="1.6"/>
<path d="M${w - 18} 0h18v18M0 ${h - 18}v18h18" fill="none" stroke="${t.line}" stroke-width="2"/>
</g>`;
}

const { sprites } = JSON.parse(readFileSync(new URL("data/capri-sprites.json", root), "utf8"));
const crimson = "#FF1E56", acid = "#1CFF7A", cyan = "#22D3EE", violet = "#9333EA", gold = "#F5C451";
const peakDate = new Date(totals.peakDay.date).toLocaleDateString("en-US", {
  month: "short", day: "numeric", timeZone: "UTC",
});

// One stepped timeline per set of mutually exclusive frames. The first frame
// also supplies the still image for clients that disable CSS animation.
function sequence(names, frames, seconds) {
  return names.map((name, i) => {
    const keys = frames.map(([at, index]) => `${at}%{opacity:${+(index === i)}}`);
    return `.${name}{animation:${name} ${seconds}s steps(1) infinite}
@keyframes ${name}{${keys.join("")}}`;
  }).join("\n");
}

const acts = ["seat", "talk", "wall", "nap"];
const jumps = [[28, 30.5], [56, 58.5], [75, 77.5], [98, 100]];

function sceneMotion() {
  const frames = [[0, 0]];
  const flash = [], actors = [];
  const centers = [183, 183, 112, 183];
  jumps.forEach(([start, end], i) => {
    const next = (i + 1) % acts.length;
    const mid = (start + end) / 2;
    frames.push([mid, next]);
    actors.push(`${start}%{opacity:1}${start + .4}%{opacity:.35}${start + .7}%{opacity:1}
${mid - .2}%{opacity:0}${mid + .2}%{opacity:.8}${mid + .5}%{opacity:.25}${end}%{opacity:1}`);
    flash.push(`${start}%{opacity:0;transform:translateX(${centers[i]}px) scaleX(.15)}
${mid - .15}%{opacity:1;transform:translateX(${centers[i]}px) scaleX(1)}
${mid + .15}%{opacity:.95;transform:translateX(${centers[next]}px) scaleX(.8)}
${end}%{opacity:0;transform:translateX(${centers[next]}px) scaleX(.05)}`);
  });
  return `
${sequence(acts, frames, 24)}
${sequence(["listen", "speak", "smile"], [
    [0, 0], [10, 1], [19, 0], [28, 1], [42, 2], [56, 0], [66, 1], [75, 0], [82, 2], [100, 0],
  ], 1.2)}
.actors { animation: flicker 24s steps(1) infinite }
@keyframes flicker { ${actors.join("\n")} }
.warp { animation: warp 24s linear infinite }
@keyframes warp { 0%{opacity:0} ${flash.join("\n")} }
.scan { animation: slice .12s steps(2) infinite alternate }
@keyframes slice { to { transform:translate(24px,-9px) } }
.rain { animation: rain var(--speed) linear var(--delay) infinite }
@keyframes rain { from { transform:translateY(-260px) } to { transform:translateY(410px) } }
.breathe { animation: breathe 3s ease-in-out infinite }
@keyframes breathe { 50% { transform:translateY(-3px) } }
.chat { animation: breathe 1.2s ease-in-out infinite }
.peek { animation: peek 4s ease-in-out infinite }
@keyframes peek { 50% { transform:translate(-6px,5px) } }
.ripple { animation: ripple 2s ease-out var(--delay) infinite }
@keyframes ripple { from { transform:scale(.6); opacity:.56 } to { transform:scale(1.28); opacity:0 } }
.dream { animation: drift 3s ease-in-out var(--delay) infinite }
@keyframes drift { 0% {opacity:0} 20%,68% {opacity:1} 100% {opacity:0;transform:translate(26px,-79px)} }`;
}

function rain() {
  // Negative offsets put each column mid-flight on first paint. All speeds
  // divide the 24-second loop and each trail resets outside the clipped stage.
  const alphabet = "10ｱ0ｶ1ｻ01ﾀ10ﾅ0ﾏ1ﾗ01";
  return Array.from({ length: 16 }, (_, i) => {
    const speed = [6, 8, 12, 8, 6][i % 5];
    const trail = Array.from({ length: 10 + (i * 3) % 7 }, (_, j) => {
      const symbol = alphabet[(i * 7 + j * 5 + j * j) % alphabet.length];
      const special = ["0xFF", "//", "⚡︎"][i % 3];
      return `<tspan x="0" dy="16">${j === 5 && i % 4 === 0 ? special : symbol}</tspan>`;
    });
    const phase = (i * 7 + 3) % 16 / 16;
    return `<g transform="translate(${33 + 20 * i} 50)" fill="${[acid, cyan, acid, cyan, crimson][i % 5]}" opacity="${px(.16 + (i % 4) * .07)}">
<text class="mono rain" text-anchor="middle" font-size="12" transform="translate(0 ${Math.round(phase * 440 - 160)})" style="--speed:${speed}s;--delay:-${speed * phase}s">${trail.join("")}</text>
</g>`;
  }).join("\n");
}

function sprite(name, x, y, size, motion, visible = true) {
  return `<image class="${motion}" opacity="${+visible}" x="${x}" y="${y}" width="${size}" height="${size}" href="${sprites[name].dataUri}"/>`;
}

function bubble(lines, y = 73, tail = 164) {
  const height = 37 + 20 * lines.length;
  return `<g transform="translate(48 ${y})">
<path d="M11 0H260L270 10V${height - 10}L260 ${height}H${tail + 13}l-16 12 1-12H10L0 ${height - 10}V10Z" fill="#0b1422" stroke="#46889c"/>
<path d="M0 24V10L10 0H65" stroke="${cyan}" fill="none" stroke-width="1.6"/>
<text class="mono" x="16" y="22" fill="${cyan}" font-size="12.5" font-weight="bold" letter-spacing="1.3">CAPRI //</text>
<path d="M224 16v2m5-5v8m5-12v16m5-12v8m5-10v12m5-8v4" fill="none" stroke="${acid}" stroke-width="2" stroke-linecap="round"/>
${lines.map((line, i) => `<text x="16" y="${44 + i * 20}" class="mono" font-size="14" fill="#f3f8ff"${line.length > 28 ? ' textLength="239" lengthAdjust="spacingAndGlyphs"' : ""}>${line}</text>`).join("\n")}
</g>`;
}

function stage() {
  const grid = Array.from({ length: 13 }, (_, i) => `M${23 + i * 32} 50V452M20 ${59 + i * 32}H346`);
  const floor = Array.from({ length: 17 }, (_, i) => `M${183 + (i - 8) * 16} 397l${(i - 8) * 15} 55`);
  const ripple = [0, 1].map(delay =>
    `<circle class="ripple" style="--delay:-${delay}s" r="113" opacity="0" fill="none" stroke="${cyan}"/>`);
  const sleep = ["z", "Z", "z"].map((z, i) =>
    `<text class="mono dream" x="${156 + 11 * i}" y="324" style="--delay:-${i}s" fill="${i === 1 ? crimson : cyan}" font-size="${17 + i * 3}" font-weight="bold">${z}</text>`);
  return `<g clip-path="url(#stage)">
<rect x="20" y="50" width="326" height="402" fill="#060d16"/>
<rect x="3" y="80" width="360" height="365" fill="url(#violet)" opacity=".33"/>
<path d="${grid.join("")}" stroke="#2d7286" stroke-width=".6" opacity=".25"/>
${rain()}
<rect x="20" y="397" width="326" height="55" fill="url(#ground)"/>
<path d="${floor.join("")}M20 401H346M20 408H346M20 419H346M20 446H346" fill="none" stroke="#325975" opacity=".55" stroke-width=".8"/>
<rect x="20" y="414" width="326" height="42" fill="url(#halo)" opacity=".45"/>
<rect x="20" y="434" width="326" height="2" fill="url(#neon)"/>
<g class="actors">
<g class="seat">
<rect x="20" y="298" width="326" height="34" fill="url(#halo)" opacity=".52"/>
<path d="M20 315H346V324H282L276 330H90L84 324H20Z" stroke="#24556e" fill="#0d1a2b"/>
<rect x="20" y="314" width="326" height="2" fill="url(#neon)"/>
<path d="M39 320h35m216 0h37" stroke="${cyan}" stroke-dasharray="3 4" stroke-width="2"/>
${sprite("pose-sit-edge", 56, 158, 254, "breathe")}
${bubble([`+${number(totals.year)} contribs [200 OK]`, "daemons up. trend bullish."])}
</g>
<g class="talk" opacity="0">
<g transform="translate(183 304)">${ripple.join("")}</g>
<g class="chat">
${sprite("body-attentive", 45, 179, 276, "listen")}
${sprite("body-mouth-wide", 45, 179, 276, "speak", false)}
${sprite("body-happy", 45, 179, 276, "smile", false)}
</g>
${bubble(["orca::fork -> panes live.", "worktrees isolated [0x00]"])}
</g>
<g class="wall" opacity="0">
<path d="M24 170V418" stroke="${cyan}" stroke-width="3"/>
<path d="M30 198V393" stroke="#366583" stroke-dasharray="1 6" stroke-width="7"/>
${sprite("pose-dock-left", -23, 164, 280, "peek")}
${bubble(["52w grid sweep [LIVE]", "candlesticks below ↓"], 73, 90)}
</g>
<g class="nap" opacity="0">
${sprite("pose-sleep", 39, 169, 288, "breathe")}
${sleep.join("")}
${bubble(["good night...", "daemons still on watch."], 139, 94)}
</g>
</g>
<g class="warp" opacity="0">
<rect x="-64" width="128" height="500" fill="url(#halo)"/>
<path d="M0 50V452" stroke="#e1ffff" stroke-width="4"/>
<path d="M-15 50V452M10 50V452M17 50V452" stroke="${cyan}" stroke-width="1.5"/>
<path class="scan" d="M-150 188h182m-110 29H96M-130 284H18M-53 342H148M-97 372H54" stroke="${crimson}" stroke-width="5"/>
<path d="M-25 196H115M-152 231H54M-14 271H88M-126 338H27M-23 403H130" stroke="${cyan}" stroke-width="3"/>
</g>
</g>
<rect x="20" y="50" width="326" height="402" rx="10" fill="none" stroke="#28516b"/>
<path d="M28 76V58H46M320 58H338V76M28 426V444H46M320 444H338V426" fill="none" stroke="url(#neon)" stroke-width="2"/>`;
}

function scope(t) {
  // Each 160px period returns to the baseline for a seamless one-period scroll.
  const trace = "h20l4 -2 3 5 4 -12 4 17 3 -8h11l4 -3 3 5 3 -2h26l4 -4 4 5 3 -1h11l3 -7 4 16 4 -22 4 17 3 -4h8l4 -2 3 4 3 -2h17";
  return `<g clip-path="url(#scope)" fill="none">
<path d="M370 392H824" stroke="${t.line}" stroke-dasharray="1 5" stroke-width="8"/>
<path class="trace" d="M370 392${trace.repeat(4)}" stroke="${t.bull}" stroke-width="1.4" stroke-linejoin="round"/>
</g>`;
}

function dossier(t) {
  const fields = [
    ["Sys.Identity", "founder // Agency DevWorks [0x01]", t.ink],
    ["Ops.Focus", "systems :: cysec :: macos / rust", t.ink],
    ["Exec.Orca", "fork(worktrees) -> exec::parallel", t.ink],
    ["Init.Capri", "daemon(60fps, rust/macos) -> 200 OK", t.ink],
    ["ERR::CYSEC", "0xOFF | 0xDEF :: rev_eng, pcap, harden", t.crimson],
  ];
  const metrics = [
    [`Git.${year}`, `<tspan fill="${t.bull}" font-weight="bold">+${number(totals.year)} ▲</tspan> · ${totals.activeDays}d active <tspan fill="${t.bull}">[BULL]</tspan>`],
    ["Git.Peak", `${number(totals.peakDay.count)}/day (${peakDate}) · streak=<tspan fill="${t.bull}" font-weight="bold">${totals.longestStreak}d</tspan>`],
    ["Git.12m", `<tspan fill="${t.bull}" font-weight="bold">+${number(totals.rolling12m)} ▲</tspan> · status=200_ALWAYS_ON`],
  ];
  const swatches = ["#0d1117", "#39ff7f", "#86efac", gold, "#60a5fa", violet, cyan, "#e6edf3"].map((color, i) =>
    `<rect x="${370 + 36 * i}" y="417" width="28" height="22" rx="3" fill="${color}"${i ? "" : ` stroke="${t.line}"`}/>`);
  return `<text class="mono" x="370" y="80" font-size="25" font-weight="bold" letter-spacing="-.7" fill="${t.bull}">majin-sajjad@github</text>
<rect x="370" y="94" width="454" height="2" fill="${t.bull}"/>
<g class="mono" font-size="12.2">
${fields.map(([key, value, keyColor], i) => {
    const plain = value.replace("&amp;", "&");
    const width = Math.min(346, plain.length * 7.3);
    return `<text y="${114 + i * 22}"><tspan x="370" fill="${keyColor}" font-weight="bold">${key}:</tspan><tspan x="478" fill="${t.term}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${value}</tspan></text>`;
  }).join("\n")}
<text x="370" y="253" fill="${t.ink}" font-weight="bold">Stack.Icons:</text>
${stackTiles(478, 218, 35, { cols: 10, tileW: 31, tileH: 31, rowPitch: 35, iconScale: 0.84 })}
<path d="M370 299.5H824" stroke="${t.line}"/>
${metrics.map(([key, value], i) =>
    `<text y="${320 + i * 23}" font-size="12.5"><tspan x="370" fill="${t.ink}" font-weight="bold">${key}:</tspan><tspan x="478" fill="${t.term}">${value}</tspan></text>`
  ).join("\n")}
</g>
${scope(t)}
${swatches.join("\n")}`;
}

function prompt(t) {
  const commands = [
    "capri --daemon --status",
    "orca worktree fork --all",
    "cargo build --release --target aarch64-apple-darwin",
    "tcpdump -i en0 -n 'tcp[tcpflags] & tcp-syn != 0'",
    "capri --goodnight",
  ];
  const masks = [], lines = [];
  commands.forEach((cmd, i) => {
    const w = cmd.length * 9;
    // Moving the mask and block by the same number of monospace cells keeps
    // the cursor on the next character, independent of the host's font.
    const style = `--delay:${(i - commands.length) * 4}s;--offset:-${w}px;--cells:${cmd.length}`;
    masks.push(`<clipPath id="line${i}"><rect class="type" style="${style}" width="${w}" height="22" y="-16"/></clipPath>`);
    lines.push(`<g class="command cmd${i}" opacity="${+(i === 0)}" style="${style}">
<text class="mono" font-size="15" fill="${t.term}" textLength="${w}" lengthAdjust="spacingAndGlyphs" clip-path="url(#line${i})" style="white-space:pre;font-variant-ligatures:none">${cmd.replaceAll("&", "&amp;")}</text>
<g class="type"><rect class="cursor" x="${w + 1}" y="-13" width="8" height="16" fill="${t.bull}"/></g>
</g>`);
  });
  return {
    defs: masks.join("\n"),
    motion: sequence(commands.map((_, i) => "cmd" + i), commands.map((_, i) => [20 * i, i]), 20),
    body: `<path d="M1 464.5H847" stroke="${t.line}"/>
<text class="mono" x="21" y="487" font-size="14" fill="${t.bull}">┌──(<tspan fill="${t.bull}" font-weight="bold">majin-sajjad@github</tspan>)-[<tspan fill="${t.bull}">~</tspan>]</text>
<text class="mono" x="21" y="511" font-size="15" fill="${t.bull}">└─<tspan fill="${t.ink}" font-weight="bold">$</tspan></text>
<text class="mono" x="824" y="489" text-anchor="end" font-size="12" fill="${t.term}">ARM64 · ED25519 · <tspan fill="${t.bull}" font-weight="bold">200 OK</tspan></text>
<g transform="translate(57 511)">
${lines.join("\n")}
</g>`,
  };
}

function hero(t, dark) {
  const terminal = prompt(t);
  const defs = `<clipPath id="stage"><rect x="20" y="50" width="326" height="402" rx="10"/></clipPath>
<clipPath id="scope"><rect x="370" y="376" width="454" height="32"/></clipPath>
${gradient("neon", [crimson, cyan, acid], "horizontal")}
${gradient("ground", ["#101931", "#090d19"])}
${glow("violet", violet)}
${glow("halo", cyan)}
${terminal.defs}`;
  const body = `${frame(t, 530, 0, 848, t.bull)}
<path d="M1 38.5H847" stroke="${t.line}"/>
<circle cx="25" cy="19" r="5.5" fill="#ff5f56"/>
<circle cx="44" cy="19" r="5.5" fill="#ffbd2e"/>
<circle cx="63" cy="19" r="5.5" fill="#27c93f"/>
<text class="mono" x="424" y="23.5" font-size="12.5" text-anchor="middle" fill="${t.body}">majin-sajjad@github: ~ — capri.daemon</text>
<rect x="674" y="8" width="154" height="22" fill="${dark ? "#0a2425" : "#e4faf0"}" stroke="${t.acid}" stroke-opacity=".3"/>
<circle class="pulse" cx="688" cy="19" r="6" fill="${t.acid}" opacity=".15"/>
<circle cx="688" cy="19" r="3" fill="${t.acid}"/>
<text class="mono" x="699" y="23" font-size="11" letter-spacing=".35" font-weight="600" fill="${t.acid}">CAPRI LIVE · ${year}</text>
${stage()}
${dossier(t)}
${terminal.body}`;
  return svg(t, 530, defs, body, `${sceneMotion()}
.pulse { animation: pulse 2s ease-in-out infinite }
@keyframes pulse { 50% { opacity:.44 } }
.trace { animation: scope 3.6s linear infinite }
@keyframes scope { to { transform:translateX(-160px) } }
${terminal.motion}
.type { animation: type 20s steps(var(--cells)) var(--delay) infinite }
@keyframes type { 0%,19.8%,100% { transform:translateX(var(--offset)) } 10%,17% { transform:translateX(0) } }
.cursor { animation: blink .8s steps(1) infinite }
@keyframes blink { 50% { opacity:0 } }`);
}

// The rolling snapshot has partial edge weeks. Preserve the newest day and
// group the last 364 consecutive dates into 52 columns, oldest at the left.
const columns = 52, rows = 7;
const days = calendar.weeks.flat().slice(-columns * rows);
assert.equal(days.length, columns * rows, "Missing contribution history");
for (let i = 1; i < days.length; i++) {
  assert.equal(Date.parse(days[i].date) - Date.parse(days[i - 1].date), 86400000,
    `Discontinuous contribution calendar at ${days[i].date}`);
}

// One clock drives the serpentine path and the cell intensity. The extra
// travel at either edge keeps the loop seam outside the clipped matrix.
const pitch = 15, radius = 9.5;
const left = 41.5, right = left + (columns - 1) * pitch;
const step = 60, turn = 120, rowTime = (columns - 1) * step + turn;
const overscan = 50, entry = overscan * step / pitch, phase = 2600;
const loop = 2 * entry + (rows - 1) * rowTime + (columns - 1) * step;
const markers = [gold, crimson, cyan, violet];
const gap = loop / markers.length;
const yAt = row => 65.5 + row * radius * 2;
const arrival = (row, col) => entry + row * rowTime + (row % 2 ? columns - 1 - col : col) * step;
const percent = ms => `${+(100 * ms / loop).toFixed(4)}%`;

function chaseMotion() {
  const route = [], facing = [];
  function point(ms, x, y) {
    route.push(`${percent(ms)}{transform:translate(${px(x)}px,${px(y)}px)}`);
  }
  point(0, left - overscan, yAt(0));
  facing.push("0%{transform:scaleX(1)}");
  for (let row = 0; row < rows; row++) {
    const dir = row % 2 ? -1 : 1;
    const x = dir === 1 ? right : left;
    const y = yAt(row);
    const end = arrival(row, dir === 1 ? columns - 1 : 0);
    point(end, x, y);
    if (row === rows - 1) {
      point(loop, right + overscan, y);
      break;
    }
    for (let j = 1; j <= 6; j++) {
      const angle = j * Math.PI / 6;
      point(end + j * turn / 6, x + dir * radius * Math.sin(angle), y + radius * (1 - Math.cos(angle)));
    }
    facing.push(`${percent(end + turn / 2)}{transform:scaleX(${-dir})}`);
  }
  return `.runner { animation: route ${loop}ms linear var(--lag) infinite }
.facing { animation: facing ${loop}ms steps(1) var(--lag) infinite }
@keyframes route { ${route.join("")} }
@keyframes facing { ${facing.join("")} }
.jaw { animation: bite 120ms ease-in-out infinite alternate }
@keyframes bite { from { transform:rotate(-3deg) } to { transform:rotate(18deg) } }
.beacon { animation: beacon 1.1s ease-in-out infinite alternate }
@keyframes beacon { to { transform:scale(1.2);opacity:.38 } }
.pellet { animation: sweep ${loop}ms linear infinite }
@keyframes sweep { 0%,24% { opacity:.05 } 26%,49% { opacity:.52 } 51%,100% { opacity:1 } }`;
}

function board() {
  const cells = [], labels = [];
  days.forEach(({ date, count }, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    const x = left + pitch * col, y = yAt(row);
    if (date.endsWith("-01")) {
      labels.push(`<text x="${Math.min(x, 800)}" y="202">${month(new Date(date)).toUpperCase()}</text>`);
    }
    const tile = `x="${x - 5.5}" y="${y - 5.5}" width="11" height="11"`;
    cells.push(`<rect ${tile} fill="#111827"/>`);
    if (!count) return;
    const peak = date === totals.peakDay.date;
    const color = peak ? gold : count >= 90 ? acid : count >= 20 ? "#14b8a6" : "#0f3d44";
    const at = arrival(row, col);
    // The lead clears each lit day at local time zero. Two successive
    // passes restore its intensity, so the whole board never goes blank.
    const shape = peak ? `<g transform="translate(${x} ${y})">
<circle class="beacon" r="8" fill="url(#boost)" stroke="${gold}" stroke-width=".8"/>
<path d="M0 -6 6 0 0 6 -6 0Z" fill="${gold}" stroke="#fff1b5"/>
<path d="M0 -3 3 0 0 3 -3 0Z" fill="#563809"/></g>`
      : `<rect ${tile}${color === acid ? ` stroke="${acid}" stroke-width="3" stroke-opacity=".18"` : ""}/>`;
    cells.push(`<g class="pellet" fill="${color}" style="animation-delay:${at - loop - phase}ms">${shape}</g>`);
  });
  return `<path d="M15 56L25 46H833V203L823 213H15Z" fill="#070a10" stroke="#20394a"/>
<path d="M16 87V56L25 47H104M730 212H823L832 203V172" fill="none" stroke="${cyan}" stroke-width="1.6"/>
<path d="M22 188H826" stroke="#233449" stroke-dasharray="2 4"/>
<g class="mono" fill="#a5bbcf" font-size="10.5" text-anchor="middle">${labels.join("")}</g>
${cells.join("\n")}`;
}

function chase() {
  const lead = `<path d="M-15 -6H-6L1 -8 14 -1H0L-7 4 -11 3 -7 0Z" fill="${gold}" stroke="#fff0ae" stroke-width=".8"/>
<path d="M-8 -4H1L6 -2H-4Z" fill="#070a10"/>
<path class="jaw" d="M-8 5 -2 1H13L2 5Z" fill="${gold}" stroke="#fff0ae" stroke-width=".8"/>
<path d="M-22 -2H-12M-18 1H-13" stroke="${gold}"/>`;
  const visor = color => `<path d="M-10 -3 -6 -7H4L10 -3V4L6 7 1 5 -4 7 -9 5 -5 1Z" fill="#060a10" stroke="${color}" stroke-width="1.6"/>
<path d="M-8 -4 -5 -6H4L8 -3H1L-3 -1Z" fill="${color}"/>
<path d="M-3 0 8 -1 6 2H0Z" fill="${color}"/><path d="M1 .4H7" stroke="white"/>
<path d="M-17 -3H-11M-20 0H-10M-14 3H-9" stroke="${color}" stroke-width="1.2"/>`;
  return `<g clip-path="url(#lane)">${markers.map((color, i) => {
    // The phase also gives static viewers four distinct even-numbered lanes.
    const time = (phase + loop - i * gap) % loop - entry;
    const row = Math.floor(time / rowTime);
    const x = left + time % rowTime * pitch / step;
    return `<g class="runner" style="--lag:${i * gap - loop - phase}ms" transform="translate(${x} ${yAt(row)})">
<g class="facing">
<rect x="-12" y="-8" width="24" height="16" fill="#070a10" opacity=".85"/>
<rect x="-26" y="-9" width="42" height="18" fill="url(#trail${i})" opacity=".54"/>
${i ? visor(color) : lead}
</g></g>`;
  }).join("\n")}</g>`;
}

// Side profile, facing right. The flukes and near flipper pivot at their
// roots, independently of the body's much slower pitch and forward glide.
function orca() {
  return `<g class="glide">
<g class="swim">
<g class="flukes">
<path d="M53 62Q40 54 34 42L23 35 2 29 12 42 20 56 34 65 21 69 7 83 2 94 24 89 39 81 54 68Z" fill="#08101c" stroke="${cyan}" stroke-width="1.4"/>
<path d="M2 29 24 42 34 59 20 56 12 42ZM2 94 23 74 43 68 24 83Z" fill="#14465a"/>
<path d="M2 29 33 49 42 63 19 53M4 92 22 76 48 65 32 78 4 92" fill="none" stroke="#31b2c6" stroke-width=".8"/>
<path d="M14 37 27 44 34 53M13 84 24 81 31 76" fill="none" stroke="${acid}" stroke-width="1.3"/>
</g>
<path d="M43 59Q78 64 123 47L150 38Q159 32 150 2Q169 5 192 35C214 32 245 30 269 38C291 43 309 59 305 70L299 76Q281 87 240 92Q196 99 159 89C112 77 88 69 43 70Z" fill="#050912" stroke="${cyan}" stroke-width="1.7" stroke-linejoin="round"/>
<path d="M151 3 175 32 191 36 165 36 154 32 158 21Z" fill="#123247"/>
<path d="M151 3 163 25 185 35M156 32 163 25 165 36" stroke="#3fc8df" fill="none" stroke-width=".9"/>
<path d="M48 62 93 58 128 46 165 36 214 34 242 34 204 40 166 41 132 55 88 65Z" fill="#143345"/>
<path d="M78 66 114 56 129 65 161 44 171 61 193 39 212 57 237 37 261 42 242 57 218 64 187 64 165 76 123 69Z" fill="#0a1929"/>
<path d="M202 35 237 33 262 37 280 43 294 53 263 42 223 38Z" fill="#214559"/>
<path d="M151 38 168 37 156 42 149 50 144 58 143 47 131 51 117 54 128 46Z" fill="#b8ecf5"/>
<path d="M124 46 148 39 138 46 121 51ZM149 48 153 40 164 38Z" fill="${cyan}"/>
<path d="M42 64 84 65 126 51 163 42 223 39 257 38 289 50 300 59M82 65 117 67 155 76 201 82 236 81M97 60 113 66 124 52 128 67 146 50 153 76 167 43 181 81 198 39 212 65 224 39 239 58 259 39M113 66 128 74 141 63 157 70 174 56 193 65 206 53 225 62 245 44M171 42 190 49 199 41M101 60 109 70M184 63 202 78 214 65" fill="none" stroke="#22768b" stroke-width=".85"/>
<path d="M115 71Q142 76 168 80L146 66Q173 71 188 80L226 87Q253 86 269 72Q288 74 304 68L297 76Q265 93 214 93Q185 94 151 86Z" fill="#e6edf3"/>
<path d="M123 73 175 84 191 90 164 88ZM225 91 247 86 275 82 292 77 278 83 252 89Z" fill="${cyan}"/>
<path d="M238 60Q242 45 256 44Q267 43 276 49L265 55 254 60Q246 63 238 60Z" fill="#f5fcff"/>
<path d="M238 60 245 50 256 45 251 53 267 54 254 60Z" fill="#9eeaf5"/>
<path d="M268 68Q284 74 305 67" fill="none" stroke="#9dcad5" stroke-width=".9"/>
<path d="M269 60 278 58 273 63Z" fill="${crimson}"/>
<circle cx="273" cy="60" r="6" fill="url(#optic)"/><circle cx="273" cy="60" r="1.35" fill="white"/>
<g fill="none" stroke-linejoin="bevel" stroke-width="1.5">
<path d="M47 64H83L89 61H114L121 57H136M148 54H164L172 47H194L200 43H215M170 58H191L197 52H217" stroke="${acid}"/>
<path d="M94 66H124L129 62H156L162 67H182L188 61H211L218 55H230M208 66H224L230 61" stroke="${crimson}"/>
</g>
<g fill="${acid}"><circle cx="136" cy="57" r="2.3"/><circle cx="217" cy="52" r="2.2"/><circle cx="172" cy="47" r="2.1"/></g>
<g fill="${crimson}"><circle cx="156" cy="62" r="2.1"/><circle cx="230" cy="55" r="2.3"/></g>
<path d="M244 86 261 92 269 99 264 101 239 93Z" fill="#0f3545" stroke="#1c91aa"/>
<g class="flipper">
<path d="M234 74Q223 102 196 112Q178 119 176 108L193 92 202 77 219 70" fill="#050b14" stroke="#27bacd" stroke-width="1.2"/>
<path d="M178 109 197 94 210 78 220 74 207 98 194 111Z" fill="#122f42"/>
<path d="M177 110 201 102 222 79 197 94 201 102 194 111M201 102 215 99 222 79" fill="none" stroke="#31869c" stroke-width=".9"/>
<path d="M187 108 198 105 211 91" fill="none" stroke="${cyan}" stroke-width="1.5"/>
</g>
<path d="M152 3Q170 9 191 35M192 35Q230 29 267 38L281 43" stroke="#ddfcff" stroke-width="1.2" fill="none"/>
</g>
</g>`;
}

const oceanMotion = `
.glide { animation: glide 14s ease-in-out infinite }
@keyframes glide { 0%,100% { transform:translateX(0) } 50% { transform:translateX(66px) } }
.swim { transform-origin:175px 60px; animation: swim 3.5s ease-in-out infinite }
@keyframes swim { 0%,100% { transform:translateY(2px) rotate(.9deg) } 50% { transform:translateY(-2px) rotate(-.9deg) } }
.flukes { transform-origin:49px 64px; animation: flukes 1.75s ease-in-out infinite alternate }
@keyframes flukes { from { transform:rotate(-12deg) } to { transform:rotate(13deg) } }
.flipper { transform-origin:218px 78px; animation: fin 1.75s ease-in-out -.55s infinite alternate }
@keyframes fin { from { transform:rotate(-3deg) } to { transform:rotate(11deg) } }
.wake { animation: wake 2.8s linear var(--delay) infinite }
@keyframes wake { 0%,100% { opacity:0 } 20%,60% { opacity:.8 } to { transform:translateX(-175px) } }`;

function fleet() {
  const streams = Array.from({ length: 14 }, (_, i) => {
    const y = 233 + i * 8;
    const x = 25 + i * 97 % 350;
    return `<path d="M16 ${y}H435" stroke="#163245" stroke-width=".6" opacity=".64"/>
<path class="wake" style="--delay:-${px(i * 1.7 % 2.8)}s" d="M${x} ${y}h${15 + i * 17 % 64}m5 0h4m65 0h${i + 10}" stroke="${[cyan, cyan, acid, crimson][i % 4]}"/>`;
  });
  return `<rect x="15" y="224" width="818" height="121" fill="#070a10" stroke="#1e293b"/>
<g clip-path="url(#ocean)">
<rect x="16" y="225" width="420" height="119" fill="url(#water)"/>
${streams.join("\n")}
<g transform="translate(37 231) scale(.98 .93)">${orca()}</g>
<rect x="398" y="225" width="38" height="119" fill="url(#edge)"/>
</g>
<path d="M15 224H833" stroke="url(#horizon)" stroke-width="4" opacity=".13"/>
<path d="M15 224H833" stroke="url(#horizon)"/>
<g class="mono">
<path d="M450 253v-5m4 5v-9m4 9v-12m4 12v-15" stroke="${acid}" stroke-width="2"/>
<text x="473" y="252" fill="${acid}" font-size="11" letter-spacing="1.4" font-weight="bold">ORCA // FORK_ENGINE [0x04]</text>
<path d="M726 248.5H814" stroke="#1c4a35"/>
<path d="M792 252l5 -7m3 7 5 -7m3 7 5 -7" stroke="${acid}" stroke-width="3"/>
<text x="448" y="287" font-size="19.5" letter-spacing=".8" font-weight="bold" fill="#e6edf3">PARALLEL WORKTREE ENGINE</text>
<text x="449" y="311" font-size="11.5" textLength="360" lengthAdjust="spacingAndGlyphs" fill="#7ef2a6">fork(worktrees) · isolate(panes) · ipc::local</text>
</g>`;
}

function arcade(t) {
  const height = 360;
  const defs = `<clipPath id="lane"><rect x="18" y="49" width="812" height="142"/></clipPath>
<clipPath id="ocean"><rect x="16" y="225" width="420" height="119"/></clipPath>
${gradient("water", ["#070a10", "#0b2330", "#070a10"])}${glow("optic", crimson)}${glow("boost", gold)}
${markers.map((color, i) => glow("trail" + i, color)).join("")}
${gradient("horizon", [cyan, "#133446", crimson], "horizontal")}
<linearGradient id="edge"><stop stop-color="#070a10" stop-opacity="0"/><stop offset="1" stop-color="#070a10"/></linearGradient>`;
  const body = `${frame(t, height, 0, 848, t.acid)}
<circle cx="24" cy="23" r="8" fill="${acid}" class="live" opacity=".2"/>
<circle cx="24" cy="23" r="3.5" fill="${acid}" stroke="${t.acid}"/>
<g class="mono" font-weight="bold">
<text x="40" y="28" font-size="14">COMMIT_GRID <tspan fill="${t.acid}">//</tspan> 52W SWEEP</text>
<text x="828" y="27.5" font-size="12" text-anchor="end" fill="${t.muted}">${year}: <tspan fill="${t.acid}">${number(totals.year)}</tspan> · 12M: <tspan fill="${t.ink}">${number(totals.rolling12m)}</tspan> · PEAK: <tspan fill="${t.gold}">${number(totals.peakDay.count)}</tspan> · STREAK: <tspan fill="${t.cyan}">${totals.longestStreak}D</tspan></text>
</g>
${board()}
${chase()}
${fleet()}`;
  return svg(t, height, defs, body, `.live { animation: live 1s ease-in-out infinite alternate }
@keyframes live { to { opacity:.65 } }
${chaseMotion()}
${oceanMotion}`);
}

function velocity(t) {
  const peak = monthly.reduce((a, b) => b.total > a.total ? b : a);
  const bars = monthly.map((item, i) => {
    const best = item === peak && peak.total > 0;
    const rawH = px(176 * item.total / Math.max(1, peak.total));
    const bodyH = item.total ? Math.max(11, rawH) : 0;
    const bottom = 278;
    const top = px(bottom - bodyH);
    const wickTop = px(Math.max(76, top - (best ? 14 : 11)));
    const label = number(item.total);
    const paint = best ? "url(#peak)" : "url(#bull)";
    const wick = best ? "#a3ff7a" : "#39ff7f";
    return `<g transform="translate(${px(30 + i * 33.25)} 0)" text-anchor="middle">
${item.total ? `<line x1="0" y1="${wickTop}" x2="0" y2="285" stroke="${wick}" stroke-width="1.6" opacity=".88"/>
<path d="M0 ${bottom}v-${bodyH}" stroke="${paint}" stroke-width="20" opacity=".13"/>
<path d="M0 ${bottom}v-${bodyH}" stroke="${paint}" stroke-width="13" stroke-dasharray="7 2"/>` : ""}
<text y="${px(wickTop - 6)}" font-size="10.2" font-weight="bold" fill="${best ? "#a3ff7a" : "#7ef2a6"}"${label.length >= 5 ? ' textLength="29" lengthAdjust="spacingAndGlyphs"' : ""}>${label}</text>
<text y="305" font-size="11.5" fill="${best ? "#39ff7f" : "#86b99a"}">${item.month}</text>
</g>`;
  });
  return `${frame(t, 330, 0, 426, t.bull)}
<g class="mono">
<path d="M21 31V17m0 2v8M28 29V13m0 2v9M35 27V11m0 2v10" fill="none" stroke="${t.bull}" stroke-width="1.6"/>
<rect x="19" y="21" width="4" height="7" fill="${t.bull}"/>
<rect x="26" y="16" width="4" height="9" fill="${t.bull}"/>
<rect x="33" y="14" width="4" height="9" fill="${t.bull}"/>
<text x="48" y="28" font-size="14" font-weight="bold">SIGNAL <tspan fill="${t.bull}">//</tspan> ${year} VELOCITY</text>
<path d="M268 11H410V29L404 35H268Z" fill="${t.bull}" fill-opacity=".08" stroke="${t.bull}" stroke-opacity=".6"/>
<text x="339" y="27" text-anchor="middle" font-weight="bold" font-size="11" fill="${t.bull}">${peak.total ? `▲ PEAK: ${peak.month.toUpperCase()} ${number(peak.total)}` : "NO ACTIVITY"}</text>
<path d="M7 46.5H419V314L410 323H7Z" fill="#070a10" stroke="#1e293b"/>
<path d="M16 86H410M16 135H410M16 184H410M16 233H410" stroke="#163022" stroke-dasharray="2 4"/>
<path d="M16 286.5H410" stroke="#39ff7f" stroke-opacity=".75"/>
${bars.join("\n")}
</g>`;
}

const { icons } = JSON.parse(readFileSync(new URL("data/stack-icons.json", root), "utf8"));

function stackTiles(x, y, pitch, opts = {}) {
  const { cols = 10, tileW = 34, tileH = 38, rowPitch = 42, iconScale = 1 } = opts;
  const w = tileW - 0.5, h = tileH - 0.5;
  const edge = `M.5 5 5 .5H${w}V${h - 4.5}L${w - 4.5} ${h}H.5Z`;
  return icons.map(({ name, accent, size, paths }, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const drawSize = px(size * iconScale);
    return `<g transform="translate(${px(x + col * pitch)} ${px(y + row * rowPitch)})" role="img">
<title>${name}</title>
<path d="${edge}" fill="#070a10" stroke="${accent}" stroke-width="3" stroke-opacity=".14"/>
<path d="${edge}" fill="none" stroke="${accent}" stroke-opacity=".58"/>
<path d="M.5 9.5V5L5 .5H9.5" fill="none" stroke="${accent}"/>
<g transform="translate(${px(tileW / 2 - drawSize / 2)} ${px(tileH / 2 - drawSize / 2)}) scale(${px(drawSize / 24)})">
${paths.map(({ fill, d }) => `<path fill="${fill}" d="${d}"/>`).join("\n")}
</g>
</g>`;
  }).join("\n");
}

function loadout(t) {
  const rows = [
    [t.bull, "0x01", "ORCA::FORK", "isolated git worktrees, multiplexed ptys &amp; local ipc"],
    [t.bull, "0x02", "SYS::DARWIN", "native macos apps, 60fps rust daemons &amp; low-level os"],
    [t.crimson, "ERR", "CYSEC::403", "0xOFF &amp;&amp; 0xDEF :: reversing, threat_ops &amp; hardening"],
    [t.bull, "200", "NET::EDGE", "full-stack platforms, edge workers &amp; live webrtc"],
  ];
  return `${frame(t, 330, 438, 410, t.bull)}
<path d="M456 23l9 -6 9 6 -9 6Z M456 28l9 6 9 -6" fill="none" stroke="${t.bull}" stroke-width="1.6"/>
<text class="mono" x="486" y="28" font-size="14" font-weight="bold">LOADOUT <tspan fill="${t.bull}">//</tspan> CODEBOOK</text>
<path d="M452 46.5H834" stroke="${t.line}"/>
${rows.map(([color, badge, title, spec], i) => `<g transform="translate(454 ${67 + i * 41})">
<path d="M0 -12H36V4L31 9H0Z" fill="${color}" fill-opacity=".09" stroke="${color}" stroke-opacity=".7"/>
<text class="mono" x="18" y="2.5" font-size="10.5" text-anchor="middle" fill="${color}" font-weight="bold">${badge}</text>
<text class="mono" x="44" font-size="13.5" font-weight="bold" fill="${i === 2 ? t.crimson : t.bull}">${title}</text>
<text class="mono" x="44" y="16" font-size="11" fill="${t.term}" textLength="${Math.min(334, px(spec.replaceAll("&amp;", "&").length * 6.45))}" lengthAdjust="spacingAndGlyphs">${spec}</text>
</g>`).join("\n")}
${stackTiles(455, 232, 38, { cols: 10, tileW: 33, tileH: 34, rowPitch: 40, iconScale: 0.9 })}`;
}

function arsenal(t) {
  const leds = (id, top, bottom) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="86" x2="0" y2="278">
<stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
</linearGradient>`;
  return svg(t, 330, leds("bull", "#4ade80", "#16a34a") + leds("peak", "#a3ff7a", "#22c55e"), velocity(t) + loadout(t));
}

const spriteUris = new Set(Object.values(sprites).map(({ dataUri }) => dataUri));
mkdirSync(new URL("assets/", root), { recursive: true });
for (const [mode, theme] of Object.entries(themes)) {
  for (const render of [hero, arcade, arsenal]) {
    const path = `assets/${render.name}-${mode}.svg`;
    const markup = render(theme, mode === "dark");
    const broken = findBrokenValue(stripSprites(markup, spriteUris));
    assert(!broken, `${path} would contain the broken value "${broken}"`);
    writeFileSync(new URL(path, root), markup);
    console.log(`Generated ${path}`);
  }
}

// GitHub exposes the picture's HTML alternative to screen readers.
const descriptions = {
  hero: `majin-sajjad@github. Founder and systems architect. Distributed systems, offensive and defensive CySec, macOS and Rust engineering. Capri monitors Orca worktrees. ${number(totals.year)} contributions across ${totals.activeDays} active days in ${year}.`,
  arcade: `Commit grid. Four signals sweep 52 weeks of contributions above the wireframe Orca. The parallel worktree engine runs concurrent panes in isolated sandboxes. In ${year}, ${totals.activeDays} active days, a ${totals.longestStreak}-day best streak and a peak of ${number(totals.peakDay.count)} on ${peakDate}. ${number(totals.rolling12m)} contributions over the last 12 months.`,
  arsenal: `Monthly bullish candlestick chart for ${year}. ${monthly.map(m => m.month + " " + number(m.total)).join(", ")}. ORCA::FORK isolated worktrees, SYS::DARWIN macOS and Rust, CYSEC::403 offensive and defensive security, NET::EDGE distributed platforms and real-time voice.`,
};
const readme = new URL("README.md", root);
const markdown = readFileSync(readme, "utf8");
const updated = markdown.replace(
  /(<img src="assets\/(hero|arcade|arsenal)-light\.svg"[^>]*? alt=")[^"]*"/g,
  (_, prefix, panel) => `${prefix}${descriptions[panel]}"`,
);
const brokenText = findBrokenValue(updated);
assert(!brokenText, `README.md would contain the broken value "${brokenText}"`);
if (updated !== markdown) writeFileSync(readme, updated);
