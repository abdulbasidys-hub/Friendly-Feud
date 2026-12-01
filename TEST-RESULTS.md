# Verification — 29 November 2026

## Passed

- `npm run build`: React + JavaScript production bundle builds successfully.
- `npm test`: 79/79 game, physics, prompt-bank, and browser-adapter regression checks.
- `npm run test:integration`: 31/31 checks using Firestore Emulator and the direct Firestore path.
- `npm run test:local`: 12/12 two-account HTTP checks using the production SQLite path with Firestore Emulator as the backup mirror. Restart recovery, concurrent RPS choices, secret privacy, dots, flick darts, chat/sealed answers/replies, and eventual backup passed.
- Firebase Admin SDK accessed the real project and initialized `spaces/our-space`.
- Membership rules deployed to the real Firestore project.
- Simple-login private codes generated outside the repository; server startup tested.
- Production runtime dependency audit: eight moderate transitive advisories in the Firebase Admin SDK dependency tree; no high or critical production advisories. Resolving those remaining advisories requires an Admin SDK major upgrade. Development tooling also reports advisories.

- Display-name editing: both members can save their own names; invalid names are rejected, targeting another UID cannot change that player, and names survive startup and setup reruns. Login labels use the saved names.

- Project configuration regression: server actions share the explicitly configured Firestore client and work without project-ID environment variables.

- Eight added React game screens rendered successfully in a component smoke check.
- All eight added games completed through the two-account API, persisted results and per-game scores, protected hidden state, and survived a retried final move without another award.

- Reference Word Game hints (PANTHER against NUCLEAR), repeated letters, sixth-guess victory, exhaustion, malformed inputs, private secret storage, and exactly-once scoring passed.
- Profile colour ownership, distinct-colour races, validation, sound preferences, and login colour restoration passed.
- Component markup checks passed for 42 tap-to-drop slots without X/O or arrow controls, 42 Word Game hint cells, its 28-key keyboard, settings controls, and Player Two image binding.

## Responsiveness and Four in a Row

- Full legal games tested horizontal, vertical, rising-diagonal, and falling-diagonal victories through both accounts. Four or more contiguous discs win; the complete connected line is marked. A full board is checked for victory before a draw.
- React interaction test held the save response unresolved and verified the disc was already drawn. Double taps produced one request, confirmed moves kept their disc, and failed saves rolled back.
- Client protocol tests rejected older move responses and stream snapshots, including stale active-match pointers. Match updates did not rerun chat subscriptions.
- Stream tests verified that only the active and last match are watched, and updates contain one changed document.
- Gesture controls have no idle animation/render loop. Tests validate flick mapping and malformed gestures. Reopening pool did not replay the previous shot or lock shooting for an old animation.
- Conditional-write tests verified Firestore version preconditions, safe conflict fallback, and one atomic result/score/retry receipt for a winning move.
- Isolated real-Firestore benchmarks: the transaction-only path averaged 1,046 ms over seven accepted moves. Two conditional-write samples averaged 477 ms and 556 ms; the latter recorded zero transaction fallbacks. Network variation remained visible (308-1,046 ms in the latter sample). The local disc preview no longer waits for confirmation. QA fixtures were removed after each run.

## Current local server and gameplay revision

- New authoritative storage commits to SQLite with WAL and FULL synchronization, then broadcasts locally; an ordered durable outbox replicates to Firestore. Offline-cloud and restart tests verify accepted moves persist and later mirror successfully.
- Two local HTTP runs each sampled six accepted two-account Four in a Row moves. Their medians were 16.6 ms and 22.3 ms; individual moves ranged from 10.4 to 158.8 ms. Opponent stream delivery completed within the 300 ms test bound. These numbers describe this laptop and an emulator-backed mirror, not a remote internet deployment.
- The real local server was restarted with the existing private directory, imported existing Firestore data, and reported `storage: durable-local`, zero pending backups and no backup error. No user-space game or chat test data was created.
- The fitted-stage interaction test verifies containment at 390 by 300 and after reducing available height to 180. Single-tap dots draws immediately with one request, rolls back on failure, setter input is plain text, delegation is exposed, and RPS displays both choices and the winning hand.
- Secret API tests verify only the Word Game setter can read the live answer, including after delegation; the guesser can read it after a successful terminal guess.
- Darts tests cover 101 configuration, gesture-derived bull, three darts, straight-out, optional double-out, and bust restoration. Archery tests cover three arrows per visit and first two round wins. Word Hunt tests cover independent 80-second timers, dictionary/adjacency, duplicate ownership, length scores, expiration, and no late points. The server expires a round even after the player closes their browser.
- Fresh Word Hunt boards use shuffled balanced letter dice. Dictionary initialization happens at server startup rather than delaying the first claim.
- Existing active games preserve their saved rules; start new Archery and Word Hunt matches to use the new round/timed formats.

