import { describe, expect, test } from "vite-plus/test";

import {
  BOT_AVATARS,
  BOT_COLORS,
  botIdentity,
  botWorkspaceKey,
  botWorkspaceRoot,
  createBotId,
  indexBotsByWorkspace,
  isBot,
  noteNames,
  notePath,
  noteSlug,
  removeBot,
  upsertBot,
  type Bot,
} from "./bots";

const bot: Bot = {
  id: "bot-1",
  name: "Boy",
  avatar: "circle",
  color: BOT_COLORS[0]!,
  instructions: "Help me plan my week",
};

describe("isBot", () => {
  test("accepts a well-formed bot", () => {
    expect(isBot(bot)).toBe(true);
  });

  test("rejects unknown avatars, colors, and blank names", () => {
    expect(isBot({ ...bot, avatar: "star" })).toBe(false);
    expect(isBot({ ...bot, color: "#ff00ff" })).toBe(false);
    expect(isBot({ ...bot, name: "  " })).toBe(false);
    expect(isBot(null)).toBe(false);
  });
});

describe("upsertBot", () => {
  test("appends a new bot", () => {
    const next = upsertBot([], bot);
    expect(next).toHaveLength(1);
    expect(next[0]?.name).toBe("Boy");
  });

  test("replaces an existing bot in place", () => {
    const next = upsertBot([bot, { ...bot, id: "bot-2", name: "Second" }], {
      ...bot,
      name: "Renamed",
    });
    expect(next.map((entry) => entry.name)).toEqual(["Renamed", "Second"]);
  });
});

describe("removeBot", () => {
  test("drops only the matching bot", () => {
    const next = removeBot([bot, { ...bot, id: "bot-2" }], bot.id);
    expect(next).toHaveLength(1);
    expect(next[0]?.id).toBe("bot-2");
  });
});

describe("createBotId", () => {
  test("makes unique ids", () => {
    expect(createBotId()).not.toBe(createBotId());
  });
});

describe("catalogs", () => {
  test("avatars and colors are non-empty", () => {
    expect(BOT_AVATARS.length).toBeGreaterThan(0);
    expect(BOT_COLORS.length).toBeGreaterThan(0);
  });
});

describe("bot workspace", () => {
  test("accepts a bot with or without a workspace and rejects a malformed one", () => {
    expect(isBot({ ...bot, workspace: { environmentId: "env", projectId: "project" } })).toBe(true);
    expect(isBot({ ...bot, workspace: { environmentId: "env" } })).toBe(false);
  });

  test("keeps a bot's model and permissions, and rejects malformed ones", () => {
    const model = { instanceId: "claudeAgent", model: "sonnet" };
    expect(isBot({ ...bot, model, runtimeMode: "full-access" })).toBe(true);
    expect(isBot({ ...bot, model: { model: "sonnet" } })).toBe(false);
    expect(isBot({ ...bot, runtimeMode: "root" })).toBe(false);
  });

  test("names the folder after the bot", () => {
    expect(botWorkspaceRoot("Boy Ally")).toBe("~/Bots/boy-ally");
    expect(botWorkspaceRoot("  ")).toBe("~/Bots/bot");
  });

  test("indexes bots by their workspace key", () => {
    const linked: Bot = { ...bot, workspace: { environmentId: "env-1", projectId: "proj-1" } };
    const map = indexBotsByWorkspace([bot, linked]);
    expect(map.size).toBe(1);
    expect(map.get(botWorkspaceKey("env-1", "proj-1"))).toBe(linked);
  });

  test("tells the agent its name and where its role is", () => {
    const identity = botIdentity("Boy");
    expect(identity).toContain("You are Boy");
    expect(identity).toContain("BOT.md");
  });
});

describe("bot notes", () => {
  test("puts a memory in memory/ and a skill in its own folder", () => {
    expect(noteSlug(" Weekly Plan! ")).toBe("weekly-plan");
    expect(notePath("memory", "weekly-plan")).toBe("memory/weekly-plan.md");
    expect(notePath("skills", "triage")).toBe("skills/triage/SKILL.md");
  });

  test("lists memory files and skill folders by name", () => {
    expect(
      noteNames("memory", [
        { path: "memory/b.md", kind: "file" },
        { path: "memory/a.md", kind: "file" },
        { path: "memory/x.txt", kind: "file" },
      ]),
    ).toEqual(["a", "b"]);
    expect(
      noteNames("skills", [
        { path: "skills/triage", kind: "directory" },
        { path: "skills/readme.md", kind: "file" },
      ]),
    ).toEqual(["triage"]);
  });
});
