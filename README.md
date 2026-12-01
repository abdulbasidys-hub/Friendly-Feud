# Friendly Feud

A responsive React + JavaScript app for two friends. Eleven games, a lifetime scoreboard, one ongoing chat, and 400 questions with sealed answers.

## Games

- **Word Game:** one player chooses a 3-10-letter word; the other has six guesses. Green/yellow/grey hints handle duplicate letters correctly.

- **20 Questions:** a dedicated match conversation with player-labelled question and answer bubbles, a question/guess composer, quick yes/no replies, and a private secret banner for the keeper. Its history stays in the match; the ongoing main chat remains in its separate dock below.
- **Rock Paper Scissors:** hidden choices; first to three round wins.
- **Word Scramble:** five shared words; independently sealed guesses.
- **Dots and Boxes:** choose 4-by-4, 5-by-5, or 6-by-6 boxes (16, 25, or 36 total). Claimed boxes display a large X in their owner's colour, with live box counts and extra turns for captures. Existing saved boards retain their original size.
- **Tic Tac Toe:** the classic 3-by-3 board.
- **Four in a Row:** a 7-column, 6-row board.
- **Darts:** upward flicks, 101/201/301, three darts per visit, exact-zero finish and optional double-out.
- **8 Ball:** two-dimensional pool with ball collisions, pockets, solids/stripes, fouls, ball in hand, and legal/early-eight outcomes.
- **Archery:** pull back and release, wind, three arrows per round, first to two round wins across three rounds.
- **Word Hunt:** swipe a 4-by-4 letter grid, 80 seconds per player, dictionary and adjacency validation, and length-based scoring.

The Word Game has a six-row hint grid and keyboard. Its creator sets the word or delegates once; only the setter can retrieve the secret until the game ends. Four in a Row uses coloured discs, gravity, and all four winning directions. Dots and Boxes accepts the nearest line from one tap and previews it immediately. Rock Paper Scissors animates both hands and the winner after both choices arrive. Pool supports pulling back and releasing to shoot, with angle/power controls for keyboard play.

Games fit the phone's viewport with the board above chat. Opening a keyboard keeps the game at its original size and position. Only the focused compose row moves above the keyboard; it retains its original layout space so it cannot squeeze the board. After an in-game chat message sends successfully, its input blurs and dismisses the keyboard. Failed sends retain the draft and focus. Phone inputs use 16px text to avoid automatic input zoom. Normal navigation and profile settings are hidden during games. Rules open in a separate overlay.

Tap anywhere on a game card to open it; each card has one accessible full-card button with keyboard activation and a disabled state while starting a game. There is no separate launch arrow.

End match sends a live request to the other player, including when they are on another page of the app. The popup offers **Continue playing** and **End match**. Continue clears the pending request and resumes the same board. End atomically abandons the match without points, and both clients return to Games. Requests have tokens and retry receipts so an old response cannot answer a newer request. Moves pause while the decision is pending.

## Current login and backend

Following the owner's updated instructions, the default app uses **two fixed player identities and a private code per player**. There is no email signup or Firebase Authentication flow. An HTTP-only signed cookie restores the same identity on returning visits. There is no logout control, account switcher, or inactivity timer.

A Node/Express server holds the service account, saves locally to durable storage, and mirrors to Firestore. Moves, points, question reveals, and chat sends run through the server. The React bundle contains no service-account credentials. Live updates and multi-device presence use one authenticated server connection per tab. A dropped connection changes the observer's status to unavailable; closing one tab does not take the user's other tabs offline.

The app's simplified architecture does not require Firebase Auth, RTDB, paid Cloud Functions, or a Blaze upgrade. The callable-function implementation and Firebase emulator configuration remain in the source so the same transactional logic can be tested in isolation. `scripts/setup.mjs` is the earlier, optional full Firebase provisioning path; **use `npm run setup` for the simple login version**.

## Run on this computer

Requirements: Node 24 LTS or newer, the supplied Firebase service-account JSON, and access to the Firestore project.

```powershell
npm install
npm install --prefix functions
npm run setup
npm run build
npm start
```

