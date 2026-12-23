#!/usr/bin/env node
/**
 * Strict GitHub README SVG sanitizer & compatibility validator.
 * Verifies every SVG in assets/ is pure native SVG safe for GitHub <img>/<picture> rendering:
 * - Valid <svg> root with explicit viewBox and width/height
 * - Zero <script>, zero <foreignObject>, zero inline JS event handlers (on*=)
 * - Zero external http(s):// fetches or @import rules (blocked by GitHub CSP/Camo)
 * - Zero banned private/client terms (strict public privacy firewall), docs/ included
 * - Zero NaN, Infinity or undefined in published output, and a sane stats snapshot
 */

import { hash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const panels = { hero: 530, arcade: 360, arsenal: 330 };
const themes = ["dark", "light"];

// Store SHA-256 digests of lowercase names with punctuation and spaces removed.
// The longest entry spans 17 letters. Short acronyms require word boundaries.
const restricted = new Set([
  "323ce6094542f195fe9a34f8f04e48d51fb7bb5461a9d1839b9cfa5272044bef",
  "609d6d0cd810fb735b69500439c65426168528816ca46d54e2d08cefca2c93fb",
  "23661ebec0d785b2f26aae81a86c556db678fb85bdb9ea2622297472ebaaa43d",
  "22af93e7e0ee8135ad6410e3c5c9b8c0d070d6f08727a8307526c3905cad2248",
  "06ffdf2fd28115b568e2bd86dd082ee6a7e5f42cae12888f2d68820c3a5808cf",
  "80e29aac529def1cb1e5ec6f2a5c4d37ef28b7cc5d0e5cb555bc0d4345f0bdd2",
  "ff4bfa64415bc4dd837d96cdfeeb6ceb48653595c20a73a0fbf1f05fa6933add",
  "1265732d885b8ee5fdebabb9759b851c1dab55927a110e779755ea0125db3a9c",
  "d1ddbf70949fb22b3f74754b0d225a01bb8227d81f86f389ca5c59947302b8b6",
  "4c8c921afe004b9954f8b84ff5e46b5a5bb971002854dd5221e0577542027fa5",
  "342d8f44e45373ae725f3ab4aff39720fd0a45935a6dc5b32af1506b71e4ddb9",
  "bf81bf5c53b9d2d37460a727fba0dc0ac7fe066537677ea74c09381ee38da099",
  "573282f4ac822c6e5c7feb00e8aabc9539b331d0e64bc7c95ec619f3bd3712d4",
  "8f42bfdb56e8f1706db83b44d753f72a49d79fc64ec808d7b4ca6d5f87bf50d3",
  "45da159b1cb09711397b625b12df21b1cf42d7a5cfc5b93af4a8248002242294",
  "b5374df3e11ee04113cca14e4d704eb1ca1102fb65bdaba5801025b9e73e308c",
  "3ad1a1782fdac811f686a8b11015e1e1b28ef428a9fdab46e526d7e15a9b4f24",
  "df6ffa97d13bad4ba5aee9f5e4c926cb7308eb481fbaa98aaa868cb9a1f6218b",
  "bf25637b0f73fbd84a9f247c78a6a96c0f785ef0ed8b8e9557f13daf002ee999",
  "ac10c9ff10665272807d52d5b617c9dca8c9852165d8cc582b31ad49cda079d5",
  "95b941a0ac6828905ef9007b51df2e192be9872770ee2f35f727d69e9cb65884",
  "7b3917de4cd722ef2376114f144c039b282e40a9584326da6e1f4be7962efef6",
  "18051bd389bdeae0a39f5f27e44fdd486e20e92a1d0fb81d933d9f31665a3cab",
  "2e0af263c88c69ecc23a51a76b7a2442ed6a9dff080f275a27ec486d1a0e0148",
  "5f424cc747471b9ddd1b49dc41dec3239cd96662d5ae94c4f4ad5821814040a2",
  "f8dcb34308e5c69f46a33cafa62bd922476b18c78a114eb144e34a5e374f7d60",
  "73984b27088dd0b041419e14a76602c0bb421798764489ca5fbdac3a046bf066",
]);

function checkPrivacy(file, content, issues) {
  // The public credit is authorized only in the hero and its generator.
  if (file === "scripts/build-profile.mjs" || /^assets\/hero-(dark|light)\.svg$/.test(file)) {
    const credit = "40356df72fa6795606bc53b4f7e86e0d2de29d88678fa8e7f5a6fe8b5ba8b415";
    content = content.replace(/founder \/\/ [A-Za-z]+ [A-Za-z]+ \[0x01\]/,
      line => hash("sha256", line) === credit ? " " : line);
  }
  // Only the exact, lowercase public handle may contain the private name.
  const phrases = content.replace(/(?<!\w)majin-sajjad\b/g, " ").toLowerCase().match(/[a-z]+(?:[ _-]+[a-z]+)*/g) ?? [];
  for (const phrase of new Set(phrases)) {
    const words = phrase.split(/[ _-]+/);
    const compact = words.join("");
    const matches = word => restricted.has(hash("sha256", word));
    let found = words.some(word => word.length <= 3 && matches(word));
    for (let start = 0; !found && start < compact.length; start++) {
      for (let end = start + 4; end <= Math.min(start + 17, compact.length); end++) {
        if (matches(compact.slice(start, end))) {
          found = true;
          break;
        }
      }
    }
    if (found) {
      issues.push({ file, message: "Restricted name found" });
      return;
    }
  }
}

function walk(dir, extension, out = []) {
  try {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, ent.name);
      if (ent.isDirectory()) walk(p, extension, out);
      else if (ent.isFile() && ent.name.endsWith(extension)) out.push(p);
    }
  } catch {
    // The directory may not exist yet.
  }
  return out;
}

