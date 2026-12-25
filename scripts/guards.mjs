/**
 * Checks shared by the generator and the verifier, so both judge the
 * published output by exactly the same rules.
 */

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

// True when the given module is the script Node was started with. Both paths
// are resolved through symlinks: Node reports the real path of the module but
// keeps the name it was invoked by, so a plain comparison skips a symlinked run.
export function isDirectRun(moduleUrl) {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

// Month labels are fixed by position. They are never read from the snapshot,
// so a corrupted label cannot reach the charts or the README alt text.
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Removes bundled Capri sprite payloads, which are base64 and can spell any
// word. Only an <image> href that exactly matches a bundled PNG is removed;
// every other payload stays in place and is checked like ordinary markup.
export function stripSprites(content, spriteUris, onForeignImage = () => {}) {
  return content.replace(
    /(<image\b[^>]*?\s(?:xlink:)?href\s*=\s*)(["'])([^"']*)\2/gi,
    (attr, prefix, quote, uri) => {
      if (!uri.startsWith("data:image/png;base64,iVBORw0KGgo") || !spriteUris.has(uri)) {
        onForeignImage(uri);
        return attr;
      }
      return prefix + quote + quote;
    },
  );
}

// A broken number prints as NaN, Infinity or undefined. In SVG it can sit
// directly after a path command (MNaN,10) or before a unit (NaNpx, NaN%),
// so word boundaries alone miss it. Ordinary words that merely contain one
// of the three (NaNo, Infinityx, Infinity-free, undefinedness) are left alone.
const BROKEN = "(?:NaN|Infinity|undefined)";
const UNIT = "(?:px|em|rem|ex|ch|pt|pc|in|cm|mm|vh|vw|vmin|vmax|deg|rad|grad|turn|ms|s|fr|%)";
const BROKEN_VALUE = new RegExp(
  `(?<![A-Za-z])[MLHVCSQTAZmlhvcsqtaz]?${BROKEN}${UNIT}?(?![A-Za-z])(?!-[A-Za-z])`,
);

// Path data holds only command letters and numbers, and the next command may
// follow a number directly (VNaNL260). Inside a d attribute none of the three
// words can be legitimate, so they are matched there with no boundary rule.
const PATH_DATA = /(?<![\w:-])d\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const BROKEN_IN_PATH = new RegExp(BROKEN);

// Returns the first broken value in the text, or null.
export function findBrokenValue(content) {
  for (const [, double, single] of content.matchAll(PATH_DATA)) {
    const broken = (double ?? single).match(BROKEN_IN_PATH);
    if (broken) return broken[0];
  }
  return content.match(BROKEN_VALUE)?.[0] ?? null;
}

// GitHub launched in 2008. The upper bound only rejects obvious typos.
const MIN_YEAR = 2008, MAX_YEAR = 2100;

export function isYear(value) {
  return Number.isInteger(value) && value >= MIN_YEAR && value <= MAX_YEAR;
}

// True for a real calendar date written as YYYY-MM-DD. Date.parse alone
// accepts 2026-02-31 and quietly moves it into March.
export function isCalendarDate(value) {
  if (typeof value !== "string") return false;
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) return false;
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const DAY_MS = 86400000;

// Returns every reason the stats snapshot is unfit to publish. An empty list
// means the snapshot is complete and its figures agree with each other.
export function validateStats(stats) {
  const problems = [];
  if (!isObject(stats)) return ["snapshot must be an object"];
  const { year, totals, monthly, calendar } = stats;

  if (!isYear(year)) problems.push(`year must be a whole year from ${MIN_YEAR} to ${MAX_YEAR}`);

  if (!isObject(totals)) {
    problems.push("totals must be an object");
  } else {
    // rolling12m and currentStreak follow the rolling window, so they are
    // not compared with the calendar-year figures below.
    for (const key of ["year", "rolling12m", "activeDays", "daysLeftInYear", "avgPerActiveDay",
      "last7Days", "last30Days", "longestStreak", "currentStreak"]) {
      if (!isCount(totals[key])) problems.push(`totals.${key} must be a whole number of zero or more`);
    }
    // An empty year would publish a blank profile. The fetcher falls back to
    // the last full year, so zero here means the snapshot is broken.
    if (!(totals.year > 0)) problems.push("totals.year must be greater than zero");
    if (totals.year > 0 && !(totals.activeDays > 0)) {
      problems.push("totals.activeDays must be greater than zero when the year has contributions");
    }
    if (totals.activeDays > 366) problems.push("totals.activeDays cannot exceed 366");
    if (totals.daysLeftInYear > 366) problems.push("totals.daysLeftInYear cannot exceed 366");
    if (totals.longestStreak > 366) problems.push("totals.longestStreak cannot exceed 366");
    if (totals.longestStreak > totals.activeDays) {
      problems.push("totals.longestStreak cannot exceed totals.activeDays");
    }

    const peak = totals.peakDay;
    if (!isObject(peak)) {
      problems.push("totals.peakDay must be an object");
    } else {
      if (!isCount(peak.count)) problems.push("totals.peakDay.count must be a whole number of zero or more");
      if (totals.year > 0 && !(peak.count > 0)) {
        problems.push("totals.peakDay.count must be greater than zero when the year has contributions");
      }
      if (peak.count > totals.year) problems.push("totals.peakDay.count cannot exceed totals.year");
      if (!isCalendarDate(peak.date)) {
        problems.push("totals.peakDay.date must be a real date written as YYYY-MM-DD");
      } else if (isYear(year) && !peak.date.startsWith(`${year}-`)) {
        problems.push(`totals.peakDay.date must fall in ${year}`);
      }
    }
  }

  if (!Array.isArray(monthly) || monthly.length !== 12) {
    problems.push("Expected exactly 12 monthly totals");
  } else {
    monthly.forEach((entry, i) => {
      if (entry?.month !== MONTHS[i]) problems.push(`monthly[${i}].month must be "${MONTHS[i]}"`);
      if (!isCount(entry?.total)) problems.push(`monthly[${i}].total must be a whole number of zero or more`);
    });
    const sum = monthly.reduce((total, entry) => total + (isCount(entry?.total) ? entry.total : 0), 0);
    if (isObject(totals) && isCount(totals.year) && sum !== totals.year) {
      problems.push(`monthly totals add up to ${sum}, not totals.year (${totals.year})`);
    }
  }

  // The generator draws the last 52 weeks, so the board needs 364 days in a row.
  const weeks = calendar?.weeks;
  if (!isObject(calendar) || !Array.isArray(weeks) || !weeks.length) {
    problems.push("calendar.weeks must be a non-empty list");
  } else if (!weeks.every((week) => Array.isArray(week) && week.length)) {
    problems.push("every calendar week must be a non-empty list of days");
  } else {
    const days = weeks.flat();
    const broken = days.findIndex((day) => !isObject(day) || !isCalendarDate(day.date) || !isCount(day.count));
    if (broken !== -1) {
      problems.push(`calendar day ${broken} needs a real date and a whole count of zero or more`);
    } else {
      if (days.length < 364) problems.push("calendar must cover at least 364 days");
      const gap = days.findIndex((day, i) => i && Date.parse(day.date) - Date.parse(days[i - 1].date) !== DAY_MS);
      if (gap !== -1) problems.push(`calendar is not consecutive at ${days[gap].date}`);
    }
  }

  return problems;
}