Open **http://localhost:3001**. The server listens on all interfaces, so a phone on the same network can use `http://<computer-LAN-IP>:3001` if the Windows firewall permits it.

`npm run setup` initializes the existing private Firestore space without resetting scores or matches. It generates player codes and a session-signing secret **outside the repository**, at:

```text
C:\Users\HP\.friendly-feud\player-access.json
```

Open that file privately to get each player's name and code. Share only the appropriate player's code. The app never saves a code in local storage. Do not commit or publish this private file. Its session secret must persist across server restarts. Replacing that secret revokes existing sessions.

Set `GOOGLE_APPLICATION_CREDENTIALS` to a service-account path if the key is not in the project directory. The supplied `*firebase-adminsdk*.json` file is discovered automatically for this local checkout and is ignored by Git and Docker.

## Choose your names

On the **home page**, click your **profile photo/avatar** to open the separate profile settings page. Each player can save a display name (1-40 characters), choose their own colour, and enable or mute sound effects. Settings are not shown over a game. Colours sync to pieces, marks, boxes, darts, arrows, and aiming markers; pool keeps its standard numbered ball colours; Word Game hint colours keep their fixed meaning. Players cannot choose exactly the same colour.

Player Two uses the enhanced `D.png` portrait at `public/avatars/player-two-enhanced.png`. The original image is preserved. The built-in imagegen prompt and output details are recorded in `assets/avatar-enhancement.json`.

Audio effects are synthesized locally with Web Audio after the first user interaction, with no external audio downloads. Muting is saved per player across devices. Animations respect the device's reduced-motion preference.

Names default to Player One and Player Two when the space is first created. Existing names are preserved when the server restarts or `npm run setup` runs. `operator-config.json` supplies initial names for a new space; use the in-app control for later changes.

## Development

Start `npm run server:dev` in one terminal and `npm run dev` in another. The backend watcher restarts when server or game-action code changes, so Vite cannot leave the browser using a newly added action against an older server. Use `npm start` for the production server. Vite proxies `/api` to port 3001. Use `PORT` to change the backend port, updating the Vite proxy if necessary. After UI changes, `npm run build` updates the production app served by the Node process.

## Hosting for friends in different places

This version needs a **Node server with HTTPS**, such as a private VPS or a Node-capable hosting service. Firebase Hosting alone serves static assets and cannot run this server. Firebase Hosting currently shows a holding page with a local launch button. The shared online game needs this Node backend and must not be treated as deployed yet.

For a permanent deployment:

1. Deploy the source to a Node-capable server, or build with `server/Dockerfile` from the repository root.
2. Mount the service-account key privately and set `GOOGLE_APPLICATION_CREDENTIALS` to its container/server path. Never bake it into an image.
3. Mount a persistent private directory and set `FRIENDLY_FEUD_PRIVATE_DIR` to it. Copy the existing complete private directory there, including player-access.json and the SQLite database/WAL files, so sessions and game data remain stable. Restrict access to the server operator.
4. Run `npm run setup`, `npm run build`, then `npm start` behind HTTPS. Set `PORT` to the host's assigned port. The proxy must support streaming responses, preserve the public Host, forward the HTTPS protocol, and disable response buffering on `/api/events`.
5. Share the HTTPS link and each player's private code outside the repository.

Production remote hosting is not complete in this checkout. It requires a selected Node hosting destination and access to it. No paid plan or new account was purchased.

## Move responsiveness

Four in a Row and Tic Tac Toe show a local move preview immediately, lock only that move, and reconcile with the server response. A rejected or failed request rolls the preview back; the browser never awards points. Chat sends no longer lock game controls. Every game consumes the accepted state directly from its save response rather than waiting for another stream message. Older responses cannot replace a newer board or active-match pointer.

Live updates watch only the current and last match and send changed documents. Darts and archery use pointer gestures without an idle animation/render loop. Pool resumes from its settled state instead of replaying an old shot on entry. RPS and Scramble accept both same-round choices concurrently; Word Hunt accepts independent timed play.