// A broken number must never reach the public profile. Callers strip sprite
// payloads first, because base64 can spell any of these words.
function checkValues(file, content, issues) {
  const bad = content.match(/\b(?:NaN|Infinity|undefined)\b/);
  if (bad) issues.push({ file, message: `Output contains "${bad[0]}"` });
}

function checkStats(rootDir, issues) {
  const file = "data/stats.json";
  let stats;
  try {
    stats = JSON.parse(readFileSync(join(rootDir, file), "utf8"));
  } catch {
    issues.push({ file, message: "Missing or unreadable stats snapshot" });
    return;
  }
  const { totals = {}, monthly } = stats;
  const fail = message => issues.push({ file, message });
  const counts = {
    "totals.year": totals.year,
    "totals.rolling12m": totals.rolling12m,
    "totals.activeDays": totals.activeDays,
    "totals.longestStreak": totals.longestStreak,
    "totals.peakDay.count": totals.peakDay?.count,
  };
  if (!Number.isInteger(stats.year)) fail("year must be a whole number");
  if (!Array.isArray(monthly) || monthly.length !== 12) {
    fail("Expected exactly 12 monthly totals");
  } else {
    monthly.forEach((entry, i) => { counts[`monthly[${i}].total`] = entry?.total; });
  }
  for (const [name, value] of Object.entries(counts)) {
    if (!Number.isFinite(value) || value < 0) fail(`${name} must be a finite, non-negative number`);
  }
  // An empty year would publish a blank profile. The fetcher falls back to
  // the last full year, so zero here means the snapshot is broken.
  if (!(totals.year > 0)) fail("totals.year must be greater than zero");
  if (Number.isNaN(Date.parse(totals.peakDay?.date))) fail("totals.peakDay.date must be a date");
}

