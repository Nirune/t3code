// ANSI green, magenta and cyan of the OpenCode desktop themes, copied from the opencode-android mod.
// Red, yellow and blue come from the theme itself, so a theme missing here keeps the default palette.
export const TERMINAL_ANSI_HUES: Readonly<
  Record<
    string,
    Record<
      "light" | "dark",
      { readonly green: string; readonly magenta: string; readonly cyan: string }
    >
  >
> = {
  opencode: {
    light: { green: "#006b2e", magenta: "#c33887", cyan: "#5230c2" },
    dark: { green: "#6bd586", magenta: "#f799c6", cyan: "#9e99f7" },
  },
  tokyonight: {
    light: { green: "#006852", magenta: "#843cd9", cyan: "#77510a" },
    dark: { green: "#58e7fc", magenta: "#bb9af7", cyan: "#fdd8a5" },
  },
  catppuccin: {
    light: { green: "#196b00", magenta: "#8839ef", cyan: "#7e4d07" },
    dark: { green: "#58ecd9", magenta: "#cba6f7", cyan: "#fdeecd" },
  },
  dracula: {
    light: { green: "#0c6939", magenta: "#b74879", cyan: "#824a05" },
    dark: { green: "#49f3ad", magenta: "#ff79c6", cyan: "#fed7b1" },
  },
  rosepine: {
    light: { green: "#006180", magenta: "#286983", cyan: "#397883" },
    dark: { green: "#90ddff", magenta: "#4284a0", cyan: "#9ccfd8" },
  },
  github: {
    light: { green: "#226832", magenta: "#cf222e", cyan: "#bc4c00" },
    dark: { green: "#81ee89", magenta: "#ff7b72", cyan: "#d29922" },
  },
  ayu: {
    light: { green: "#3f6b00", magenta: "#fa8532", cyan: "#22a4e6" },
    dark: { green: "#aad94c", magenta: "#ff8f40", cyan: "#59c2ff" },
  },
};
