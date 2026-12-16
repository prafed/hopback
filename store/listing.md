# Chrome Web Store listing

Text to paste into the developer dashboard. The summary comes from `description` in `manifest.json`, so it updates with
each release.

## Description

```
Press Alt+A to return to the tab you were just on, and Alt+S to go forward again. It works like the back and forward buttons, but across your open tabs. On a Mac, use Option instead of Alt.

Handy when you're comparing pages, copying between documents, or lost in a row of 30 tabs.

What you get:
• Your 10 most recently used tabs, remembered separately for each window
• No repeats: click a tab you've already used and it moves up to most recent
• Shortcuts you can press with your left hand while the right stays on the mouse
• A small popup that shows where you are and lets you change the shortcuts

Private by design:
• One permission, storage, to keep the list while Chrome is open
• It can't read page titles or addresses
• No network requests, no account, no tracking
• The list is cleared when you close Chrome

TabBack is free and open source: https://github.com/prafed/tabback
```

## Images

| Dashboard field     | File                                                         |
| ------------------- | ------------------------------------------------------------ |
| Screenshots, in order | `screenshot-1.png`, `screenshot-2.png`, `screenshot-3.png` |
| Small promo tile    | `promo-small.png`                                            |
| Marquee promo tile  | `promo-marquee.png`                                          |

## Privacy tab

**Single purpose**

```
Move back and forward between recently used tabs with keyboard shortcuts.
```

**Why `storage` is needed**

```
Keeps the list of recently used tab IDs in chrome.storage.session while the browser is open, so the shortcuts still work after Chrome suspends the extension's service worker. The list is cleared when the browser closes and never leaves the device.
```

**`tabs`**: no longer requested from 1.1.0. Remove its justification if the dashboard still shows one.

**Remote code**: none. **Data collected**: none.
