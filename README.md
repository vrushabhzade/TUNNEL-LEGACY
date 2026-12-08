# Tunnel Legacy

**A daily community mining game built for Reddit on Devvit Web.**

Instead of playing an isolated daily puzzle, an entire subreddit grows **one shared, persistent underground mine**—9 columns wide and growing deeper every day. Each UTC day, every miner gets **one expedition**: walk existing tunnels with **20 steps of lamp oil**, dig **one** adjacent rock tile, and nail **one wooden sign** to guide—or mislead—the miners who come after you.

- **Devvit App:** https://developers.reddit.com/apps/tunnel-legacy
- **Live Playtest Subreddit:** https://www.reddit.com/r/tunnel_legacy_dev5

---

## Core Gameplay

- **One Shared Mine Per Subreddit:** A 9-column side-view cavern (`col 0..8`) growing downward (`row >= 0`). New communities begin with a pre-dug **Foreman** starter drift and truthful starter signs.
- **One Expedition Per Player Per UTC Day:** Enforced server-side via Reddit `userId` and UTC date keys (`YYYY-MM-DD`).
- **20 Steps of Lamp Oil & 10-Row Lift Stops:** Ride the central lift shaft (`col 4`) for `0` oil to any unlocked stop (`Row 0, 10, 20, ...`) so new players can always reach the frontier. Walking along revealed tunnels costs `1` oil per step (with shortest-path BFS navigation).
- **One Dig Per Day:** Tap any adjacent unrevealed tile to excavate one of five deterministic outcomes generated server-side from a secret seed:
  - `empty` — Safe passage carved (`0` gems).
  - `gems` — Gem cache added to your vault.
  - `relic` — Rare 3-word named artifact logged in the **Relic Museum** with finder credit.
  - `gas` / `cave_in` — Hazard that wipes **today's** pocket gems (prior banked gems stay safe).
- **Preset Wooden Signs & Reputation:** Even after hitting a hazard, nail one wooden sign using preset phrases only:
  - `"[Gems / Danger / Nothing] [left / right / below]"`
  - Lies and bluffs are allowed. After testing where a sign points, other miners can mark it **Guided me** or **Fooled me** once, building the author's live reputation (`Newcomer`, `Honest Guide`, `Trickster`, or `Wildcard`).

---

## Reddit & Community Features

- **Daily Scheduled Post (Zero Duplicates):** Cron job (`0 0 * * *` UTC) at `/internal/scheduler/daily-post` guarded by atomic Redis `hSetNX` deduplication so scheduled runs and `onAppInstall` never create duplicate daily posts.
- **Inline Post Preview (`splash.html`):** Renders directly in the Reddit feed with current depth, miners today, newest active wooden sign, and an **Enter mine** button (`requestExpandedMode`).
- **Your Legacy & Privacy:** Displays `"X miners walked your tunnel"`, guided/fooled counts, a live ledger of who your signs guided or fooled, and an optional **Hide Username** toggle (`Anonymous Miner` across tiles, signs, relics, and feedback).
- **Editable Story Comment & Subscribe:** On the Result Card, players can edit a generated expedition summary and post it to the thread only via explicit tap (`runAs: 'USER'`), alongside a single non-intrusive subscribe button.
- **Weekly Community Depth Goal:** Collective weekly depth targets unlock deeper geological strata (`Topsoil & Shale` → `Copper Vein` → `Obsidian Seam` → `Crystal Cavern`).
- **Daily Lantern Vote:** Vote once per day (changeable until UTC rollover) on where to place a community lantern that grants `+6` bonus lamp oil the next UTC day.
- **Relic Museum:** Showcases every unearthed artifact with preset 3-word names, stratum, row depth, date, and finder credit.
- **Streaks & Strictly Opt-In Flair:** Consecutive UTC-day streaks with an opt-in flair panel that inspects existing subreddit flair first and never overwrites non-app flair without explicit confirmation.
- **Moderator Controls & Sandbox Demo Mode:** Subreddit moderators can remove signs, pause/resume digging, or reset the mine. Anyone can launch an isolated **Demo Mode** sandbox from the Entrance screen without modifying the real mine.

---

## Architecture & Security

### Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Tailwind CSS 4, Vite 8, TypeScript 6 |
| Backend | Hono 4 on Devvit Web Serverless (`@devvit/web/server`) |
| Persistence | Devvit Redis (subreddit-scoped hashes, sorted sets, `WATCH`/`MULTI`/`EXEC`) |
| Automation | Devvit Scheduler (`0 0 * * *` UTC) & `onAppInstall` trigger |
| Testing | Node.js built-in test runner (`node --test`) + transactional Redis mock |

### Concurrency & Secret Isolation

1. **Zero Secret Leakage:** The mine's 256-bit `secretSeed` lives exclusively in server-side Redis (`tl:mine:meta`) and is never sent to clients. Unrevealed tiles are computed on demand during `/api/dig` via deterministic FNV-1a + SplitMix32 coordinate hashing.
2. **Optimistic Locking (`WATCH` / `MULTI` / `EXEC`):** `/api/dig` watches `tl:mine:tiles`, `tl:mine:meta`, and `tl:day:<YYYY-MM-DD>:exp`. If two players dig the exact same tile simultaneously, the first transaction commits and the second receives HTTP `409` (`status: 'conflict'`) with refreshed state—**preserving the second player's daily turn**. Unrelated concurrent digs on different tiles auto-retry seamlessly.
3. **Opaque Public IDs:** Client payloads use per-mine SHA-256 derived miner IDs (`m_<hex>`) rather than raw Reddit account IDs.

