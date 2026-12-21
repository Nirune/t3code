import * as NodeZlib from "node:zlib";
import { describe, expect, it } from "vite-plus/test";

import {
  colorFromSwatchHref,
  colorSwatchIconUri,
  colorToHex8,
  markdownWithColorSwatches,
  swatchColorText,
} from "./colorSwatches";

describe("colorToHex8", () => {
  it.each([
    ["#fff", "ffffffff"],
    ["#1D4ED8", "1d4ed8ff"],
    ["#0f766e80", "0f766e80"],
    ["#f008", "ff000088"],
    ["rgb(50, 168, 82)", "32a852ff"],
    ["rgba(0 0 0 / 50%)", "00000080"],
    ["hsl(136, 54%, 43%)", "32a952ff"],
    ["hsla(0, 100%, 50%, 0.5)", "ff000080"],
  ])("reads %s", (text, hex8) => expect(colorToHex8(text)).toBe(hex8));

  it.each(["#12", "#12345", "#ggg", "rgb(300, 0, 0)", "hsl(0, 120%, 50%)", "red", "rgb(1,2)"])(
    "rejects %s",
    (text) => expect(colorToHex8(text)).toBeNull(),
  );
});

describe("markdownWithColorSwatches", () => {
  it("links colors in inline code and keeps the text", () => {
    expect(markdownWithColorSwatches("biru `#1D4ED8`, teal `#0f766e`.")).toBe(
      "biru [#1D4ED8](t3-color:1d4ed8ff), teal [#0f766e](t3-color:0f766eff).",
    );
  });

  it("links bare hex with a letter and rgb()/hsl() in prose", () => {
    expect(markdownWithColorSwatches("pakai #32a852 atau rgb(50, 168, 82).")).toBe(
      "pakai [#32a852](t3-color:32a852ff) atau [rgb(50, 168, 82)](t3-color:32a852ff).",
    );
  });

  it("leaves issue numbers, entities, code blocks, links and non-colors alone", () => {
    for (const text of [
      "see #123456 and #2024",
      "&#123abc; entity",
      "```\n#ffffff\n```",
      "[#ffffff](https://example.com)",
      "use `#heading` and `npm run build`",
      "no color here",
    ]) {
      expect(markdownWithColorSwatches(text)).toBe(text);
    }
  });
});

describe("swatch links and icons", () => {
  it("reads the color back from the href", () => {
    expect(colorFromSwatchHref("t3-color:1d4ed8ff")).toBe("1d4ed8ff");
    expect(colorFromSwatchHref("https://example.com")).toBeNull();
    expect(swatchColorText("1d4ed8ff")).toBe("#1d4ed8");
    expect(swatchColorText("1d4ed880")).toBe("#1d4ed880");
  });

  it("draws a valid PNG with the color in the middle", () => {
    const uri = colorSwatchIconUri("32a852ff");
    const png = Buffer.from(uri.replace("data:image/png;base64,", ""), "base64");
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    const idatLength = png.readUInt32BE(33);
    const pixels = NodeZlib.inflateSync(png.subarray(41, 41 + idatLength));
    expect(pixels.length).toBe(32 * (1 + 32 * 4));
    const middle = 16 * (1 + 32 * 4) + 1 + 16 * 4;
    expect([...pixels.subarray(middle, middle + 4)]).toEqual([0x32, 0xa8, 0x52, 255]);
    expect(colorSwatchIconUri("32a852ff")).toBe(uri);
  });
});
