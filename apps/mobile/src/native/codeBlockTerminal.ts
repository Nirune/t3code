import { createContext } from "react";

/** Pastes a code block into a thread terminal; null where the screen cannot open one. */
export const CodeBlockTerminalContext = createContext<((code: string) => void) | null>(null);

const SHELL_FENCES = new Set(["bash", "sh", "shell", "shellscript", "zsh", "fish", "console"]);

export function isShellFence(fence: string): boolean {
  return SHELL_FENCES.has(fence.toLowerCase());
}

/** Text typed into a shell without running it: several lines go in as one bracketed paste. */
export function terminalPasteInput(code: string): string {
  const text = code.replace(/\s+$/, "");
  return text.includes("\n") ? `\x1b[200~${text}\x1b[201~` : text;
}
