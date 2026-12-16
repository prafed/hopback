# Chrome Web Store listing

Text to paste into the developer dashboard. The name and summary come from `manifest.json`, so they update with each
release.

## Description

```
Press Alt+A to return to the tab you were just on, and Alt+S to go forward again. It works like the back and forward buttons, but across your open tabs. On a Mac, use Option instead of Alt.

Hopback works without access to any website, so it can't see the pages you visit.

Handy when you're comparing pages, copying between documents, or lost in a row of 30 tabs.

What you get:
• Your 10 most recently used tabs, remembered separately for each window
• No repeats: click a tab you've already used and it moves up to most recent
• Shortcuts you can press with your left hand while the right stays on the mouse
• A small popup that shows where you are and lets you change the shortcuts

Private by design:
• One permission, storage, to keep the list while Chrome is open
• No access to page titles, addresses or content
• No network requests, no account, no tracking
• The list is cleared when you close Chrome

Hopback is free and open source: https://github.com/prafed/hopback
```

## Settings

| Dashboard field | Value                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------- |
| Category        | Functionality & UI (was Tools, which Google describes as "tools that don't fit into other categories") |
| Homepage URL    | https://github.com/prafed/hopback                                                                 |
| Support URL     | https://github.com/prafed/hopback/issues                                                          |
| Official URL    | A site verified in Google Search Console. Verified identity is needed for the Established Publisher badge |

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
