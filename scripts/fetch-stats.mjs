#!/usr/bin/env node
/**
 * Fetches privacy-safe aggregate GitHub contribution stats for majin-sajjad
 * and writes data/stats.json. Never includes private repository or client names.
 */

import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MONTHS, isDirectRun, isYear } from "./guards.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OUT_FILE = resolve(ROOT, "data/stats.json");

const LOGIN = process.env.GH_USERNAME || "majin-sajjad";
const MIN_ACTIVE_DAYS = 14;

// An explicit STATS_YEAR always wins. Without it the current UTC year is used,
// unless it is still too young to fill the profile (see MIN_ACTIVE_DAYS).
// Unset and empty both mean "not given". Anything else must be exactly four
// digits, with no spaces, signs, decimals, exponents or hex.
export function parseStatsYear(raw) {
  if (raw === undefined || raw === "") return null;
  const year = /^\d{4}$/.test(raw) ? Number(raw) : NaN;
  if (!isYear(year)) {
    throw new Error(`STATS_YEAR must be a four-digit year from 2008 to 2100, got ${JSON.stringify(raw)}`);
  }
  return year;
}

function getToken() {
  if (process.env.GH_STATS_TOKEN) return process.env.GH_STATS_TOKEN.trim();
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  return execSync("gh auth token", { encoding: "utf8" }).trim();
}

async function fetchGraphQL(token, query) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "majin-sajjad-profile-generator/1.0",
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

function buildQuery(year) {
  const fromIso = `${year}-01-01T00:00:00Z`;
  const toIso = `${year}-12-31T23:59:59Z`;

  return `{
    user(login: "${LOGIN}") {
      login
      createdAt
      yearCal: contributionsCollection(from: "${fromIso}", to: "${toIso}") {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      rollingCal: contributionsCollection {
        startedAt
        endedAt
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }`;
}

// A new year starts empty. Until it has MIN_ACTIVE_DAYS active days the
// profile keeps showing the last full year instead of a near-zero board.
export function isTooYoung(yearCalendar, today) {
  const activeDays = yearCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date <= today && d.contributionCount > 0).length;
  return !(yearCalendar.totalContributions > 0) || activeDays < MIN_ACTIVE_DAYS;
}

function loadYear(year) {
  return fetchGraphQL(getToken(), buildQuery(year));
}

export async function main({
  now = new Date(),
  explicitYear = parseStatsYear(process.env.STATS_YEAR),
  load = loadYear,
} = {}) {
  if (explicitYear !== null && !isYear(explicitYear)) {
    throw new Error(`explicitYear must be a whole year from 2008 to 2100, got ${JSON.stringify(explicitYear)}`);
  }
  const today = now.toISOString().slice(0, 10);
  let year = explicitYear ?? now.getUTCFullYear();
  let { user } = await load(year);
  if (explicitYear === null && isTooYoung(user.yearCal.contributionCalendar, today)) {
    const prior = (await load(year - 1)).user;
    // A brand-new account has no earlier year worth showing.
    if (prior.yearCal.contributionCalendar.totalContributions > 0) {
      user = prior;
      year -= 1;
    }
  }
  const yearWeeks = user.yearCal.contributionCalendar.weeks;
  const rollingWeeks = user.rollingCal.contributionCalendar.weeks;

  const yearDays = yearWeeks.flatMap((w) => w.contributionDays);
  const pastOrToday = yearDays.filter((d) => d.date <= today);
  // Rolling windows and ongoing streaks can start in the previous year.
  const rollingDays = rollingWeeks.flatMap((w) => w.contributionDays).filter((d) => d.date <= today);

  const activeDays = pastOrToday.filter((d) => d.contributionCount > 0).length;
  const peakDay = pastOrToday.reduce(
    (best, d) => (d.contributionCount > best.contributionCount ? d : best),
    { date: `${year}-01-01`, contributionCount: 0 }
  );

  let longestStreak = 0;
  let running = 0;
  for (const d of pastOrToday) {
    if (d.contributionCount > 0) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }
  // Current streak (walk backward from latest day with activity if today is still in progress)
  let currentStreak = 0;
  const rev = rollingDays.toReversed();
  let startIdx = 0;
  if (rev.length > 1 && rev[0].contributionCount === 0 && rev[1].contributionCount > 0) {
    startIdx = 1;
  }
  for (let i = startIdx; i < rev.length; i++) {
    if (rev[i].contributionCount > 0) currentStreak += 1;
    else break;
  }

  // Monthly totals for the selected year
  const monthly = MONTHS.map((label, idx) => {
    const prefix = `${year}-${String(idx + 1).padStart(2, "0")}`;
    const total = yearDays
      .filter((d) => d.date.startsWith(prefix))
      .reduce((acc, d) => acc + d.contributionCount, 0);
    return { month: label, total };
  });

  // Last 30 days & 7 days velocity
  const last7 = rollingDays.slice(-7).reduce((a, d) => a + d.contributionCount, 0);
  const last30 = rollingDays.slice(-30).reduce((a, d) => a + d.contributionCount, 0);

  const yearTotal = user.yearCal.contributionCalendar.totalContributions;
  const rollingTotal = user.rollingCal.contributionCalendar.totalContributions;
  const avgPerActiveDay = activeDays ? Math.round(yearTotal / activeDays) : 0;

  const endOfYear = new Date(`${year}-12-31T23:59:59Z`);
  const daysLeftInYear = Math.max(0, Math.ceil((endOfYear - now) / 86400000));

  const payload = {
    generatedAt: now.toISOString(),
    login: user.login,
    year,
    totals: {
      year: yearTotal,
      rolling12m: rollingTotal,
      activeDays,
      daysLeftInYear,
      avgPerActiveDay,
      last7Days: last7,
      last30Days: last30,
      longestStreak,
      currentStreak,
      peakDay: {
        date: peakDay.date,
        count: peakDay.contributionCount,
      },
    },
    monthly,
    calendar: {
      // Keep a full rolling board across January 1. The HUD and bars use yearCal.
      weeks: rollingWeeks.map((w) =>
        w.contributionDays.map((d) => ({
          date: d.date,
          count: d.contributionCount,
          level: d.contributionLevel,
        }))
      ),
    },
  };

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `Wrote ${OUT_FILE}: ${year} total=${yearTotal}, rolling=${rollingTotal}, activeDays=${activeDays}, peak=${peakDay.contributionCount} (${peakDay.date}), longestStreak=${longestStreak}d, currentStreak=${currentStreak}d`
  );
}

if (isDirectRun(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
