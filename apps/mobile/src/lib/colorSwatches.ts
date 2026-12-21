import type { Nodes } from "mdast";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { splitLeadingBom } from "./markdownDocument";

const parser = unified().use(remarkParse);

const SWATCH_SCHEME = "t3-color:";
// Skips the parse for the many messages that hold no color.
const MAY_HOLD_COLOR = /#[0-9a-f]{3}|(?:rgb|hsl)a?\(/i;
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const NUMBER = String.raw`(\d*\.?\d+)`;
const ALPHA = String.raw`(?:\s*[,/]\s*(\d*\.?\d+%?))?\s*\)$`;
const RGB = new RegExp(
  String.raw`^rgba?\(\s*${NUMBER}\s*[,\s]\s*${NUMBER}\s*[,\s]\s*${NUMBER}${ALPHA}`,
  "i",
);
const HSL = new RegExp(
  String.raw`^hsla?\(\s*(-?\d*\.?\d+)(?:deg)?\s*[,\s]\s*${NUMBER}%\s*[,\s]\s*${NUMBER}%${ALPHA}`,
  "i",
);
// Bare hex in prose must be 6 or 8 digits with a letter, so `#123456` or `#2024` stays an issue
// number. Inside inline code any valid color counts.
const COLOR_IN_TEXT =
  /(?<![\w#&])(?:#(?:[0-9a-f]{8}|[0-9a-f]{6})(?!\w)|(?:rgba?|hsla?)\([^()\n]{5,40}\))/gi;

const byte = (value: number) => Math.round(Math.min(255, Math.max(0, value)));
const hex2 = (value: number) => byte(value).toString(16).padStart(2, "0");

function parseAlpha(value: string | undefined): number {
  if (value === undefined) return 1;
  const alpha = value.endsWith("%") ? Number.parseFloat(value) / 100 : Number.parseFloat(value);
  return Math.min(1, Math.max(0, alpha));
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = Math.min(1, s / 100);
  const light = Math.min(1, l / 100);
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (t: number) => {
    const x = (t + 1) % 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [channel(hue + 1 / 3) * 255, channel(hue) * 255, channel(hue - 1 / 3) * 255];
}

/** A CSS color (`#rgb[a]`, `#rrggbb[aa]`, `rgb[a](…)`, `hsl[a](…)`) as `rrggbbaa`, else null. */
export function colorToHex8(text: string): string | null {
  const value = text.trim();
  if (HEX.test(value)) {
    let digits = value.slice(1).toLowerCase();
    if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join("");
    return digits.padEnd(8, "f");
  }
  const rgb = RGB.exec(value);
  if (rgb) {
    const channels = [rgb[1]!, rgb[2]!, rgb[3]!].map(Number.parseFloat);
    if (channels.some((channel) => channel > 255)) return null;
    return channels.map(hex2).join("") + hex2(parseAlpha(rgb[4]) * 255);
  }
  const hsl = HSL.exec(value);
  if (hsl) {
    const [h, s, l] = [hsl[1]!, hsl[2]!, hsl[3]!].map(Number.parseFloat) as [
      number,
      number,
      number,
    ];
    if (s > 100 || l > 100) return null;
    return hslToRgb(h, s, l).map(hex2).join("") + hex2(parseAlpha(hsl[4]) * 255);
  }
  return null;
}

const escapeLinkText = (text: string) => text.replace(/[\\[\]&<*_`]/g, "\\$&");
const swatchLink = (text: string, hex8: string) =>
  `[${escapeLinkText(text)}](${SWATCH_SCHEME}${hex8})`;

/**
 * Colors in inline code, and hex or `rgb()`/`hsl()` colors in prose, become links the renderer
 * shows with a swatch in front (see `colorSwatchHref`). Colors inside links and code blocks stay.
 */
export function markdownWithColorSwatches(markdown: string): string {
  if (!MAY_HOLD_COLOR.test(markdown)) return markdown;
  const [bom, source] = splitLeadingBom(markdown);
  const edits: Array<{ start: number; end: number; content: string }> = [];
  const visit = (node: Nodes) => {
    if (node.type === "link" || node.type === "linkReference") return;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (node.type === "inlineCode") {
      const text = node.value.trim();
      const hex8 = colorToHex8(text);
      if (hex8 !== null && start !== undefined && end !== undefined && !/[\r\n]/.test(text)) {
        edits.push({ start, end, content: swatchLink(text, hex8) });
      }
    } else if (node.type === "text") {
      // Source offsets only line up for text that needs no escape or entity decoding.
      if (start === undefined || end === undefined || source.slice(start, end) !== node.value)
        return;
      for (const match of node.value.matchAll(COLOR_IN_TEXT)) {
        const text = match[0];
        const hex8 = colorToHex8(text);
        if (hex8 === null || (text.startsWith("#") && !/[a-f]/i.test(text))) continue;
        edits.push({
          start: start + match.index,
          end: start + match.index + text.length,
          content: swatchLink(text, hex8),
        });
      }
    } else if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(parser.parse(source));
  if (edits.length === 0) return markdown;

  let result = bom;
  let offset = 0;
  for (const { start, end, content } of edits) {
    result += source.slice(offset, start) + content;
    offset = end;
  }
  return result + source.slice(offset);
}

/** The `rrggbbaa` a swatch link stands for, else null. */
export function colorFromSwatchHref(href: string): string | null {
  return href.startsWith(SWATCH_SCHEME) && /^[0-9a-f]{8}$/.test(href.slice(SWATCH_SCHEME.length))
    ? href.slice(SWATCH_SCHEME.length)
    : null;
}

/** `#rrggbb`, or `#rrggbbaa` when the color is see-through, for copying. */
export function swatchColorText(hex8: string): string {
  return `#${hex8.endsWith("ff") ? hex8.slice(0, 6) : hex8}`;
}

const SIZE = 32;
const RADIUS = 7;
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const value of bytes) crc = CRC_TABLE[(crc ^ value) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const value of bytes) {
    a = (a + value) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

const swatchIcons = new Map<string, string>();

/**
 * A small rounded square in the color, as a PNG data URI for a link icon. Drawn by hand with
 * stored (uncompressed) deflate so no image asset or library is needed; see-through colors are
 * shown over mid gray, and a thin gray edge keeps white and black visible on either theme.
 */
export function colorSwatchIconUri(hex8: string): string {
  const cached = swatchIcons.get(hex8);
  if (cached !== undefined) return cached;
  const [r, g, b, alpha] = [0, 2, 4, 6].map((i) => Number.parseInt(hex8.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
    number,
  ];
  const a = alpha / 255;
  const raw = new Uint8Array(SIZE * (1 + SIZE * 4));
  const half = SIZE / 2;
  for (let y = 0; y < SIZE; y += 1) {
    const row = y * (1 + SIZE * 4);
    for (let x = 0; x < SIZE; x += 1) {
      const qx = Math.abs(x + 0.5 - half) - (half - RADIUS);
      const qy = Math.abs(y + 0.5 - half) - (half - RADIUS);
      const distance =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - RADIUS;
      const coverage = Math.min(1, Math.max(0, 0.5 - distance));
      const edge = Math.min(1, Math.max(0, distance + 2)) * 0.6;
      const mix = (channel: number) => channel * a + 128 * (1 - a);
      const pixel = row + 1 + x * 4;
      raw[pixel] = byte(mix(r) * (1 - edge) + 128 * edge);
      raw[pixel + 1] = byte(mix(g) * (1 - edge) + 128 * edge);
      raw[pixel + 2] = byte(mix(b) * (1 - edge) + 128 * edge);
      raw[pixel + 3] = byte(coverage * 255);
    }
  }

  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, SIZE);
  headerView.setUint32(4, SIZE);
  header.set([8, 6, 0, 0, 0], 8);
  // zlib header, one final stored block, then the Adler-32 of the data.
  const zlib = new Uint8Array(2 + 5 + raw.length + 4);
  const zlibView = new DataView(zlib.buffer);
  zlib.set([0x78, 0x01, 0x01], 0);
  zlibView.setUint16(3, raw.length, true);
  zlibView.setUint16(5, ~raw.length & 0xffff, true);
  zlib.set(raw, 7);
  zlibView.setUint32(7 + raw.length, adler32(raw));
  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlib),
    pngChunk("IEND", new Uint8Array(0)),
  ];
  let binary = "";
  for (const part of parts) for (const value of part) binary += String.fromCharCode(value);
  const uri = `data:image/png;base64,${btoa(binary)}`;
  swatchIcons.set(hex8, uri);
  return uri;
}
