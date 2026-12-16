#!/usr/bin/env bun
/**
 * Renders the Chrome Web Store images from store/art.html into store/*.png, and the icons into icons/.
 *   bun store/render.ts [scene]
 * The popup in the screenshots is the real src/popup.html with a stand-in `chrome` API.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = import.meta.dir;
const ROOT = join(HERE, "..");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCENES: Record<string, { file: string; w: number; h: number }> = {
  icon128: { file: "../icons/icon128.png", w: 128, h: 128 },
  icon48: { file: "../icons/icon48.png", w: 48, h: 48 },
  icon16: { file: "../icons/icon16.png", w: 16, h: 16 },
  back: { file: "screenshot-1.png", w: 1280, h: 800 },
  recent: { file: "screenshot-2.png", w: 1280, h: 800 },
  popup: { file: "screenshot-3.png", w: 1280, h: 800 },
  tile: { file: "promo-small.png", w: 440, h: 280 },
  marquee: { file: "promo-marquee.png", w: 1400, h: 560 },
};

const tmp = mkdtempSync(join(tmpdir(), "hopback-art-"));
try {
  cpSync(join(ROOT, "src"), tmp, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));
  const key = (c: string) => manifest.commands[c].suggested_key.default;
  const stub = `<script>window.chrome={
    commands:{getAll:async()=>[{name:'navigate-back',shortcut:'${key("navigate-back")}'},{name:'navigate-forward',shortcut:'${key("navigate-forward")}'}]},
    runtime:{getManifest:()=>({version:'${process.env.ART_VERSION ?? manifest.version}'}),sendMessage:(m,cb)=>cb({length:7,pointer:4,max:10})},
    tabs:{create(){}}}</script>`;
  const popup = join(tmp, "popup.html");
  writeFileSync(popup, readFileSync(popup, "utf8").replace('<script src="popup.js">', stub + '<script src="popup.js">'));

  for (const [scene, { file, w, h }] of Object.entries(SCENES)) {
    if (process.argv[2] && process.argv[2] !== scene) continue;
    const out = join(HERE, file);
    rmSync(out, { force: true });
    const p = Bun.spawnSync([
      CHROME, "--headless=new", `--user-data-dir=${join(tmp, "profile")}`, "--no-first-run", "--hide-scrollbars",
      "--force-device-scale-factor=1", "--allow-file-access-from-files", "--default-background-color=00000000",
      "--virtual-time-budget=8000", `--window-size=${w},${h}`, `--screenshot=${out}`,
      `file://${join(HERE, "art.html")}?s=${scene.replace(/\d+$/, "")}&px=${w}&popup=${encodeURIComponent("file://" + popup)}`,
    ], { stdout: "ignore", stderr: "pipe" });
    if (!existsSync(out)) throw new Error(`${scene} did not render:\n${p.stderr}`);
    const png = readFileSync(out);
    const [pw, ph] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    if (pw !== w || ph !== h) throw new Error(`${file} is ${pw}x${ph}, expected ${w}x${h}`);
    console.log(`✓ ${file} ${pw}x${ph}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
