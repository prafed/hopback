/**
 * Hopback - Optimized Background Service Worker (MV3)
 * Fixes: Race conditions, Orphaned Window Leaks, and IPC Flooding.
 */

const MAX_HISTORY = 10;
let pendingActivations = new Set(); // Tracks tabs activated by hotkeys

// ─── Atomic State Management ──────────────────────────────────────────────────

async function updateState(windowId, updateFn) {
  const data = await chrome.storage.session.get('windowHistories');
  const histories = data.windowHistories || {};
  
  if (!histories[windowId]) {
    histories[windowId] = { history: [], pointer: -1 };
  }

  // Execute the logic passed into the helper
  updateFn(histories[windowId]);

  await chrome.storage.session.set({ windowHistories: histories });
  return histories[windowId];
}

// ─── Cleanup Logic (The "Garbage Collector") ──────────────────────────────────

async function cleanupOrphanedWindows() {
  const [windows, data] = await Promise.all([
    chrome.windows.getAll(),
    chrome.storage.session.get('windowHistories')
  ]);
  
  const activeIds = new Set(windows.map(w => w.id));
  const histories = data.windowHistories || {};
  let changed = false;

  for (const id in histories) {
    if (!activeIds.has(parseInt(id))) {
      delete histories[id];
      changed = true;
    }
  }

  if (changed) await chrome.storage.session.set({ windowHistories: histories });
}

// ─── Core Logic ───────────────────────────────────────────────────────────────

// History is a most-recently-used list: each tab appears once, newest last.
function moveToEnd(list, tabId) {
  const i = list.indexOf(tabId);
  if (i !== -1) list.splice(i, 1);
  list.push(tabId);
}

async function recordTabVisit(windowId, tabId) {
  await updateState(windowId, (state) => {
    // Went back/forward with the hotkey, then switched tabs by hand: the tab you
    // landed on was used, so it is promoted too and Back returns to it.
    const landed = state.history[state.pointer];
    if (state.pointer !== state.history.length - 1 && landed !== undefined && landed !== tabId) {
      moveToEnd(state.history, landed);
    }

    moveToEnd(state.history, tabId);
    if (state.history.length > MAX_HISTORY) state.history.splice(0, state.history.length - MAX_HISTORY);
    state.pointer = state.history.length - 1;
  });
}

async function navigate(windowId, direction) {
  const data = await chrome.storage.session.get('windowHistories');
  const state = data.windowHistories?.[windowId];
  if (!state) return;

  const newPointer = state.pointer + direction;
  if (newPointer < 0 || newPointer >= state.history.length) return;

  const targetTabId = state.history[newPointer];
  
  try {
    pendingActivations.add(targetTabId); // Mark this tab as "Ignore on next activation"
    await chrome.tabs.update(targetTabId, { active: true });
    
    // Update pointer after successful navigation
    await updateState(windowId, (s) => { s.pointer = newPointer; });
  } catch (e) {
    // If tab is dead, remove it and try next one
    await handleClosedTab(windowId, targetTabId);
    await navigate(windowId, direction);
  }
}

async function handleClosedTab(windowId, closedTabId) {
  await updateState(windowId, (state) => {
    const i = state.history.indexOf(closedTabId);
    if (i === -1) return;
    state.history.splice(i, 1);

    if (i < state.pointer) state.pointer--;
    // Closed the tab we were sitting on: leave back/forward mode so the tab
    // Chrome activates next is simply recorded as the newest.
    else if (i === state.pointer) state.pointer = state.history.length - 1;
  });
}

// ─── Events ───────────────────────────────────────────────────────────────────

chrome.tabs.onActivated.addListener(async (info) => {
  if (pendingActivations.has(info.tabId)) {
    pendingActivations.delete(info.tabId);
    return;
  }
  await recordTabVisit(info.windowId, info.tabId);
});

chrome.tabs.onRemoved.addListener(async (tabId, info) => {
  if (info.isWindowClosing) return; 
  await handleClosedTab(info.windowId, tabId);
});

chrome.windows.onRemoved.addListener(async (windowId) => {
  const data = await chrome.storage.session.get('windowHistories');
  if (data.windowHistories) {
    delete data.windowHistories[windowId];
    await chrome.storage.session.set({ windowHistories: data.windowHistories });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  if (command === 'navigate-back') await navigate(tab.windowId, -1);
  if (command === 'navigate-forward') await navigate(tab.windowId, 1);
});

// ─── Messaging (The "Data Aggregator") ────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATE') {
    (async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return sendResponse({ length: 0, pointer: -1, max: MAX_HISTORY });

      const data = await chrome.storage.session.get('windowHistories');
      const state = data.windowHistories?.[tab.windowId] || { history: [], pointer: -1 };

      // Counts only: titles/favicons would need the "tabs" permission.
      sendResponse({ length: state.history.length, pointer: state.pointer, max: MAX_HISTORY });
    })();
    return true;
  }
});

// Initialization & Heartbeat
chrome.runtime.onInstalled.addListener(cleanupOrphanedWindows);
chrome.runtime.onStartup.addListener(cleanupOrphanedWindows);
