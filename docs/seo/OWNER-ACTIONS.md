# Owner actions for the GitHub profile and repo

These are the items that cannot be done from this repository. They live in GitHub settings or on the owner's machine. Everything here follows the privacy rule in `AGENTS.md`: the only public identity is the handle `majin-sajjad`.

## Why these matter

The profile page is rendered by GitHub, so its title, description, share image and structured data come from account and repo settings, not from this repo. Today the page description reads "majin-sajjad has one repository available. Follow their code on GitHub." because the profile bio is empty. The README itself is three images and one line of text, and the images are served from a path that GitHub's robots file blocks, so search engines and AI assistants can only read the alt text.

## Before 2026-12-31

1. **Review and approve the push of `feat/seo-phase1-rollover-guard`.** It keeps the 2026 numbers on screen until 2027 has 14 active days. Without it, the first scheduled run of 2027 publishes an empty profile. `AGENTS.md` forbids pushing without owner approval, so this branch stays local until then.
2. **After the merge, run the workflow once by hand.** In the repo, open Actions, choose "Update profile", and use "Run workflow". Confirm the run is green.
3. **Confirm the live files match the workflow's own commit.** Each run fetches fresh numbers, so the files it publishes will differ from any copy made before the run. If the numbers changed, the run adds a commit titled "chore(profile): refresh contribution stats and visuals". Run `git pull --ff-only`, then compare the raw `README.md` and `assets/hero-dark.svg` on GitHub with the files at that commit (for example by sha256). They should be identical. If the run added no commit, compare with the merge commit instead. To also prove the build is reproducible, run `node scripts/build-profile.mjs` on the pulled commit and check that `git status` stays clean.
4. **Fast-forward the primary checkout.** `~/Projects/personal/majin-sajjad` is on `6563030`, one commit behind `bf06dad` on the remote. Run `git pull --ff-only` there, and again after the merge.

## Profile settings (github.com, Settings, Public profile)

| Setting | Action | Effect |
|---|---|---|
| Bio | Write one plain sentence about the work. Handle only, no personal or client names. | Replaces the generic page description and share description. This is the highest-value change on the list. |
| Website | Optional. Add a public URL only if there is one the handle should be tied to. | The only outbound identity link GitHub shows on a profile. |
| Name | Leave empty. | Keeps the privacy rule intact. Noted so nobody fills it in by habit. |
| Avatar | Confirm the current picture is the intended public image. | The avatar is the share image for the profile URL. It is square (460x460), and GitHub does not allow a wide card for profiles. |

## Repo settings (the `majin-sajjad/majin-sajjad` repo)

| Setting | Action | Effect |
|---|---|---|
| Social preview | Upload a 1280x640 image, for example a still of the hero panel. | Links to the repo show the hero instead of GitHub's auto-generated card. |
| Topics | Add a few, such as `github-profile`, `profile-readme`, `svg`, `svg-animation`. | Makes the repo findable through GitHub topic pages. |
| Pin | Pin this repo on the profile. | The repo list no longer depends on the lazy-loaded "Popular repositories" block. |

## Decision recorded in this branch

The hero bubble used to read "+18,074 commits". The number is GitHub contributions (commits, pull requests, issues and reviews), so the label now reads "contribs". The full word "contributions" is 30 characters and only fits the bubble when the text is squeezed; "contribs" fits at natural width with no layout change. To prefer the old wording, revert the single commit `fix(hero): align hero label with contributions metric`.

## Optional follow-ups (Phase 2)

Each of these changes something visible or needs a judgment call, so none is done yet.

1. **Reserve image height.** The three README images have a width but no height, so the page shifts as they load. Adding `height` may leave blank space on narrow phones if GitHub does not scale it. Test on desktop and a phone before adopting.
2. **Add a short text summary.** A collapsed `<details>` block under the footer with two or three plain sentences and the stack list would give search engines and AI assistants real text without moving the panels.
3. **Name the company in the hero alt text.** The founder credit is approved inside the hero image only. Extending it to the alt text would need the verifier's hero exception widened to `README.md`.
4. **The "60fps" figure.** It appears twice in the panels. Keep it if there is a measurement to point to; otherwise drop the number and keep the rest of the line.
5. **Title-bar dash.** The terminal title in the hero uses a long dash. Swap it for a hyphen or colon if the house punctuation rule should apply to terminal chrome.
6. **Sprite recompression.** The Capri sprites are about 250 KB of the 317 KB hero. Lossless PNG recompression could trim that. Gate it on a pixel-for-pixel comparison.
7. **A separate website.** A site on its own domain is where a share card, structured data, a sitemap and `llms.txt` would apply. That would be a new project, not a change to this repo.

## Accepted as is

Animations keep playing when a visitor has "reduce motion" turned on. This is a deliberate design choice and the verifier enforces it. It is listed here only so a future audit does not reopen it by accident.
