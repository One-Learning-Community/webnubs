// WCAG 2.1's contrast ratio, for the Theme section's warning. Only colours whose value is
// known without a page are measured: hexadecimal and fully opaque `rgb()`. A system colour,
// `transparent` or a translucent colour depends on what is behind it, so it gets no ratio, and
// therefore no warning, rather than a wrong one.

/**
 * @param {string} value
 * @returns {[number, number, number] | null} The channels, 0–255.
 */
function channels(value) {
  const text = String(value).trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g);
    return /** @type {[number, number, number]} */ (digits.map((d) => parseInt(d, 16)));
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(
    text,
  );
  if (rgb) {
    const alpha = rgb[4];
    if (alpha !== undefined && alpha !== '1' && alpha !== '100%') return null;
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

/** Relative luminance, WCAG 2.1. */
const luminance = ([r, g, b]) => {
  const linear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

/**
 * @param {string} a
 * @param {string} b
 * @returns {number | null} The ratio, from 1 to 21, or null when either colour can't be known.
 */
export function contrastRatio(a, b) {
  const first = channels(a);
  const second = channels(b);
  if (first === null || second === null) return null;
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}
