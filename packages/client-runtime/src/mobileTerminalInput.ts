import {
  chunkTerminalWrite,
  terminalWritePhase,
  type ExecutionEnvironmentPlatformOs,
  type TerminalWriteInput,
} from "@t3tools/contracts";

export type PendingModifier = "ctrl" | "meta" | "shift";
/** One tap holds a modifier for the next key, a second tap locks it, a third releases it. */
export type ModifierLevel = "off" | "once" | "locked";
export type TerminalModifiers = Readonly<Record<PendingModifier, ModifierLevel>>;

export const NO_MODIFIERS: TerminalModifiers = { ctrl: "off", meta: "off", shift: "off" };

export function tapModifier(
  modifiers: TerminalModifiers,
  modifier: PendingModifier,
): TerminalModifiers {
  const level = modifiers[modifier];
  return {
    ...modifiers,
    [modifier]: level === "off" ? "once" : level === "once" ? "locked" : "off",
  };
}

/** Held-once modifiers are spent by a key; locked ones stay. */
export function spendModifiers(modifiers: TerminalModifiers): TerminalModifiers {
  return {
    ctrl: modifiers.ctrl === "once" ? "off" : modifiers.ctrl,
    meta: modifiers.meta === "once" ? "off" : modifiers.meta,
    shift: modifiers.shift === "once" ? "off" : modifiers.shift,
  };
}

export function activeModifiers(modifiers: TerminalModifiers): ReadonlyArray<PendingModifier> {
  return (["ctrl", "meta", "shift"] as const).filter((modifier) => modifiers[modifier] !== "off");
}
export type HostPlatform = "mac" | "linux" | "windows" | "unknown";

type ModifiedTerminalInput =
  | { readonly kind: "write"; readonly data: string }
  | { readonly kind: "paste" };

const UNSAFE_PASTE_BYTES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function applyCtrlModifier(input: string): string {
  const firstCharacter = input[0];
  if (!firstCharacter) {
    return input;
  }

  const lowerCharacter = firstCharacter.toLowerCase();
  if (lowerCharacter >= "a" && lowerCharacter <= "z") {
    return String.fromCharCode(lowerCharacter.charCodeAt(0) - 96);
  }

  if (firstCharacter === "@" || firstCharacter === " ") return "\u0000";
  if (firstCharacter === "[") return "\u001b";
  if (firstCharacter === "\\") return "\u001c";
  if (firstCharacter === "]") return "\u001d";
  if (firstCharacter === "^") return "\u001e";
  if (firstCharacter === "_") return "\u001f";
  if (firstCharacter === "?") return "\u007f";

  return input;
}