### Redis Key Layout (Subreddit-Scoped)

| Key | Type | Purpose |
| --- | --- | --- |
| `tl:mine:meta` | Hash | `secretSeed`, `maxDepth`, `unlockedLayer`, `paused`, `totalExpeditions`, `lanternRow/Col/Day` |
| `tl:mine:tiles` | Hash | Revealed tiles keyed by `"row:col"` (`outcome`, `gems`, `dugById`, `dugByName`, `walkCount`) |
| `tl:mine:signs` | Hash | Wooden sign records keyed by `signId` |
| `tl:mine:sign_ids` | Sorted Set | Timestamp-ordered sign index for O(log N) newest-sign preview lookups |
| `tl:mine:relics` | Hash | Discovered Relic Museum artifacts |
| `tl:mine:daily_posts` | Hash | `dayKey` → `postId` lock (`hSetNX`) preventing duplicate daily posts |
| `tl:mine:anon_ids` | Hash | Public miner IDs currently masked as `"Anonymous Miner"` |
| `tl:day:<YYYY-MM-DD>:exp` | Hash | Per-user daily expedition state & daily dig limit lock |
| `tl:player:<userId>` | Hash | Vault gems, streak, privacy toggle, flair opt-in, subscribe & comment flags |
| `tl:player:<userId>:rated` | Hash | `signId` → `'guided' \| 'fooled'` deduplication |
| `tl:player:<userId>:legacy` | Hash | Feedback items showing who the player's signs guided or fooled |
| `tl:week:<YYYY-Www>:goal` | Hash | Weekly community depth goal & target rock stratum |
| `tl:vote:<YYYY-MM-DD>:tallies` / `:voters` | Hash | Daily lantern placement vote tallies & per-voter tracking |

---

## Project Structure

```text
├── devvit.json                        # Devvit Web entrypoints, permissions, menu, triggers & cron scheduler
├── src/
│   ├── shared/
│   │   ├── api.ts                     # Shared request/response contracts
│   │   └── game/
│   │       ├── types.ts               # Core constants & TypeScript types
│   │       ├── layers.ts              # Rock strata & 3-word preset relic generator
│   │       ├── generator.ts           # Deterministic coordinate hash & Foreman starter drift
│   │       ├── mineEngine.ts          # Walk/BFS/lift/dig/sign/reputation rules & sanitization
│   │       └── mineEngine.test.ts     # 11 game engine unit tests
│   ├── server/
│   │   ├── index.ts                   # Hono server entrypoint
│   │   ├── core/
│   │   │   ├── mineStore.ts           # Redis persistence, WATCH/MULTI/EXEC concurrency, legacy & mod logic
│   │   │   ├── mineStore.test.ts      # 7 Redis concurrency, privacy, mod, daily post, streak & vote tests
│   │   │   └── post.ts                # Custom post creation & daily deduplication
│   │   └── routes/
│   │       ├── api.ts                 # Public & authenticated game/mod/Reddit endpoints
│   │       ├── menu.ts                # Moderator post-create menu action
│   │       ├── scheduler.ts           # Daily 00:00 UTC post handler
│   │       └── triggers.ts            # onAppInstall handler
│   └── client/
│       ├── splash.html / splash.tsx   # Lightweight inline feed preview card
│       ├── game.html / game.tsx       # Expanded mobile-first interactive game shell
│       ├── index.css                  # Underground theme & reduced-motion styles
│       ├── mock/mockMineData.ts       # Isolated Demo Mode state & helpers
│       └── components/
│           ├── Icons.tsx              # Hand-drawn inline SVG icons
│           ├── EntranceScreen.tsx     # Mine portal, lift drop-off, weekly goal & mode switch
│           ├── MineScreen.tsx         # 9-column side-view grid, lantern lighting & sign inspector
│           ├── SignMakerScreen.tsx    # Outcome banner & preset wooden sign builder
│           ├── ResultCardScreen.tsx   # Haul summary, legacy, editable story comment & subscribe
│           ├── LegacyAndModSheet.tsx  # Legacy ledger, privacy toggle & moderator controls
│           └── CommunitySheets.tsx    # Relic Museum, Daily Lantern Vote & Opt-In Flair
└── tools/                             # TypeScript composite project configs
```

---

## Getting Started & Commands

```powershell
# 1. Install dependencies (Node >= 24 required)
npm install

# 2. Run all 18 unit & Redis concurrency tests
npm run test:unit

# 3. Run TypeScript checks across client, server, shared & tests
npm run test:types

# 4. Run ESLint
npm run lint

# 5. Build client & server production bundles
npm run build

# 6. Authenticate & run live Devvit playtest
npm run login
npm run dev

# 7. Upload a new version or publish for Reddit review
npm run deploy
npm run launch
```
