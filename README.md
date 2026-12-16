# Hopback

Back and forward, for your tabs. Press `Alt+A` to return to the tab you were just on and `Alt+S` to go forward again.

Hopback was called TabBack before version 1.1.0.

**[Add to Chrome](https://chromewebstore.google.com/detail/hagdcmjkenmgcanhfondcknnkjlbngid)**

![Pressing Alt+A jumps from the Budget tab back to the Inbox tab](store/screenshot-1.png)

## Shortcuts

| Action  | Windows, Linux, ChromeOS | Mac        |
| ------- | ------------------------ | ---------- |
| Back    | `Alt+A`                  | `Option+A` |
| Forward | `Alt+S`                  | `Option+S` |

Both work with your left hand while the right stays on the mouse. To change them, click **Change shortcuts** in the popup
or open `chrome://extensions/shortcuts`.

## How it works

- Each window remembers its 10 most recently used tabs, and each tab appears once.
- Clicking a tab that is already in the list moves it to the most recent spot.
- The shortcuts move you through the list without changing its order.
- If you go back and then click another tab, the tab you went back to counts as used. Pressing Back returns you to it.
- Closing a tab removes it from the list. Closing Chrome clears everything.

## Privacy

Hopback asks for one permission, `storage`, which keeps the list while Chrome is open. The list holds tab ID numbers only.
Hopback can't read page titles or addresses, and it makes no network requests.

## Run it from source

1. Clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the repo folder.

The extension is plain JavaScript with no dependencies and no build step. The scripts below need [Bun](https://bun.sh).

| Path                    | What it is                                                      |
| ----------------------- | --------------------------------------------------------------- |
| `src/background.js`     | The tab list and the shortcuts                                  |
| `src/popup.*`           | The popup: your position in the list and your shortcuts         |
| `scripts/`              | Tests and the release tool                                      |
| `store/`                | Chrome Web Store text and images (not shipped in the extension) |

```
bun test scripts/               # behaviour tests
bun scripts/release.ts build    # check the manifest and build the zip
bun store/render.ts             # redraw the store images (needs Chrome)
```

Pull requests are welcome. Please keep the extension free of dependencies and build tools.

## Releasing

```
bun scripts/release.ts bump patch   # or minor / major: updates manifest.json, commits and tags
git push --follow-tags              # tests, uploads, submits for review, creates a GitHub release
gh workflow run release.yml         # read-only: shows what is published and what is in review
```

The release tool uploads the package only. Change the store text and images by hand in the developer dashboard, using the
files in `store/`.

No key is stored. GitHub Actions proves its identity to Google (Workload Identity Federation) and gets a 15-minute token.
Google accepts only this repo, on `main` or a `v*` tag. The service account is listed under Account in the developer
dashboard, and the repo variables `CWS_PUBLISHER_ID` and `CWS_EXTENSION_ID` hold the store IDs.

## License

MIT
