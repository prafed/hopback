# TabBack

A Chrome extension that gives you browser-style back/forward navigation for your tabs.

## What it does

Chrome doesn't have a concept of tab visit history — if you're deep in a multi-tab workflow and want to retrace your
steps, you're out of luck. TabBack fixes that.

It tracks the order you visit tabs and lets you navigate through that history with keyboard shortcuts, exactly like
browser back/forward but for tabs.

## Behaviour

- History is per-window: your 10 most recently used tabs, each listed once
- Switching to a tab that is already in history moves it to the most recent spot instead of adding a duplicate
- Hotkey navigation moves a pointer through history — it does not create new history entries
- If you go back with the hotkey and then switch tabs by hand, the tab you went back to counts as used, so Back
  returns you to it
- Closing a tab removes it from history; pointer adjusts accordingly
- History is cleared when the browser closes (uses session storage)

## Installation

### From Chrome Web Store

_Coming soon._

### Manual (Developer Mode)

1. Clone this repo
2. Go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked**
5. Select the repo folder

## Keyboard Shortcuts

Default bindings — designed to be used **one-handed** (left hand) while keeping your right hand on the mouse:

| Action           | Shortcut |
| ---------------- | -------- |
| Navigate Back    | `Alt+A`  |
| Navigate Forward | `Alt+S`  |

`A` and `S` sit on the home row, reachable with no stretch. On a Mac, `Alt` is the Option key.

To change: open `chrome://extensions/shortcuts` or click **Change shortcuts** in the popup.

## Permissions

- `storage` — persists history across service worker restarts within a session (the only permission; tab switches
  and hotkeys need none)

No network access. No data leaves your browser.

## Development

```
tabback/
├── manifest.json
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── src/
    ├── background.js   # Service worker — history tracking + hotkey handling
    ├── popup.html      # Position in history + shortcuts
    ├── popup.css
    └── popup.js
```

No build step. Load the repo root as an unpacked extension.

## Contributing

PRs welcome. Keep it dependency-free and no build tooling — this should stay simple.

## License

MIT

## Releasing

Releases go to the Chrome Web Store from GitHub Actions (`.github/workflows/release.yml`), via the Web Store API v2.

```
bun scripts/release.ts bump patch   # bumps manifest.json, commits, tags vX.Y.Z
git push --follow-tags              # CI validates, zips, uploads, submits for review, cuts a GitHub release
gh workflow run release.yml         # what the store has: published / in review (read-only)
```

`bun scripts/release.ts build` builds and validates the zip locally (also runs on every PR). The API can't speed up
Google's review; it only removes the manual upload.

There is no stored key. GitHub Actions proves its identity to Google (Workload Identity Federation) and gets a token that
lasts 15 minutes. Google only accepts this repo, on `main` or a `v*` tag. The service account is listed in the developer
dashboard under Account, and the store IDs are the repo variables `CWS_PUBLISHER_ID` and `CWS_EXTENSION_ID`.