## End-match requests, cards, and phone viewport follow-up

- All eleven games passed proposal, decline/resume, renewed proposal, acceptance, stale-token rejection, requester rejection, replay safety, private-secret deletion, and no-score-change checks.
- The local two-account HTTP test verified both players see the pending request, Continue keeps the game active, and End gives both the same abandoned state with an empty active-match slot.
- Component tests verified the recipient popup's two decisions, absence of that popup for the requester, and automatic return to Games for both client roles after abandonment.
- Card tests verified one full-card launch button, single activation, a disabled starting state, and removal of the separate arrow button.
- Viewport tests verified visual-viewport width/height/offset updates during a simulated phone keyboard resize, body scroll locking, bounded content scaling, and cleanup on leaving a game. The board's unscaled content is now absolutely positioned so it cannot expand the available grid row.
- Browser accessibility inspection connected to the existing game. The user stopped Computer Use with Escape before phone visual inspection could be completed. No further browser interaction was performed.

## Dots and Boxes sizes and ownership marks

- Fresh matches offer 4 by 4, 5 by 5, or 6 by 6 **boxes**, producing 16/25/36 boxes and 25/36/49 dots. The server validates and persists the chosen size. A concurrent start resumes the existing board rather than changing its size.
- Full-board tests passed for all three sizes, including nearest-line mapping, all edge bounds, exact box counts, score totals, retained turns, and two-box captures from a shared edge. Existing nine-box saved games retain their geometry.
- Component tests verify a large X in each owner's colour, per-player counters derived from owned boxes, correct dot counts for all sizes, and selection/launch/cancel in the pre-game dialog.
- Two-account local HTTP checks verify all selected board sizes are visible to both players, malformed sizes fail, a second start cannot resize an active match, and each capture increments the owner count.

## Universal end-game popup and 20 Questions conversation

- Rendered all eleven game rooms and verified that each exposes the same End game control. Rendered the recipient popup for every game, checked the game name and both End/Continue decisions. The shared backend end protocol and automatic return to Games remain unchanged.
- 20 Questions renders player-labelled question/answer bubbles in its own scrollable log, with a dedicated question/guess composer and quick response choices. It fills the available game stage without scaling down a growing transcript. Main chat remains a separate labelled region below it.
- Component tests checked game-only question, guess, and answer actions, private keeper-only secret retrieval, secret exclusion from the transcript, correct message ownership, legacy history compatibility, and separation of the main-chat region.
- The two-account HTTP check played a secret/question/answer/wrong-guess sequence, confirmed main-chat history was byte-for-byte unchanged for both accounts, and verified the guesser could not retrieve the secret.
- Production build and the 74-test suite passed. The local HTTP integration suite passed all eleven checks.

## Keyboard overlay behavior

- The game viewport is frozen during input focus, keyboard opening, and the blur/closing animation. A simulated resize from 844px to 320px keeps the game at 844px and moves only the focused compose row above the keyboard. The row retains its layout space; pending-send feedback is positioned outside layout flow.
- Phone keyboard resizing cannot accidentally activate the compact landscape game layout. Ordinary viewport resizing after typing ends still updates the game size normally.
- Composer tests verify focus is retained while a message saves, a failed send retains its draft and focus, and a successful in-game send clears the draft and blurs the input. The full Chat page retains focus for its next message.
- The 20 Questions game composer also floats its focused input row above the keyboard without resizing its conversation.

## Reset, session revocation, copy cleanup and PWA