export function auditRepo(rootDir = ROOT) {
  const issues = [];
  const svgs = walk(join(rootDir, "assets"), ".svg");
  checkStats(rootDir, issues);
  const expected = new Map();
  for (const [panel, height] of Object.entries(panels)) {
    for (const theme of themes) {
      const file = join("assets", panel + "-" + theme + ".svg");
      expected.set(file, height);
      if (!svgs.includes(join(rootDir, file))) issues.push({ file, message: "Missing panel" });
    }
  }
  const bundle = join(rootDir, "data/capri-sprites.json");
  const sprites = existsSync(bundle) ? JSON.parse(readFileSync(bundle, "utf8")).sprites : {};
  const spriteUris = new Set(Object.values(sprites).map(({ dataUri }) => dataUri));

  for (const file of readdirSync(join(rootDir, "scripts")).filter(name => name.endsWith(".mjs"))) {
    const rel = join("scripts", file);
    checkPrivacy(rel, readFileSync(join(rootDir, rel), "utf8"), issues);
  }
  for (const file of walk(join(rootDir, "docs"), ".md")) {
    const rel = file.slice(rootDir.length + 1);
    checkPrivacy(rel, readFileSync(file, "utf8"), issues);
  }

  const readmePath = join(rootDir, "README.md");
  try {
    const readme = readFileSync(readmePath, "utf8");
    checkPrivacy("README.md", readme, issues);
    checkValues("README.md", readme, issues);
    const pictures = readme.match(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi) ?? [];
    if (pictures.length !== Object.keys(panels).length) {
      issues.push({ file: "README.md", message: "Expected one picture per panel" });
    }
    Object.keys(panels).forEach((panel, i) => {
      const picture = pictures[i] ?? "";
      const sources = picture.match(/<source\b[^>]*>/gi) ?? [];
      const base = "assets/" + panel + "-";
      const paired = themes.every(theme => sources.some(source =>
        source.includes('media="(prefers-color-scheme: ' + theme + ')"') &&
        source.includes('srcset="' + base + theme + '.svg"')));
      if (!paired || !picture.includes('<img src="' + base + 'light.svg"')) {
        issues.push({ file: "README.md", message: "Check theme sources and fallback for " + panel });
      }
    });
    if (/<script\b/i.test(readme)) {
      issues.push({ file: "README.md", message: "Inline <script> tag is stripped by GitHub" });
    }
  } catch {
    issues.push({ file: "README.md", message: "README.md missing" });
  }

  for (const file of svgs) {
    const rel = file.slice(rootDir.length + 1);
    const content = readFileSync(file, "utf8");
    const height = expected.get(rel);
    if (!height) {
      issues.push({ file: rel, message: "Unexpected SVG asset" });
    }

    if (!/<svg\b[^>]*>/i.test(content) || !/<\/svg>\s*$/i.test(content.trim())) {
      issues.push({ file: rel, message: "Missing valid <svg>...</svg> envelope" });
    }
    const root = content.match(/<svg\b[^>]*>/i)?.[0] ?? "";
    if (height && (!root.includes('viewBox="0 0 848 ' + height + '"') ||
        !root.includes('width="848"') || !root.includes('height="' + height + '"'))) {
      issues.push({ file: rel, message: "Unexpected panel dimensions or viewBox" });
    }
    if (/@media[^{]*prefers-reduced-motion/i.test(content)) {
      issues.push({ file: rel, message: "Keep profile animations active in both motion modes" });
    }
    if (!/\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/.test(content)) {
      issues.push({ file: rel, message: 'Missing xmlns="http://www.w3.org/2000/svg"' });
    }
    if (/<script\b/i.test(content)) {
      issues.push({ file: rel, message: "<script> is blocked inside GitHub SVG <img>" });
    }
    if (/<foreignObject\b/i.test(content)) {
      issues.push({ file: rel, message: "<foreignObject> breaks/strips in GitHub Camo & Safari <img> rendering — use pure native SVG" });
    }
    // Compressed PNG bytes can spell arbitrary words. Only exempt exact matches
    // to the bundled artwork inside an image href, never text or comments.
    const markup = content.replace(
      /(<image\b[^>]*?\s(?:xlink:)?href\s*=\s*)(["'])([^"']*)\2/gi,
      (attr, prefix, quote, uri) => {
        if (!uri.startsWith("data:image/png;base64,iVBORw0KGgo") || !spriteUris.has(uri)) {
          issues.push({ file: rel, message: "Image source is not a bundled Capri sprite" });
          return attr;
        }
        return prefix + quote + quote;
      },
    );
    if (/\bon[a-z]+\s*=/i.test(content)) {
      issues.push({ file: rel, message: "Inline event handler (on*=) is stripped by GitHub" });
    }
    if (/@import\b/i.test(content)) {
      issues.push({ file: rel, message: "CSS @import is blocked inside SVG <img> on GitHub" });
    }
    // Check for external http(s) URLs other than standard XML namespaces
    const urls = content.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
    for (const u of urls) {
      if (
        u === "http://www.w3.org/2000/svg" ||
        u === "http://www.w3.org/1999/xlink" ||
        u.startsWith("http://www.w3.org/")
      ) {
        continue;
      }
      issues.push({ file: rel, message: `External URL inside SVG (${u}) is blocked inside <img> on GitHub` });
    }
    if (Buffer.byteLength(content) >= 900_000) {
      issues.push({ file: rel, message: "SVG must be smaller than 900 KB" });
    }
    checkPrivacy(rel, markup, issues);
    checkValues(rel, markup, issues);
  }

  return { svgCount: svgs.length, issues };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = auditRepo(ROOT);
  if (res.issues.length) {
    console.error(`SVG/Privacy audit FAILED (${res.issues.length} issue(s) across ${res.svgCount} SVGs):`);
    for (const i of res.issues) console.error(`  - ${i.file}: ${i.message}`);
    process.exit(1);
  }
  console.log(`SVG/Privacy audit PASSED (${res.svgCount} SVG(s) verified GitHub-native & privacy-clean).`);
}