/** Use the device clipboard for host paste chords; forwarding Ctrl+V to PowerShell pastes the host clipboard. */
export function resolveModifiedTerminalInput(input: {
  readonly data: string;
  readonly modifiers: ReadonlyArray<PendingModifier>;
  readonly hostPlatform: HostPlatform;
}): ModifiedTerminalInput {
  const { data, modifiers } = input;
  const ctrl = modifiers.includes("ctrl");
  const meta = modifiers.includes("meta");
  const shift = modifiers.includes("shift");
  const pasteModifier: PendingModifier = input.hostPlatform === "mac" ? "meta" : "ctrl";
  if (modifiers.length === 1 && modifiers[0] === pasteModifier && data.toLowerCase() === "v") {
    return { kind: "paste" };
  }

  // xterm's modifier code: 1 plus shift 1, alt 2, ctrl 4.
  if (/^\u001b\[[ABCD]$/.test(data)) {
    const code = 1 + (shift ? 1 : 0) + (meta ? 2 : 0) + (ctrl ? 4 : 0);
    return { kind: "write", data: `\u001b[1;${code}${data[2]}` };
  }
  if (data === "\t" && shift) {
    return { kind: "write", data: `${meta ? "\u001b" : ""}\u001b[Z` };
  }
  // Return alone has no shifted code; shells and agent prompts read Alt-Return as a line break.
  if (data === "\r" && (shift || meta)) return { kind: "write", data: "\u001b\r" };

  let output = data;
  if (shift && output.length === 1) output = output.toUpperCase();
  if (ctrl) output = applyCtrlModifier(output);
  if (meta) output = `\u001b${output}`;
  return { kind: "write", data: output };
}

/**
 * Whether the shell last asked for bracketed paste (DECSET 2004). Shells such as fish turn it on at
 * every prompt and off while a command runs, so the last switch in the output is the current one.
 */
export function terminalBracketedPasteEnabled(output: string): boolean {
  let enabled = false;
  for (const [, params = "", final] of output.matchAll(/\u001b\[\?([0-9;]*)([hl])/g)) {
    if (params.split(";").includes("2004")) enabled = final === "h";
  }
  return enabled;
}

/** Strips unsafe controls and uses CR, since raw-mode TUIs read LF as Ctrl+J. Bracketed, a shell shows the text instead of running each line. */
export function encodeTerminalPaste(text: string, bracketed = false): string {
  const body = text.replace(UNSAFE_PASTE_BYTES, " ").replace(/\r\n|\n/g, "\r");
  return bracketed ? `\u001b[200~${body}\u001b[201~` : body;
}

/** Returns null for unknown OSes so callers can try weaker signals. */
export function hostPlatformFromOs(os: ExecutionEnvironmentPlatformOs | null): HostPlatform | null {
  if (os === "darwin") return "mac";
  if (os === "linux") return "linux";
  if (os === "windows") return "windows";
  return null;
}

type WriteChunk = (data: string, phase?: TerminalWriteInput["plainWrite"]) => Promise<boolean>;

interface TerminalPasteInput {
  readonly readText: () => Promise<string>;
  /** Read once the text is in hand, since the shell's mode can change while the clipboard is read. */
  readonly bracketed?: () => boolean;
  readonly write: WriteChunk;
  readonly onReadError: (cause: unknown) => void;
}

interface TerminalPasteSession {
  readonly reset: (active: boolean) => void;
  readonly write: (data: string, send: WriteChunk) => Promise<void>;
  readonly paste: (input: TerminalPasteInput) => Promise<void>;
}

export function createTerminalPasteSession(): TerminalPasteSession {
  let liveTarget: object | null = null;
  let latestRequest = 0;
  let writeTail: Promise<void> | null = null;
  let interrupts = 0;

  const writeChunks = (
    data: string,
    send: WriteChunk,
    isCurrent: () => boolean,
    queueSingle: boolean,
  ) => {
    const chunks = chunkTerminalWrite(data);
    // Ctrl+C or Ctrl+D skips the queue and cancels the input still queued or sending before it.
    const interrupt = !queueSingle && chunks.length === 1 && /[\x03\x04]/.test(data);
    if (interrupt) {
      interrupts += 1;
      // Also drop a paste whose clipboard read is still pending.
      latestRequest += 1;
    }
    const generation = interrupts;
    const run = async () => {
      let started = false;
      try {
        for (const [index, chunk] of chunks.entries()) {
          if (!isCurrent() || generation !== interrupts) return;
          const phase = terminalWritePhase(index, chunks.length);
          started ||= phase === "start";
          if (!(await send(chunk, phase))) return;
        }
        started = false;
      } finally {
        if (started) await send("", "abort");
      }
    };
    if ((writeTail === null || interrupt) && !queueSingle && chunks.length <= 1) return run();
    const pending = (writeTail ?? Promise.resolve()).then(run, run);
    writeTail = pending;
    const clear = () => {
      if (writeTail === pending) writeTail = null;
    };
    void pending.then(clear, clear);
    return pending;
  };

  return {
    reset(active) {
      liveTarget = active ? {} : null;
    },

    async write(data, send) {
      // Input can arrive before the first attach snapshot sets liveness; the caller gates on running.
      const target = liveTarget;
      await writeChunks(data, send, () => liveTarget === target, false);
    },

    async paste({ readText, bracketed, write, onReadError }) {
      const target = liveTarget;
      if (target === null) {
        return;
      }
      const request = ++latestRequest;
      const isCurrent = () => liveTarget === target && latestRequest === request;

      let text: string;
      try {
        text = await readText();
      } catch (cause) {
        onReadError(cause);
        return;
      }

      if (!isCurrent()) {
        return;
      }

      await writeChunks(encodeTerminalPaste(text, bracketed?.() ?? false), write, isCurrent, true);
    },
  };
}