- Score reset tests cover request/decline/accept, requester self-approval rejection, stale requests, exactly-once approval, zero wins/draws/per-game totals, and a later win in the new score epoch. Both account sessions remain active for a normal consensual score reset.
- The owner-authorized full test reset cleared 92 real app records. A private backup was saved outside the checkout. SQLite and Firestore now contain only the fresh space root; all scores are zero, with no active match or test conversation/questions. Profiles and player codes were preserved.
- The session signing secret was rotated. Public session checks return signed out, protected reads return 401, and client tests verify expired live sessions close their stream and return to login while clearing app drafts. Unrelated local storage is retained.
- PWA manifest/icons/offline page/service worker are served successfully. Worker tests verify API/auth/stream traffic is never cached and offline navigation returns only the connection screen. Static service-worker responses use no-cache to allow updates.
- Production bundle built. 78 unit/component tests and 12 isolated local HTTP checks passed. Browser/device installation and a remote HTTPS deployment remain unverified.

## Vercel startup and hosted API repair

- Confirmed the deployed frontend returned HTTP 200 while `/api/session` and `/api/health` returned 404. The previous startup catch recorded an error but left the user state undefined, causing a permanent loading screen.
- Startup now subscribes before restoring the session, renders a visible connection error, and retries restoration. A missing/non-JSON API response can recover to the two-player login after the backend is available.
- Added a Vercel Node API entrypoint and rewrites for all API paths. Credentials and player access settings load from server-only environment variables. The Vercel backend uses Firestore directly and never creates ephemeral SQLite/player-access files.
- Hosted-mode integration tests passed login for both players, rewritten query parameters, a full game with scoring, chat, End/Continue, and a live event stream. Stream requests reconnect within the configured function duration and share connection presence through server-only Firestore records.
- All 79 unit/component tests, 12 existing local-server integration checks, five Vercel-mode integration checks, and the production build passed.
- Live Vercel API availability was subsequently verified using the configured server-only environment variables; no Vercel account access or committed secrets were required.

## Post-login Vercel data loading

- Live login succeeded and issued a valid session cookie, but authenticated root/message reads returned 403. Vercel's pre-parsed rewrite parameter named `path` conflicted with the application's `path` query argument.
- The API wrapper now discards the platform-injected query object and lets Express parse the canonical URL. The rewrite route parameter is named `endpoint`, preventing future collisions.
- The hosted-mode fixture now reproduces Vercel's injected query object; it failed with the same 403 before the fix and passes root reads, gameplay, and chat afterward.
- SSE cleanup now follows response closure rather than request-body completion. The fixture emits an early request-close event and verifies later game-state changes still arrive on the stream.
- Post-login loading errors show a Retry screen instead of trapping the player on a loading page. No Vercel account access is needed for this update; the GitHub integration deploys it.

## Not verified

- Visual browser review, mobile keyboard layout, and desktop keyboard play: the Computer Use tool stopped because it could not reliably identify the active browser URL.
- Two independent full browser sessions and cross-device sleep/reconnect acceptance: API clients and server connections were tested; full browser sessions were unavailable.
- Full cross-device acceptance on the production HTTPS host: deployment and API behavior are verified, but two physical-device play sessions remain user testing.
- Firebase Auth/RTDB/Functions production provisioning: superseded by the owner's request for a simple login. The service account could not enable the missing services; the project reported no billing.

Firebase Hosting shows a holding page; the working app is the Node-backed version. Use `http://localhost:3001` for the verified local server until a Node host is configured.

## Startup performance and Nightfall profile

- Session restoration and successful login hydrate the room immediately from the same response. Anonymous responses omit private room/match data. Regression tests verify no second blocking data fetch is required.
- Removed eager Word Hunt dictionary initialization and split game-room JavaScript from the initial home bundle. Fonts now load from same-origin files with swap rendering, avoiding external stylesheet blocking.
- Replaced filler loading text with an orbiting X/O mark; removed redundant navigation/header wording. Player One uses the supplied Nightfall image, losslessly encoded as WebP.
- All 80 unit/component tests, five Vercel-mode integration checks and the production build passed. Browser visual/mobile acceptance remains outstanding.

## Questions, compact chat and match celebrations

- Renamed Ask Us to Questions in navigation, Home and the page heading. Removed the chat participant heading and message date/time labels. Consecutive messages from the same sender share one compact bubble and a single current display name, including Home and in-game previews.
- Profile action responses immediately update the subscribed room profile and player-picker names without waiting for SSE. All game/chat/score name displays resolve from current profiles rather than message-time snapshots.
- Every won/drawn game can show a full-screen animated result with current winner name, photo and colour, replay, Games and View board controls. Reduced-motion preferences are respected.
- Passed all 82 unit/component tests and production build. An isolated headless Edge browser fixture verified Questions navigation, merged chat groups without timestamps, blank composer, profile rename across Home/Chat, full-screen result and dismissal with no browser errors. Controls fit at 390x844 and 320x568; screenshots of chat and results were visually reviewed. This fixture never accesses Firebase or live player data.
- Run the browser check after building with `npm run test:conversation-browser` (Microsoft Edge required); local screenshots are ignored under test-artifacts.

