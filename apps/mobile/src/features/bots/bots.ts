/** A saved chat persona: avatar, color, and the role instructions seeded into a new thread. */

export const BOT_AVATARS = ["circle", "squircle", "pill", "diamond", "drop", "hexagon"] as const;
export type BotAvatar = (typeof BOT_AVATARS)[number];

export const BOT_COLORS = [
  "#f2a6c0",
  "#c9a6e8",
  "#f5a623",
  "#7fc8e8",
  "#e88aa6",
  "#f2e08a",
  "#a6d98a",
  "#4caf7d",
  "#3a6ea5",
  "#d5d0c8",
] as const;

/** The project a bot's threads run in, created on its first use. */
export interface BotWorkspace {
  readonly environmentId: string;
  readonly projectId: string;
  /** Whether BOT.md has been written to the workspace from the bot's instructions. */
  readonly fileWritten?: boolean;
}

export interface Bot {
  readonly id: string;
  readonly name: string;
  readonly avatar: BotAvatar;
  readonly color: string;
  readonly instructions: string;
  readonly workspace?: BotWorkspace;
}

export function isBotAvatar(value: unknown): value is BotAvatar {
  return typeof value === "string" && (BOT_AVATARS as readonly string[]).includes(value);
}

export function isBotColor(value: unknown): value is string {
  return typeof value === "string" && (BOT_COLORS as readonly string[]).includes(value);
}

function isBotWorkspace(value: unknown): value is BotWorkspace {
  return (
    typeof value === "object" &&
    value !== null &&
    "environmentId" in value &&
    typeof value.environmentId === "string" &&
    "projectId" in value &&
    typeof value.projectId === "string" &&
    (!("fileWritten" in value) ||
      value.fileWritten === undefined ||
      typeof value.fileWritten === "boolean")
  );
}

/** The folder (on the server, `~/` expanded there) that holds a bot's workspace. */
export function botWorkspaceRoot(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `~/Bots/${slug || "bot"}`;
}

export function isBot(value: unknown): value is Bot {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    "name" in value &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    "avatar" in value &&
    isBotAvatar(value.avatar) &&
    "color" in value &&
    isBotColor(value.color) &&
    "instructions" in value &&
    typeof value.instructions === "string" &&
    (!("workspace" in value) || value.workspace === undefined || isBotWorkspace(value.workspace))
  );
}

export function isBotArray(value: unknown): value is ReadonlyArray<Bot> {
  return Array.isArray(value) && value.every(isBot);
}

export function createBotId(): string {
  return `bot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function upsertBot(bots: ReadonlyArray<Bot>, bot: Bot): ReadonlyArray<Bot> {
  const index = bots.findIndex((entry) => entry.id === bot.id);
  if (index < 0) return [...bots, bot];
  return bots.map((entry) => (entry.id === bot.id ? bot : entry));
}

export function removeBot(bots: ReadonlyArray<Bot>, botId: string): ReadonlyArray<Bot> {
  return bots.filter((entry) => entry.id !== botId);
}

/** The file in a bot's workspace that holds its role instructions. */
export const BOT_FILE = "BOT.md";

/** What a new thread starts with once BOT.md exists: the file carries the instructions. */
export const BOT_SEED =
  "Read BOT.md in this folder and follow it. Notes in memory/ are your memory, and skills in skills/<name>/SKILL.md are yours to use.";

/** Files agents load on their own from the working folder, so a bot knows who it is on any first message. */
export const BOT_IDENTITY_FILES = ["AGENTS.md", "CLAUDE.md"] as const;

export function botIdentity(name: string): string {
  return `# ${name}

You are ${name}, a persona in the T3 Code mobile app. This folder is your home.
When asked who you are, you are ${name}.

Before your first reply in a thread, read ${BOT_FILE} and follow it (it holds your role), then list
skills/ and memory/ and read the start of each file there.
Every skills/<name>/SKILL.md is a skill you have. When a request matches one, read the whole file and
follow it, even if you could do the task without it. When asked what you can do, name your skills.
Notes in memory/ are your memory.
`;
}

export type BotNotesKind = "memory" | "skills";

/** A file-name-safe form of a note or skill name. */
export function noteSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Where a memory note or a skill lives, relative to the bot's workspace. */
export function notePath(kind: BotNotesKind, slug: string): string {
  return kind === "memory" ? `memory/${slug}.md` : `skills/${slug}/SKILL.md`;
}

/** The note names in a folder listing: memory files without `.md`, skills as their folder names. */
export function noteNames(
  kind: BotNotesKind,
  entries: ReadonlyArray<{ readonly path: string; readonly kind: string }>,
): ReadonlyArray<string> {
  return entries
    .flatMap((entry) => {
      const name = entry.path.split("/").pop() ?? "";
      if (kind === "memory") {
        return entry.kind === "file" && name.endsWith(".md") ? [name.slice(0, -3)] : [];
      }
      return entry.kind === "directory" ? [name] : [];
    })
    .sort();
}