The default Node server imports the existing Firestore space on its first run, then uses a **durable local SQLite database** as its authority. A move, its retry receipt, result, and score commit atomically to disk before acknowledging or broadcasting. A persistent outbox mirrors each transaction to Firestore in the background. A cloud outage no longer delays a move; unsynced writes survive a server restart and retry automatically. Two isolated HTTP runs on this laptop measured median move acknowledgements of 17 ms and 22 ms; observed individual moves ranged from 10 ms to 159 ms. This is a local test, not a promise about distant internet connections.

**Keep the entire private data directory permanently.** It contains `player-access.json`, `room-<project>.sqlite`, and any SQLite WAL/SHM files. Back it up with SQLite's online backup facilities or after stopping the server. Never discard this directory while cloud writes are pending. Mount it on persistent disk for deployment. Use exactly one Node server instance; browsers all connect to that same server. Do not run another writer against the Firestore mirror. After first import, Firestore is a backup mirror rather than a live input source. To use a different host, stop the old process and move its full private directory, including the database and outbox.

`FRIENDLY_FEUD_DIRECT_FIRESTORE=true` retains the original cloud-transaction mode for emulator tests and comparison. It must not run concurrently with the local-authority mode against the same space. The original conditional-write path remains available in that mode. Run setup before first server startup; make subsequent profile changes through the app.

## Data and privacy

All app data lives under `spaces/our-space`. The two member IDs are fixed server-side. The checked-in Firestore rules permit reads only to those configured Firebase UIDs and deny all client writes; the simple-login browser does not use the Firebase client SDK and has no Firebase token. The Node API checks its own signed cookie and membership before every action and read. It never exposes `sealed` or `requests` through its read or live-update endpoints.

The first answer is stored in the server-only `sealed` collection. The second answer atomically creates a member-readable reveal and deletes both sealed copies. A skip competes in the same authoritative server transaction, mirrored atomically to Firestore. Chat only reads the messages collection. Password/code values and answer contents are not logged by the application.

An accepted terminal move atomically updates match state, creates one result keyed by match ID, updates lifetime and game totals, and clears the active match. Request IDs persist locally through retries. Match history is the audit trail. Ending an unfinished match needs both players and awards no points.

`npm run setup` and server startup preserve existing membership and game data. The operator may update names, not member IDs. The server uses an unguessable signed session cookie, a distinct code per player, same-site cookies, origin checks, and a login attempt limit. Use one Node instance for accurate server-connection presence, or replace presence and rate-limit storage with shared infrastructure before running multiple instances.

