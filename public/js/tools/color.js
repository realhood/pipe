// Converts between hex, RGB, HSL and OKLCH. OKLCH numbers are from Björn Ottosson's OKLab.

import { quote } from './text.js';

const clamp = value => Math.min(1, Math.max(0, value));
const round = (value, digits) => Number(value.toFixed(digits)) + 0; // + 0 turns -0 into 0
const multiply = (matrix, vector) => matrix.map(row => row.reduce((sum, cell, i) => sum + cell * vector[i], 0));

const toLinear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const fromLinear = value => value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

const RGB_TO_LMS = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]];
const LMS_TO_LAB = [[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]];
const LAB_TO_LMS = [[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.291485548]];
const LMS_TO_RGB = [[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.707614701]];

function rgbToOklch(rgb) {
  const [l, a, b] = multiply(LMS_TO_LAB, multiply(RGB_TO_LMS, rgb.map(toLinear)).map(Math.cbrt));
  const chroma = Math.hypot(a, b);
  return [l, chroma, chroma < 0.0001 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360];
}

function oklchToRgb([l, c, h]) {
  const angle = h * Math.PI / 180;
  const lms = multiply(LAB_TO_LMS, [l, c * Math.cos(angle), c * Math.sin(angle)]).map(value => value ** 3);
  const rgb = multiply(LMS_TO_RGB, lms).map(fromLinear);
  if (rgb.some(value => !(value > -0.002 && value < 1.002))) throw new Error('Hex and RGB cannot show this color. Lower the middle number.');
  return rgb.map(clamp);
}

function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b), range = max - Math.min(r, g, b), l = max - range / 2;
  if (!range) return [0, 0, l];
  const h = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [h * 60, range / (1 - Math.abs(2 * l - 1)), l];
}

const hslToRgb = ([h, s, l]) => [0, 8, 4].map(n => {
  const k = (n + h / 30) % 12;
  return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
});

function parseColor(text) {
  const fail = () => { throw new Error(`${quote(text)} is not a color this can read. ${/^[a-z]+$/i.test(text) ? 'Color names do not work here. ' : ''}Write it like #ff8800, rgb(255 136 0), hsl(32 100% 50%) or oklch(0.7 0.15 60).`); };
  const [, hex] = text.match(/^#?((?:[\da-f]{3,4}){1,2})$/i) ?? [];
  if (hex) {
    const pairs = hex.length < 5 ? [...hex].map(c => c + c) : hex.match(/../g);
    const [r, g, b, alpha = 1] = pairs.map(pair => parseInt(pair, 16) / 255);
    return { rgb: [r, g, b], alpha };
  }
  const [, kind, inside] = text.match(/^(rgb|hsl|oklch)a?\(([^()]*)\)$/i) ?? fail();
  const parts = inside.trim().split(/\s*[,/]\s*|\s+/);
  if (parts.length < 3 || parts.length > 4) fail();
  // Each part is a number or a percentage; `full` is what 100% means.
  const read = (part, full, unit = 1) => {
    const [, number, suffix] = part.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg)?$/i) ?? fail();
    return suffix === '%' ? number / 100 * full : number / unit;
  };
  const hue = part => ((read(part, 360) % 360) + 360) % 360;
  const [a, b, c, alpha = '1'] = parts;
  const rgb = {
    rgb: () => [a, b, c].map(part => clamp(read(part, 1, 255))),
    hsl: () => hslToRgb([hue(a), clamp(read(b, 1, 100)), clamp(read(c, 1, 100))]),
    oklch: () => oklchToRgb([clamp(read(a, 1)), Math.max(0, read(b, 0.4)), hue(c)]),
  }[kind.toLowerCase()]();
  return { rgb, alpha: clamp(read(alpha, 1)) };
}

export function convertColor(line) {
  if (!line.trim()) return line;
  const { rgb, alpha } = parseColor(line.trim().replace(/;$/, ''));
  const bytes = rgb.map(value => Math.round(value * 255));
  const [h, s, l] = rgbToHsl(rgb);
  const [lightness, chroma, hue] = rgbToOklch(rgb);
  const end = alpha < 1 ? ` / ${round(alpha, 3)})` : ')';
  const hex = [...bytes, ...(alpha < 1 ? [Math.round(alpha * 255)] : [])].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return [
    `#${hex}`,
    `rgb(${bytes.join(' ')}${end}`,
    `hsl(${round(h, 1)} ${round(s * 100, 1)}% ${round(l * 100, 1)}%${end}`,
    `oklch(${round(lightness, 5)} ${round(chroma, 5)} ${round(hue, 2)}${end}`,
  ].join('\n');
}
