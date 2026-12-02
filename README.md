# Nightstand

A hotel footprint and stay-diary PWA for phones (working title in the spec: 住过的地方). It works offline, and all data stays in this phone's IndexedDB.

Live at https://uncpsh.github.io/nightstand/ . To publish a new version, run `npm run deploy`: it builds and force-pushes `dist/` to the `gh-pages` branch.

Updates are automatic (`src/updater.ts`):
- **When it checks:** when the app opens, when it returns to the foreground, and once an hour.
- **How it switches:** the new version downloads in the background. The page then reloads into it, but only when nothing is in progress (no sheet or menu open, no typing, no unsent note), or when the app goes to the background.
- **After switching:** the app shows 「已更新到最新版本」 ("Updated to the latest version"), and the bottom of Settings shows the build time.
- **Delay:** GitHub Pages caches `sw.js` for up to 10 minutes, so a new deploy can take that long to reach phones.

Internal identifiers stay `zhuguo` (IndexedDB name, backup file marker), so renaming the app does not affect stored data or old backups.

## Running locally

```bash
npm install
npm run dev        # dev server, http://localhost:5179
npm run build      # production build, outputs to dist/
npm run preview    # preview the dist build (includes the Service Worker)
npm run icons      # regenerate the home-screen icons in public/icons
```

`dist/` contains only static files. It can go on any HTTPS static host (GitHub Pages, Cloudflare Pages, Vercel, etc.). Asset paths are relative, so it also works under a subdirectory.

> Data is stored under the domain. **If the domain changes, data does not move with it.** Make a full backup in Settings first, then restore it on the new domain.

## Directory layout

| Path | What it is |
|---|---|
| `src/data/types.ts` | Data structures (§3), including a few added fields, see below |
| `src/data/logic.ts` | Stay status, night counts, challenge numbering and locking, record type, trip dates, footprint totals |
| `src/data/store.ts` | Signals mirror of IndexedDB (Dexie) plus all write operations, migrations, delete with undo, hotel merge |
| `src/data/stats.ts` `money.ts` `holidays.ts` | Upgrade stats, spending and value, holidays |
| `src/data/match.ts` | Hotel dedupe: fuzzy names plus cross-language "brand + city" matching |
| `src/data/noteDraft.ts` | Xiaohongshu note draft |
| `src/data/map.topo.json` | Offline map. China follows the official standard map, with the nine-dash line; HK, Macau and Taiwan are separate shapes; US by state |
| `src/data/cities.json` | Built-in city table, 2,773 entries: `[id, 中文名, 英文名, ISO2, 州省代码, 州省中文, lat, lng]` |
| `src/render/` | Canvas rendering for the result card and year-in-review image (1080×1440) |
| `src/pages/` | All pages |
| `src/ui/` | Design-system components, map, photos, icons, illustrations |
| `src/ui/motion.ts` | Motion system: springs (exported as CSS `linear()` curves plus a JS animator that carries gesture velocity), scroll-linked animations |
| `src/ui/lift.tsx` `RollNum.tsx` `LargeTitle.tsx` | Long-press menu, rolling numbers, collapsing titles |

## Motion

All motion turns off automatically when the system "Reduce Motion" setting is on.

- **Press**: shrinks to 96%, springs back to about 102% on release, then settles at 100%.
- **Bottom nav**: the two edges of the capsule run on separate springs, so it stretches like a water drop.
- **Pages**: push and pop slide via View Transitions (Safari 18+; older systems skip the animation).
- **Sheets**: spring in, slide out, can be dragged down from the top, and close on a fast flick or a drag past one third.
- **Collapsing titles and hero parallax**: CSS scroll-driven animations (Safari 26+); older systems fall back to a scroll listener.
- **Swipe to delete**: follows the finger and settles using the release velocity.
- **Long-press menu**: on cards in the timeline and on the home page.
- **Numbers**: roll only when the value changes. A +1 on the challenge counter also bumps the chip.
- **Skeletons**: only on the map's first load and on photos that have not been read yet.

## Additions to the spec (decided before coding)

- Country count shows as "国家/地区"; HK, Macau and Taiwan each count separately.
- Amounts: yen is written `JP¥`, RMB `¥`. Settings has a new "统计显示币种" (display currency) option, default USD.
- Holidays: US federal holidays (computed by rule) plus China's Spring Festival, Qingming, May Day, Dragon Boat, Mid-Autumn and National Day. Lunar dates come from the system Chinese calendar. Any holiday can be switched off or added in Settings.
- Stay gets a new field, "锁定的编号值" (locked number value); upgrade result gets a new value, "已升级（待细分）" (upgraded, details pending).
- Settings gets new fields: display currency, holiday list, and UI state (onboarding seen, note privacy prompt shown, backup reminder snoozed).
- The upgrade quick buttons and the detailed upgrade result stay in sync both ways.
- Backfilled stays do not trigger the checkout flow automatically. The stay detail page has a "退房流程" button to start it manually.
- The map is centred on the Pacific, so the US and Asia both sit near the middle.

## Known limitations

- A few small scenic spots are still missing from the city table (千岛湖, 都江堰, 白川乡, Big Sur, Hallstatt and so on). For those, use "在地图上点选" (pick on map).
- The us-atlas state shapes exclude lake water, so the US half of the Great Lakes appears as water.
- iOS Safari can't fully control "保存到相册" (save to Photos): images and backups go out through the system share sheet, where you pick "存储图像" or "存储到文件".