## Home layout corrections

- Fixed the score selector that unintentionally styled every nested player-name/status span as a large win total. Score values now have an explicit class; players have equal-width columns with avatars, readable names, totals and a separate lead summary.
- Removed platform-dependent decorative asterisks from the greeting and Questions card. Replaced the lower home-card layout with a compact icon/title/link grid and balanced Chat spacing.
- Production build and all 82 unit/component tests passed. The isolated Edge fixture now checks home layout at 320, 390, 430, 768 and 1280px, including name typography, scoreboard height, no horizontal overflow and no Questions title/link overlap. Phone Home and lower-card screenshots were visually inspected. Existing chat, profile rename and winner-dialog browser checks continue to pass.

## Message colours preserved at send time

- New chat messages capture the sender profile colour in the same transaction that creates the message. Client-supplied colours are ignored; duplicate send retries preserve the original colour. Existing messages are not rewritten.
- Main Chat, Home and game previews render saved message colours with contrasting text. Consecutive messages group only when both sender and saved colour match; legacy messages retain their existing neutral styling.
- All 82 unit/component tests, six Vercel API checks and the production build passed. The hosted-adapter fixture verifies a blue message remains blue after a pink profile update and duplicate retry, the next message is pink, and the other player uses their own colour. Browser checks confirm the saved bubble colour remains stable across profile edits.

## Notifications, Home match brief and selective reset

- Added private, transactionally-created message/move notification events, recipient-scoped Web Push subscriptions, persistent VAPID setup and deduplicated delivery with stale-device cleanup. In production delivery uses Vercel waitUntil so alerts do not block move responses. Push payloads identify the sender using their current name without including private game answers.
- Profile offers explicit device permission controls; service-worker alerts link to the correct chat/game. Foreground activity ignores initially loaded history and own actions. Browser/OS permission and real-device background delivery require user-device acceptance; no automated test claims those were physically observed.
- Home now uses staggered player/score rows, omits all lead-by text and the full game catalogue, and offers a current-game brief with live classic-board preview. Opening Home no longer automatically enters an existing match.
- Passed 87 unit/component tests, seven hosted-adapter integration checks, production build and the phone/desktop browser fixture. Added tests for push recipient isolation, duplicate delivery, expired devices, retryable failures, private VAPID config, authenticated device endpoints, notification taps, old-history suppression, own-action suppression, and Home current-game entry. Updated Home screenshots were visually reviewed.
- Added an operator-only selective reset with a private backup; it preserves player profiles/sessions and all game/question data. Chat epochs remount loaded chat history so old accumulated messages cannot linger after reset.

## Global login reset and simultaneous devices

- Login resolves the player from the code even when the other player was selected. Code checks normalize case, spaces and invisible clipboard characters. Failed-attempt throttling applies to incorrect codes and cannot lock out a correct code on the same network.
- Independently signed device cookies permit simultaneous sessions for both players. A shared Firestore session epoch revokes all old cookies and live streams without rotating codes or changing Vercel secrets. Open clients clear their private state on a revocation event.
- Added an operator-only logout reset that increments the session epoch and clears old presence/push registrations, preserving all profiles and game/chat data.
- Hosted-mode integration tests verify six simultaneously valid device cookies, account identification despite the wrong picker selection, valid login following fourteen incorrect attempts, stream closure after a global reset, old-cookie rejection and successful new login using unchanged codes. All nine hosted-adapter checks passed. Unit/component tests and the production build also passed; the browser regression fixture remains covered.

## Fixed chat panes, keyboard overlays, history and notification recovery

