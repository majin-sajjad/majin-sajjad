/**
 * Checks shared by the generator and the verifier, so both judge the
 * published output by exactly the same rules.
 */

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

// Returns the first broken value in the text, or null.
export function findBrokenValue(content) {
  return content.match(BROKEN_VALUE)?.[0] ?? null;
}
