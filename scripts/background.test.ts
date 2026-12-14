/**
 * Behaviour tests for src/background.js against a fake `chrome` API.
 * Run: bun test scripts/
 */
import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = readFileSync(join(import.meta.dir, "../src/background.js"), "utf8");
const WIN = 1;

type Listener = (...args: any[]) => any;

function fakeChrome() {
  const store: Record<string, any> = {};
  const listeners: Record<string, Listener[]> = {};
  const on = (name: string) => ({ addListener: (fn: Listener) => (listeners[name] ??= []).push(fn) });
  const tabs = new Set<number>();
  let active: number | undefined;

  const fire = async (name: string, ...args: any[]) => {
    for (const fn of listeners[name] ?? []) await fn(...args);
  };

  const chrome = {
    storage: {
      session: {
        get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
        set: async (obj: Record<string, any>) => Object.assign(store, structuredClone(obj)),
      },
    },
    tabs: {
      onActivated: on("tabs.onActivated"),
      onRemoved: on("tabs.onRemoved"),
      update: async (id: number) => {
        if (!tabs.has(id)) throw new Error(`No tab with id: ${id}`);
        active = id;
        await fire("tabs.onActivated", { tabId: id, windowId: WIN });
      },
      query: async () => (active === undefined ? [] : [{ id: active, windowId: WIN }]),
      get: async () => {
        throw new Error("tabs.get should not be needed");
      },
    },
    windows: { onRemoved: on("windows.onRemoved"), getAll: async () => [{ id: WIN }] },
    commands: { onCommand: on("commands.onCommand") },
    runtime: { onMessage: on("runtime.onMessage"), onInstalled: on("onInstalled"), onStartup: on("onStartup") },
  };

  new Function("chrome", SRC)(chrome);

  return {
    /** User clicks a tab (creating it if new). */
    click: async (id: number) => {
      tabs.add(id);
      active = id;
      await fire("tabs.onActivated", { tabId: id, windowId: WIN });
    },
    back: () => fire("commands.onCommand", "navigate-back"),
    forward: () => fire("commands.onCommand", "navigate-forward"),
    close: async (id: number) => {
      tabs.delete(id);
      await fire("tabs.onRemoved", id, { windowId: WIN, isWindowClosing: false });
    },
    /** Tab vanished without TabBack hearing about it (e.g. worker was asleep). */
    vanish: (id: number) => tabs.delete(id),
    state: () => store.windowHistories?.[WIN] as { history: number[]; pointer: number },
    active: () => active,
    message: (msg: any) =>
      new Promise((resolve) => {
        for (const fn of listeners["runtime.onMessage"] ?? []) fn(msg, {}, resolve);
      }),
  };
}

let c: ReturnType<typeof fakeChrome>;
beforeEach(() => {
  c = fakeChrome();
});

const clickAll = async (...ids: number[]) => {
  for (const id of ids) await c.click(id);
};

describe("history list", () => {
  test("no duplicates: re-clicking a tab promotes it to most recent", async () => {
    await clickAll(1, 2, 3, 2);
    expect(c.state()).toEqual({ history: [1, 3, 2], pointer: 2 });
  });

  test("re-activating the current tab changes nothing", async () => {
    await clickAll(1, 2, 2);
    expect(c.state()).toEqual({ history: [1, 2], pointer: 1 });
  });

  test("keeps at most 10 tabs, dropping the oldest", async () => {
    await clickAll(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
    expect(c.state().history).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(c.state().pointer).toBe(9);
  });

  test("promoting a tab at the cap does not drop anything", async () => {
    await clickAll(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1);
    expect(c.state().history).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 1]);
  });
});

describe("hotkeys", () => {
  test("back/forward move through history without changing it", async () => {
    await clickAll(1, 2, 3);
    await c.back();
    expect(c.active()).toBe(2);
    expect(c.state()).toEqual({ history: [1, 2, 3], pointer: 1 });
    await c.forward();
    expect(c.active()).toBe(3);
    expect(c.state()).toEqual({ history: [1, 2, 3], pointer: 2 });
  });

  test("back at the oldest tab and forward at the newest do nothing", async () => {
    await clickAll(1, 2);
    await c.forward();
    expect(c.active()).toBe(2);
    await c.back();
    await c.back();
    expect(c.active()).toBe(1);
    expect(c.state().pointer).toBe(0);
  });

  test("going back then clicking a new tab: Back returns to where you were", async () => {
    await clickAll(1, 2, 3, 4);
    await c.back();
    await c.back(); // now on 2
    await c.click(5);
    expect(c.state()).toEqual({ history: [1, 3, 4, 2, 5], pointer: 4 });
    await c.back();
    expect(c.active()).toBe(2);
  });

  test("going back then clicking a tab already in history promotes both", async () => {
    await clickAll(1, 2, 3, 4);
    await c.back();
    await c.back(); // on 2
    await c.click(3);
    expect(c.state().history).toEqual([1, 4, 2, 3]);
    await c.back();
    expect(c.active()).toBe(2);
  });

  test("back skips a tab that disappeared without an event", async () => {
    await clickAll(1, 2, 3);
    c.vanish(2);
    await c.back();
    expect(c.active()).toBe(1);
    expect(c.state()).toEqual({ history: [1, 3], pointer: 0 });
  });
});

describe("closing tabs", () => {
  test("closing an older tab keeps the pointer on the same tab", async () => {
    await clickAll(1, 2, 3, 4);
    await c.back(); // on 3, pointer 2
    await c.close(1);
    expect(c.state()).toEqual({ history: [2, 3, 4], pointer: 1 });
  });

  test("closing a newer tab keeps the pointer on the same tab", async () => {
    await clickAll(1, 2, 3, 4);
    await c.back();
    await c.back(); // on 2
    await c.close(4);
    expect(c.state()).toEqual({ history: [1, 2, 3], pointer: 1 });
  });

  test("closing the tab you navigated back to leaves back/forward mode", async () => {
    await clickAll(1, 2, 3, 4);
    await c.back();
    await c.back(); // on 2
    await c.close(2);
    expect(c.state()).toEqual({ history: [1, 3, 4], pointer: 2 });
    await c.click(3); // Chrome activates a neighbour
    expect(c.state()).toEqual({ history: [1, 4, 3], pointer: 2 });
  });

  test("closing the last tab empties history", async () => {
    await c.click(1);
    await c.close(1);
    expect(c.state()).toEqual({ history: [], pointer: -1 });
  });
});

test("popup state is counts only (no titles, no tabs permission needed)", async () => {
  await clickAll(1, 2, 3);
  await c.back();
  expect(await c.message({ type: "GET_STATE" })).toEqual({ length: 3, pointer: 1, max: 10 });
});

test("manifest no longer asks for the tabs permission", () => {
  const manifest = JSON.parse(readFileSync(join(import.meta.dir, "../manifest.json"), "utf8"));
  expect(manifest.permissions).toEqual(["storage"]);
});
