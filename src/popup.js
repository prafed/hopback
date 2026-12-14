'use strict';

const slots = document.getElementById('slots');
const slotsCaption = document.getElementById('slotsCaption');
const historyCount = document.getElementById('historyCount');
const backKey = document.getElementById('backKey');
const fwdKey = document.getElementById('fwdKey');
const aboutText = document.getElementById('aboutText');

// ─── Shortcuts ───────────────────────────────────────────────────────────────

async function loadShortcuts() {
  const commands = await chrome.commands.getAll();
  const shortcut = (name) => commands.find(c => c.name === name)?.shortcut || 'Not set';
  backKey.textContent = shortcut('navigate-back');
  fwdKey.textContent = shortcut('navigate-forward');
}

document.getElementById('openShortcutsBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  window.close();
});

// ─── Position ────────────────────────────────────────────────────────────────

function renderPosition({ length, pointer, max }) {
  aboutText.textContent = `TabBack v${chrome.runtime.getManifest().version} · remembers your last ${max} tabs per window`;

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < max; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot' + (i < length ? ' filled' : '') + (i === pointer ? ' current' : '');
    fragment.appendChild(slot);
  }
  slots.replaceChildren(fragment);

  if (length === 0) {
    historyCount.textContent = '';
    slotsCaption.textContent = 'No tab history yet. Start switching tabs.';
  } else {
    historyCount.textContent = `${pointer + 1}/${length}`;
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

loadShortcuts();
chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
  renderPosition(response || { length: 0, pointer: -1, max: 10 });
});