The original full-Firebase deployment requires billing for Functions. It is not necessary for the simple-login server version. Firebase implementation references: [transactions](https://firebase.google.com/docs/firestore/manage-data/transactions), [callables](https://firebase.google.com/docs/functions/callable), [Auth persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence).

## Tests

```powershell
npm test
```

This runs 56 checks covering the eleven game engines, pool collisions and fouls, hidden submissions, aiming scores, word validation, and all Tic Tac Toe winning lines, both Four in a Row diagonals, horizontal/vertical wins, draws, invalid moves, all 400 prompt IDs, texts, and categories, live match updates, and deterministic last-two message previews.

For server integration, install Java 21+, then run the emulator and tests in separate terminals:

```powershell
npm run emulators
# In a second terminal:
npm run test:integration
```

The integration suite uses `demo-friendly-feud`, starts its own server on port 3101, and clears **only that emulator project's data**. It never writes test fixtures to the production project. Test codes go in a separate private `test-runtime` directory.

31 server integration checks passed: complete legal Four in a Row wins in all four directions and canonical move responses; profile colour and sound ownership plus concurrent colour validation; six-guess Word Game and private secret validation; eight additional two-account games through completion, private-state access, and exactly-once scoring; configured-project regression; display-name ownership, validation, login labels, and persistence; two-player login and cookie restoration; unsigned/forged access; sealed-data denial; cross-origin denial; concurrent starts; competing moves; exactly-once score awards; rematches; mutual abandonment; message retries and last-two ordering; atomic answer reveal; reply retries; skip/reveal races; Firestore rules; and live stream state restoration. See `TEST-RESULTS.md` for limitations.


## Scoreboard reset and fresh testing

The Scoreboard has **Request scoreboard reset**. Only the other player can approve it. **Keep scores** dismisses the request; **Reset scores** zeros wins, draws, and all per-game totals and begins a new visible score history. Earlier results remain in the private audit data, tagged with their previous score epoch. A retried approval cannot reset scores again. Resetting scores does not log either player out or interrupt an active match; its eventual result belongs to the new score epoch.

For a complete operator reset, stop the Node server and its watcher, then run `node scripts/reset-testing.mjs --confirm-reset`. This backs up the private data outside the checkout, clears games/chat/questions/results/receipts in SQLite and Firestore, zeros scores, resets question suggestions, and rotates the private session signing secret. Player profiles and player codes are preserved. Restart the server afterwards. Old sessions are invalid; clients return to login and discard old drafts. The fresh-testing reset requested on 29 November 2026 has already been performed.

## Installable PWA

The production build includes a web manifest, 192/512-pixel app icons, an Apple touch icon, standalone display mode, an install control on login/home, a service worker, and an offline connection screen. **Install app** invokes the supported browser install prompt or shows platform instructions. On iPhone/iPad, use Safari ? Share ? Add to Home Screen.

Host the full Node app over HTTPS for installation on phones. Plain HTTP LAN addresses are not installable secure origins; localhost works for local development. Firebase static Hosting by itself still cannot run this server. Preserve the full private data directory and mount the service account securely on the Node host. Service workers register only in production builds, so Vite development cannot cache old source modules. API requests, auth responses, live streams and private page content are never stored in the service-worker cache. Multiplayer play and chat require a network connection.

Installability reference: [MDN PWA installation requirements](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).


## App icon

The app mark combines two chat bubbles with the X/O game symbols. Its editable SVG is `public/icons/friendly-feud.svg`; PNG sizes, Apple touch icon and `public/favicon.ico` are generated with `python scripts/build-icons.py` (Pillow required). Browser metadata and the PWA manifest use these assets.


## Vercel deployment

`vercel.json` deploys both the Vite frontend and `api/index.mjs`. All `/api/*` paths route to the Node API function. This is required: a static Vite deployment alone cannot serve login, games or chat.

Configure these **server-only** environment variables for Production and Preview in the Friendly Feud Vercel project:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete supplied Firebase service-account JSON
- `FRIENDLY_FEUD_ACCESS_JSON`: the complete private `player-access.json`, keeping the existing player codes and signing secret

Do not use `VITE_` prefixes for either secret and do not commit their values. Redeploy after setting them. Install/build commands are defined in `vercel.json`, including the server function dependencies.

Vercel uses Firestore directly as its durable authority. It never creates a local SQLite database or generates new player codes in a function's temporary filesystem. Streaming connections reconnect every 45 seconds; online status is shared through server-only Firestore connection records. The separate persistent Node/SQLite hosting mode remains available for a single dedicated server. Avoid using that local SQLite authority against the same space while the hosted Firestore authority is in use; use `FRIENDLY_FEUD_DIRECT_FIRESTORE=true` for local development against the hosted space.

The startup screen reports API/network/configuration failures with a Retry button instead of staying on its loading screen. Missing Vercel secrets produce a safe JSON setup message without leaking secret values.

References: [Vercel Node functions](https://vercel.com/docs/functions/runtimes/node-js), [Vercel routing configuration](https://vercel.com/docs/project-configuration/vercel-json).

## Startup and profiles

Session and login responses include the authenticated room snapshot, so the home screen does not wait for another data request. Game room code and the Word Hunt dictionary load only when needed; fonts are served locally with font-display swap. Player One uses the supplied Nightfall photo. Loading uses a subtle orbiting X/O mark with reduced-motion support.

## Notifications and selective reset

Enable notifications on each device through Home avatar > Profile > Notifications. On iPhone/iPad, add the app to the Home Screen and launch it there first. Permission must be granted on the device. The app shows foreground activity banners, and Web Push provides background message/move alerts. Notification taps open Chat or the matching game.

The server generates VAPID keys once in a server-only Firestore document; no additional Vercel environment variables are needed. Device subscriptions and durable notification events are private server collections. Delivery runs after the API response through Vercel waitUntil, preserving move response speed. No Firebase Functions deployment is needed. OS push delivery still requires testing on both real devices after permission is enabled.

For an authorized chat/leaderboard reset, stop any legacy local SQLite writer and run `node scripts/reset-chat-scores.mjs --confirm-reset`. It backs up chat/results/root data under the private user directory, clears messages and result history, zeros all game totals, and updates chat/score epochs. It preserves profiles, sessions, codes, questions and game states. Use the direct Firestore local-server mode afterward.

## Multi-device sign-in and logout reset

Each player code identifies its account automatically and can be used on any number of devices. Codes ignore case and pasted whitespace. Correct codes remain usable even after failed attempts on a shared network; new logins never revoke other devices. Session cookies have independent device identifiers.

For an explicitly authorized global logout, run `node scripts/reset-logins.mjs --confirm-reset`. It increments the shared session epoch, closes old streams and invalidates all older cookies without changing player codes or game/chat data. Device notification registrations and stale presence records are cleared; already-approved push subscriptions register again after the player logs in. No Vercel environment-variable update is required.

## Chat layout, previews and game history

Chat uses a fixed header and composer around an independently scrolling transcript, with an X/O watermark. Tapping the latest-message row or the button beside Send expands game chat; its close button remains in the fixed header. Message groups retain their sent colour but omit sender names. The keyboard moves the composer above the visible keyboard area, hides the bottom navigation until dismissal, and leaves game dimensions frozen. Text inputs use at least 16px fonts to avoid focus zoom.

Each message transaction maintains a private room preview containing the latest two messages from each player, independently of how many the other player sends. `node scripts/refresh-chat-preview.mjs` safely initializes this derived preview from existing history after deploying the change. It never resets or rewrites message records.

Games > Game history loads completed matches on demand. Word Game shows saved guesses and correctness; Word Hunt saves both accepted and rejected attempts; new Word Scramble matches retain all five rounds. Older matches can show only the data originally saved (for example, old Scramble matches retained the final round only).

Notification setup now recovers approved device subscriptions after login and reports registration failures. Home offers Enable notifications, while Profile includes a device-specific test notification. Challenges, messages and turn changes create durable push events. The Vercel request lifecycle awaits scheduled work after sending the response, including client disconnects; temporary push-service failures are retried once and recorded privately. Physical device delivery still needs permission and device acceptance; automated tests exercise registration, payload encryption, service-worker handling and mocked delivery, not a real iPhone lock screen.

The visible in-game preview is one content-sized chat bubble containing only the most recent message. Tapping the bubble opens the fixed-header chat dialog. It keeps the message's saved colour, uses chat-bubble styling and has no expand arrow; long previews are limited to two lines. The server retains its existing small preview cache internally.

## Full saved-game pages and foreground notifications

History entries contain only the game name. Selecting one opens the same GameRoom and game components in a read-only route, with the saved board, hints, keyboard feedback, scores and result. Hints & game data exposes all saved guesses/answers and round data. Future matches capture an initial public-state frame and each accepted move atomically; a timeline slider reviews these states without making game actions. Timed Word Hunt uses the saved frame time. Older matches without frames fall back to their actual saved final state; missing historical moves are never fabricated. Agreed word-game endings preserve the chosen answer for the saved game.

The Games page places Resume current game before its catalogue. Colour settings now offer twelve named swatches with improved text contrast. Four in a Row uses an audible impact sound and device-local sound deduplication, including moves received from another device using the same account.

A device reports foreground/background state through authenticated, owner-scoped activity requests and a short heartbeat lease. The server skips native Web Push for foreground devices; their open app uses separate in-app activity banners. Inside the current live game, move/challenge banners are suppressed, with a compact turn indicator and move audio instead. Background devices retain native pushes. Profile test notifications also respect foreground state and show an in-app test when open.

## Swipe back

Swipe right from the left edge of a game to return to Games (or History for a saved match). The same edge swipe closes expanded in-game chat without leaving the game. Vertical chat scrolling, short taps, input editing and swipes beginning inside the board stay independent. Explicit back/close buttons remain available.
