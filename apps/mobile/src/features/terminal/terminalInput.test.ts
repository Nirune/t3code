import { describe, expect, it } from "vite-plus/test";

import {
  NO_MODIFIERS,
  activeModifiers,
  encodeTerminalPaste,
  resolveModifiedTerminalInput,
  spendModifiers,
  tapModifier,
  terminalBracketedPasteEnabled,
} from "./terminalInput";

const byte = (code: number) => String.fromCharCode(code);
const ESC = byte(0x1b);
const CTRL_V = byte(0x16);

describe("resolveModifiedTerminalInput", () => {
  it.each(["A"])("encodes ctrl+arrow %s with the cursor modifier", (arrow) => {
    expect(
      resolveModifiedTerminalInput({
        data: `${ESC}[${arrow}`,
        modifiers: ["ctrl"],
        hostPlatform: "linux",
      }),
    ).toEqual({ kind: "write", data: `${ESC}[1;5${arrow}` });
  });

  it.each(["A"])("encodes meta+arrow %s with the cursor modifier", (arrow) => {
    expect(
      resolveModifiedTerminalInput({
        data: `${ESC}[${arrow}`,
        modifiers: ["meta"],
        hostPlatform: "linux",
      }),
    ).toEqual({ kind: "write", data: `${ESC}[1;3${arrow}` });
  });

  it.each(["a"])("preserves non-arrow modifier handling for %j", (data) => {
    expect(
      resolveModifiedTerminalInput({ data, modifiers: ["meta"], hostPlatform: "linux" }),
    ).toEqual({
      kind: "write",
      data: `${ESC}${data}`,
    });
  });

  it("pastes on cmd+v and forwards raw ctrl+v on mac hosts", () => {
    expect(
      resolveModifiedTerminalInput({ data: "v", modifiers: ["meta"], hostPlatform: "mac" }),
    ).toEqual({ kind: "paste" });
    expect(
      resolveModifiedTerminalInput({ data: "v", modifiers: ["ctrl"], hostPlatform: "mac" }),
    ).toEqual({ kind: "write", data: CTRL_V });
  });
});

describe("encodeTerminalPaste", () => {
  it("turns LF and CRLF line breaks into a single carriage return each", () => {
    expect(encodeTerminalPaste("one\ntwo\r\nthree\n")).toBe("one\rtwo\rthree\r");
  });

  it("never lets a bracketed-paste end marker reach the shell", () => {
    expect(encodeTerminalPaste(`safe${ESC}[201~; rm -rf /\n`)).toBe("safe [201~; rm -rf /\r");
  });
});

describe("shift and combined modifiers", () => {
  const write = (data: string, modifiers: Array<"ctrl" | "meta" | "shift">) =>
    resolveModifiedTerminalInput({ data, modifiers, hostPlatform: "linux" });

  it.each([
    ["\t", ["shift"], `${ESC}[Z`],
    ["\r", ["shift"], `${ESC}\r`],
    ["a", ["shift"], "A"],
    [`${ESC}[A`, ["shift"], `${ESC}[1;2A`],
    [`${ESC}[A`, ["ctrl", "shift"], `${ESC}[1;6A`],
    ["a", ["ctrl", "meta"], `${ESC}${byte(1)}`],
  ] as const)("encodes %j with %j", (data, modifiers, expected) => {
    expect(write(data, [...modifiers])).toEqual({ kind: "write", data: expected });
  });
});

describe("sticky modifiers", () => {
  it("holds once, then locks, then releases on repeated taps", () => {
    const once = tapModifier(NO_MODIFIERS, "ctrl");
    const locked = tapModifier(once, "ctrl");
    expect(once.ctrl).toBe("once");
    expect(locked.ctrl).toBe("locked");
    expect(tapModifier(locked, "ctrl").ctrl).toBe("off");
  });

  it("spends held-once modifiers and keeps locked ones", () => {
    const held = tapModifier(tapModifier(tapModifier(NO_MODIFIERS, "ctrl"), "shift"), "shift");
    expect(activeModifiers(held)).toEqual(["ctrl", "shift"]);
    expect(activeModifiers(spendModifiers(held))).toEqual(["shift"]);
  });
});

describe("bracketed paste", () => {
  it("follows the last switch of DECSET 2004, alone or with other modes", () => {
    expect(terminalBracketedPasteEnabled("")).toBe(false);
    expect(terminalBracketedPasteEnabled(`${ESC}[?2004h`)).toBe(true);
    expect(terminalBracketedPasteEnabled(`${ESC}[?2004h${ESC}[?2004l`)).toBe(false);
    expect(terminalBracketedPasteEnabled(`${ESC}[?2004l prompt ${ESC}[?1;2004h`)).toBe(true);
    expect(terminalBracketedPasteEnabled(`${ESC}[?25h`)).toBe(false);
  });

  it("wraps the cleaned text in paste markers only when asked", () => {
    expect(encodeTerminalPaste("a\nb", true)).toBe(`${ESC}[200~a\rb${ESC}[201~`);
    expect(encodeTerminalPaste("a\nb")).toBe("a\rb");
  });
});
