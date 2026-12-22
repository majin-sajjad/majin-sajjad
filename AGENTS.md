# majin-sajjad — GitHub Profile Repository Contract

This repo (`majin-sajjad/majin-sajjad`) renders the public GitHub profile README at `https://github.com/majin-sajjad`.

## Hard Public Privacy Firewall (Non-Negotiable)

Because this repository MUST be **Public** on GitHub:
- **Allowed public identity:** `majin-sajjad` only. Keep personal names private. The approved founder credit in the hero is the sole company-name exception. Capri, Orca, and general technical domains may appear.
- **Strictly FORBIDDEN anywhere in `README.md`, SVGs, scripts, workflows, or comments:**
  - Any private client names, customer brands, stealth/storefront brands, private repository names, personal emails, phone numbers, addresses, or API tokens.
  - Keep `scripts/verify-svgs.mjs` using hashed/abstract checks — never embed plaintext restricted names in public source code.

## GitHub SVG Rendering Rules (Pure Native SVG Only)

GitHub serves README images through its Camo proxy inside `<img>` / `<picture>` tags with strict CSP:
- **Use ONLY pure native SVG elements:** `<svg>`, `<defs>`, `<style>`, `<rect>`, `<circle>`, `<path>`, `<polygon>`, `<line>`, `<polyline>`, `<text>`, `<tspan>`, `<title>`, `<g>`, `<image href="data:image/png;base64,...">`, `<linearGradient>`, `<radialGradient>`, `<filter>`, `<clipPath>`, CSS `@keyframes`, and SMIL (`<animate>`, `<animateTransform>`).
- **NEVER use:** `<script>`, `<foreignObject>`, inline `on*=` attributes, CSS `@import`, or external `http(s)://` URLs/fonts inside SVGs.
- **Data URI sprites:** Embedded Capri PNG sprites come from `data/capri-sprites.json` (`data:image/png;base64,...`), which GitHub renders cleanly inside `<img>` with zero external requests. Keep each output SVG cleanly under `900 KB` (target `< 360 KB`).
- **Dark + Light theme support:** Provide dark AND light SVG variants via `<picture>` (`<source media="(prefers-color-scheme: dark)">` and `<source media="(prefers-color-scheme: light)">`) so the profile looks intentional in BOTH GitHub Dark (`#0d1117`) and GitHub Light (`#ffffff`).
- **Width:** Design primary SVGs for GitHub's `896px` README container (`viewBox="0 0 848 ..."`).

## Data & Scripts

- `data/stats.json`: Live privacy-safe contribution snapshot.
- `data/capri-sprites.json`: Pre-optimized `220x220` transparent Capri pose sprites (`pose-sit-edge`, `pose-dock-left`, `pose-dock-right`, `pose-sleep`, `pose-crouch`, `body-attentive`, `body-blink-closed`, `body-happy`, `body-mouth-wide`) as PNG data URIs.
- `node scripts/fetch-stats.mjs`: Refreshes `data/stats.json` from GitHub GraphQL.
- `node scripts/build-profile.mjs`: Pure Node 22+ generator reading `data/stats.json`, `data/capri-sprites.json`, and `data/stack-icons.json` and deterministically emitting dark + light SVGs into `assets/`.
- `node scripts/verify-svgs.mjs`: Must exit `0` with zero issues before committing.
- `node scripts/serve-preview.mjs --port <port>`: Local GitHub-accurate preview server (`?theme=dark` and `?theme=light`).

## Git Rules
- Commit strictly as `majin-sajjad <215594492+majin-sajjad@users.noreply.github.com>` with zero AI attribution/footers.
- Never `git push` or create remote GitHub repos without explicit owner approval.