- Main and expanded game chat now have separate fixed header/composer rows and a bounded scrolling transcript. Removed sender-name headings from all chat bubbles and added a tiled vector X/O watermark. The expand control is beside Send. The game preview preserves exactly two messages from each player in separate lanes; a transactionally maintained room preview avoids dependence on the last N messages overall.
- Moved End game into the compact game header and removed the top hint, help button, player-name strip and move counter. Existing mutual end-game decisions remain intact.
- Added completed game history with word/guess outcomes, correct and rejected Word Hunt attempts, and five-round histories for future Scramble matches. Older matches retain their originally available data only.
- Browser tests scroll a long transcript, verify unchanged header/composer/close positions, simulate keyboard opening in main and expanded chat, verify only the composer rises, hide and restore navigation, and preserve the game height. Checked 320-1280px layout widths and visually reviewed main/expanded keyboard screenshots. These are desktop browser viewport simulations; a physical iOS keyboard was not automated.
- Fixed receive audio for a first incoming message and resumed audio before playing; touch-end gestures unlock sound on mobile. Audio tests verify different send/receive notes and preference handling.
- Production diagnosis found zero registered push devices. Recovery now waits for service-worker readiness, re-registers approved subscriptions, exposes errors and offers a Home enable control plus a per-device test. New-match challenges now create push events; sequential games identify the recipient turn. Vercel retains action and delivery work after the response, transient failures retry once, and missing devices are recorded accurately.
- Passed all 93 unit/component tests, 11 hosted API integration checks, production build and expanded phone/desktop browser regression checks. Push tests include recipient isolation, valid VAPID authorization, encrypted payload generation, registration recovery, test-device ownership, turn/challenge events and notification-click routing. Actual background delivery on the players' devices remains dependent on granting permission and confirming the device test notification.

- Final visual QA caught a legacy 25px cap on preview bubbles; removed that cap and the old landscape rule hiding previews. Browser assertions now verify all four paragraphs fit inside visible bubbles and the preview container, rather than only counting DOM nodes. Preview entrance animation is disabled to keep this compact area stable. Selective chat resets also clear the derived preview cache.

## Single latest-message game preview

- Replaced the two player columns with one compact latest-message row. The entire row opens expanded chat; the button beside Send remains available. The row retains the message's saved colour and limits long text to one line.
- All 93 unit/component tests, production build and browser checks passed. The browser fixture verifies exactly one newest message, a full-width row under 34px tall and a row click opening the fixed-header chat dialog, including its keyboard and close-button checks.

## Full game history, natural message bubbles and notification context

- Replaced expandable text history cards with game-name-only links into the full GameRoom. Archived stages disable controls and isolate replay selection from the live active match. Word boards retain all saved letter hints and keyboard feedback; the data dialog includes per-letter hint tiles and saved answers/results. New initial/move/final public snapshots are committed atomically, deduplicated with actions, and read through paginated timeline queries. Private answers remain excluded until the game ends. Older records display their saved final state rather than reconstructed moves.
- Latest in-game message now uses content width, chat styling, no arrow and a tap-to-open action. Resume current game is above the Games catalogue. Settings use twelve named colour choices and luminance-based text contrast.
- Four in a Row impact tones are audible at phone-speaker frequencies, with resumed audio and stronger gain. Device-local move markers prevent duplicate own sounds while allowing other-device moves on the same account to sound. Browser checks capture generated tones for a local move, an opponent move and a same-account remote move.
- Device activity is authenticated and owner-scoped. Foreground devices skip system push and use in-app feedback; background/expired-presence devices receive pushes. The current game suppresses move/turn banners, shows the relevant turn indicator and retains audio. Tests verify owner isolation, both foreground/background transitions, lease expiry and foreground test-notification handling.
- Browser coverage opens a complete saved Word Game board, checks visible hint cells and data, steps a saved Tic Tac Toe board backwards/forwards, and verifies no game writes during replay. Added screenshots review the saved game and colour palette. Physical mobile sound output and OS delivery remain real-device acceptance; simulated audio and delivery paths are exercised automatically.

- Validation for this update: all 94 unit/component tests, 12 Vercel-mode API checks and production build passed. The expanded browser fixture covers full saved boards and per-letter hints, replay without writes, content-width arrow-free message tapping, top-positioned resume control, all twelve palette options, foreground test banners, and three separate Four in a Row audio scenarios. Activity updates are retained by the Vercel handler through page-close disconnects.

- Added left-edge right-swipe navigation for live/saved games and expanded game chat. Unit tests distinguish back swipes from board gestures, vertical scrolling, input selection and short drags. The browser fixture swipes back to Games, verifies the top Resume button, and swipes expanded chat closed while keeping its game open. Validation now passes 96 unit/component tests, 12 hosted API checks, production build and expanded browser checks. Activity ordering tests cover delayed heartbeat/registration requests so they cannot override newer foreground/background transitions.
