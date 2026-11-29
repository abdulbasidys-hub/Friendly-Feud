# Friendly Feud
## Build brief for the coding agent

Build a private, responsive web app for two existing friends who live far apart and have never met in person. Either can open the app alone, leave a message or answer a question, and return hours later. They can also play together live. Deliver working Firebase-backed flows on phone and PC. The two confirmed games are Four in a Row and Tic Tac Toe.

### First visit and returning visits
Use one permanent private space. Provision exactly two Firebase Auth accounts with separate email/password credentials and stable UIDs. Supply a private operator setup step for creating the accounts, configuring the two permitted UIDs and setting display names. Deliver credentials outside the repository. A first visit on a device asks for sign-in. Restore that same identity automatically on later visits, show a brief loading state during restoration and resume the active match when appropriate. Both friends may each use a phone and laptop simultaneously. Omit public signup, invites, account switching, logout controls and inactivity sign-outs. Use browserLocalPersistence before sign-in. Clearing site data, using private browsing or administrative session revocation may require sign-in again. Never store a password yourself.

### Home and scoreboard
On entry, show both names, online status, all-time wins, and who leads by how many. For 12 wins versus 9, show “Ada leads by 3”. At equal totals show “Tied at 9 wins each”. At zero show “First win is up for grabs”. Include Games, Ask Us and Chat. Let each friend open the scoreboard for wins by game, draws and chronological match history (game, outcome, time). Localize dates and times to the viewing device.

Award one lifetime win per completed winning game. A draw grants neither friend a win. Chat, questions and skipped prompts have no points. Preserve the tally across devices, game changes and rematches. Keep the per-game records so totals can be verified from match history.

### Games
Use one active match for the pair. Either friend may start when the space is idle. Route a concurrent start to the existing match. Persist each accepted move so the friends may take turns at different times. Leaving the page, losing connectivity or putting a phone to sleep preserves the match. Both players may agree to end an unfinished match without a win. Each rematch creates a fresh ID and alternates the starting player relative to the previous match; first match uses the creator. Keep turn order independent of device.

| Game | Moves and finish |
| --- | --- |
| Four in a Row | 7 columns by 6 rows. Pick a column and drop into its lowest empty cell. Four or more contiguous discs horizontally, vertically or diagonally wins. Reject full columns. Check victory before testing for a full-board draw. |
| Tic Tac Toe | 3 by 3. Starting player takes X, second takes O. Pick an empty square. Three in a row horizontally, vertically or diagonally wins. A full board without a winner is a draw. |

Show whose turn it is, mark the winning line and offer Rematch or Back to games on completion. Support tap, mouse and keyboard. Give Four in a Row columns a focusable control; give Tic Tac Toe cells row/column and occupancy labels. Pair player colors with different symbols.

### Chat during play
Use one ongoing private conversation across both games and Ask Us. Every match screen has a bottom composer and the latest two actual messages floating immediately above it, with sender names. At zero messages show only the composer. At one show one bubble. A third pushes the oldest out of the preview. Show both sent and received messages, wrap or truncate long previews and open the full message on tap. Never auto-dismiss the preview on a timer. Keep scrollback in full Chat, page older messages, and return to the same match and draft. Closing chat never makes a move. Render text as text.

Reserve space below the board for both bubbles and the input. On narrow devices or with the keyboard open, allow the board/content to scroll above the composer; account for safe-area insets. Do not overlay playable cells. On PC keep the same bottom relationship. Order confirmed messages by server timestamp then ID. Use a client-generated ID retained through retries to send each message once. Mark pending sends locally and preserve drafts on failures. The preview listens only to chat messages; it must never contain a sealed answer.

### Ask Us
Either friend can write a question or tap **Suggest a question**. The button loads an editable draft from the 400-question bank below. Offer Another suggestion, Edit, and Ask both of us. Only the last action publishes it. Do not schedule daily prompts. For variety, shuffle unused IDs and exhaust them before recycling. Track published preset IDs for the pair; hold a per-device shuffle bag to prevent repeated previews within a browsing cycle. Preserve the original preset ID if an edited suggestion is sent. Custom questions have no preset ID.

Both people, including the author, submit their own answer to the same prompt. Display pending threads so either can respond later. The first submission locks that person's answer and exposes only their submitted status to the other. The second submission atomically makes both answers available to both people, including on their other devices. Show replies under the revealed pair. Allow either friend to skip before reveal; close the question and discard any sealed answer. A skipped thread cannot be reopened. Never put answer text in notifications, analytics, logs, shared drafts or ordinary chat automatically.

### Firebase implementation
Use Firebase Hosting, Authentication, Cloud Firestore, Realtime Database (RTDB) and callable Cloud Functions. React and TypeScript are a suitable default for a fresh project. Use the Firebase Emulator Suite for local development. Provide setup instructions for the owner, including any billing prerequisite for deploying Functions. Use a dedicated Firebase project for the pair.

| Data | Suggested location and authority |
| --- | --- |
| Pair and profiles | Single space with two server-provisioned UIDs and display names. Membership is immutable to clients. |
| Match state | Firestore space/matches/{matchId}. A transaction checks membership, expected move number, game, turn, bounds and terminal state. Use request IDs for retry safety. |
| Lifetime score | On the winning or drawing move, atomically finish the match, clear active match, create result keyed by match ID, update lifetime/per-game totals and record the win or draw. A replay returns the existing result. Store abandoned outcomes separately. |
| Chat | Firestore space/messages/{messageId}. Validate sender UID, server timestamp, nonempty text, a reasonable length limit, and membership. Use the same collection for paged history and a last-two listener. |
| Questions | Firestore space/questions/{id} holds prompt, author, optional source ID, status and submission flags. Store unrevealed text in a separate server-only collection, inaccessible to both clients. |
| Reveal and replies | Callable submitAnswer verifies membership and open status in a transaction, accepts one immutable answer per UID and reads the other sealed answer. On second answer, atomically write one member-readable reveal containing both answers, close submissions and delete sealed copies. A skip transaction competes against that same question state; only the first valid terminal transition succeeds. Replies reference a revealed question. |
| Presence | RTDB presence/{uid}/connections/{connectionId}. Allocate a distinct pushed key per tab/connection on every reconnect. On .info/connected, await onDisconnect().remove() registration before writing the key. The icon is online if at least one connection exists for that UID. Closing a single tab or laptop must preserve the phone's status. |

Use full Firestore paths under spaces/{spaceId}/… for the shorthand above. Deny by default. Rules in BOTH databases restrict reads to the two configured UIDs; allow presence writes only under the caller's own UID. Membership checks in every callable are mandatory because the Admin SDK bypasses client rules. Permit client writes only where explicitly validated. Keep moves, terminal outcomes, score updates, sealed answers and reveal transitions server-authoritative. Never put sealed fields in a shared readable document or rely on CSS to conceal data. Provide checked-in rules, indexes, configuration examples and emulator commands without credentials.

Show the presence icon directly beside each displayed player name on home, scoreboard, chat header and match header. Use a green dot and accessible “Online” label, muted hollow dot and “Offline” label; show “Status unavailable” while disconnected or before first sync. Presence denotes a live app connection, not proof somebody is reading. Keep authentication independent of presence. For game moves or answers that require server confirmation, retain drafts and allow a deliberate retry after reconnection. Derive the final state from server acknowledgement.

Firebase implementation references: [Auth persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence), [multi-connection presence](https://firebase.google.com/docs/database/web/offline-capabilities), [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions), [security rules](https://firebase.google.com/docs/rules).

### Delivery checks
- Use two distinct accounts and a second browser context for each. Close, reopen and refresh. Verify identity, pending questions, match and score restore on each device. Attempt access signed out and as a third UID using emulator tests.
- Disconnect one of a user's devices while the other remains online. Then disconnect the last one, allow disconnect detection, and reconnect. Check both users' views and the observer-offline state.
- Test every winning direction, a draw, invalid moves, simultaneous moves from two devices, retried final moves, rematches and abandoned games. History and totals must agree. No double award.
- Send three messages during each game. Only the last two appear. Open full chat, send, return, and continue the same turn. Check mobile portrait, keyboard raised, long text, desktop keyboard navigation and a device reconnect.
- Before both submit, try reading answers through the client SDK, including direct document reads and collection queries. Verify denial. Race second submission against skip; test duplicate submits, offline retries and cross-device reveal.
- Ship all 400 prompts below as static structured data with stable ID, category and text. Validate ID uniqueness, text uniqueness, exact count and 20 items per category. Test editing a suggestion, discarding it, drawing another and cycling the bank.
- Deliver runnable source, setup/deploy instructions, Firebase rules and test results. A working two-account session on two independent clients is the acceptance target.

## Preset question bank
The following 400 entries are the shipping copy. Keep these IDs stable when making copy edits. All questions work for people who have never met in person; future visits are hypothetical.


### First impressions

- Q001 · What did you notice first about the way we talked?
- Q002 · What made you want to reply the second time?
- Q003 · Which early conversation do you remember most clearly?
- Q004 · What did you initially guess wrong about me?
- Q005 · What surprised you about your own first impression?
- Q006 · When did our messages start feeling familiar?
- Q007 · What made it easier to be yourself around me?
- Q008 · What would you tell yourself before our first conversation?
- Q009 · Which of your traits probably took me longest to notice?
- Q010 · What clues tell you someone has a similar sense of humor?
- Q011 · What do you usually reveal about yourself first?
- Q012 · What makes a stranger feel easy to talk to?
- Q013 · Which question do you wish people asked when getting to know you?
- Q014 · What did you think we would have in common?
- Q015 · When have you changed your mind about someone after a single message?
- Q016 · What is one thing your profile picture could never tell me?
- Q017 · What nickname would your younger self have chosen online?
- Q018 · What is the difference between your first-message self and your comfortable self?
- Q019 · Which topic could have made us friends five years earlier?
- Q020 · What would make a good title for the first chapter of our friendship?

### Everyday life

- Q021 · What sound usually starts your morning?
- Q022 · Which part of your day would surprise me if I could watch it?
- Q023 · What is the view from the spot where you usually reply?
- Q024 · What is the most reliable sign that your day is going well?
- Q025 · What do you do during the five minutes before you leave home?
- Q026 · Which ordinary chore do you secretly enjoy?
- Q027 · What small inconvenience can throw off your whole morning?
- Q028 · What do you look forward to on your way home?
- Q029 · Which object do you reach for most besides your phone?
- Q030 · What time of day feels most like yours?
- Q031 · What does a slow Sunday look like where you live?
- Q032 · Which smell means the day is almost over?
- Q033 · What is your favorite excuse to step outside?
- Q034 · What would I hear in the background of a call right now?
- Q035 · Which everyday decision takes you surprisingly long?
- Q036 · What is the first thing you do when you have the place to yourself?
- Q037 · What tiny purchase makes an ordinary day better?
- Q038 · What changes first in your routine when you get busy?
- Q039 · Which habit did you pick up without noticing?
- Q040 · What made today different from yesterday?

### Where we live

- Q041 · What local expression would you have to explain to me?
- Q042 · Which street food would you want me to try first?
- Q043 · How can you tell the season is changing where you live?
- Q044 · What do people from elsewhere misunderstand about your area?
- Q045 · What would you photograph to show me your neighborhood without naming it?
- Q046 · Which local sound would you miss if you moved?
- Q047 · How do people usually give directions where you are?
- Q048 · Which local celebration would be fun to show me on a call?
- Q049 · What do people argue about good-naturedly in your town?
- Q050 · What do shopkeepers around you know by heart?
- Q051 · Where would you go near home to clear your head?
- Q052 · What does rain change about a normal day there?
- Q053 · Which word from your area deserves wider use?
- Q054 · When does your neighborhood feel most alive?
- Q055 · What is an everyday sight there that still catches your eye?
- Q056 · Which part of local life would a visitor overlook?
- Q057 · What food is especially good at a particular time of year?
- Q058 · What do children play in the streets or yards near you?
- Q059 · If you recorded ten seconds of home, what would you capture?
- Q060 · What about where I live are you most curious to understand?

### Growing up

- Q061 · What did you collect when you were little?
- Q062 · Which childhood game had rules only your group understood?
- Q063 · What did you imagine adulthood would feel like?
- Q064 · Which childhood meal can you still picture?
- Q065 · What were you proud of learning to do alone?
- Q066 · Who introduced you to a hobby you still remember?
- Q067 · What was your favorite hiding place as a child?
- Q068 · Which school subject surprised you by becoming useful?
- Q069 · What did you used to save pocket money for?
- Q070 · What was a harmless rule you tried to get around?
- Q071 · Which childhood invention of yours almost worked?
- Q072 · What did teachers usually notice about you?
- Q073 · What advice would you give yourself on your first day of secondary school?
- Q074 · Which small childhood tradition would you bring back?
- Q075 · What story did you ask to hear repeatedly?
- Q076 · What did you believe for longer than you care to admit?
- Q077 · What childhood skill could you probably still demonstrate?
- Q078 · What did friendship look like to you at age ten?
- Q079 · Which childhood ambition still has a little pull?
- Q080 · When did you first feel trusted with real responsibility?

### Food and little rituals

- Q081 · What meal do you make when you want to feel at home?
- Q082 · Which ingredient do you measure entirely by instinct?
- Q083 · What food would you defend even if everyone else disliked it?
- Q084 · What snack disappears too quickly around you?
- Q085 · What is your preferred breakfast when time is unlimited?
- Q086 · What kitchen mistake taught you something useful?
- Q087 · Which food do you associate with somebody's kindness?
- Q088 · What would you order for us to compare from our own cities?
- Q089 · Which food opinion has changed for you?
- Q090 · What is your favorite way to improve leftovers?
- Q091 · What combination sounds strange but tastes good to you?
- Q092 · Which meal is worth the extra washing up?
- Q093 · What drink suits a long evening conversation?
- Q094 · What food do you prefer buying from a particular person?
- Q095 · What recipe would be fun to talk each other through?
- Q096 · Which part of preparing a meal feels calming?
- Q097 · What would you put on a menu named after your week?
- Q098 · What did you learn about someone through their cooking?
- Q099 · Which three ingredients could rescue dinner in your kitchen?
- Q100 · What does a celebratory meal mean to you?

### Music and sound

- Q101 · Which song would introduce your city to me?
- Q102 · What track makes you walk a little faster?
- Q103 · Which sound feels like instant relief?
- Q104 · What song did you discover at exactly the right time?
- Q105 · Which instrument would you learn for the sound alone?
- Q106 · What song title describes your current mood?
- Q107 · What do you listen to when words feel distracting?
- Q108 · Which chorus could you sing from memory under pressure?
- Q109 · What musician did someone else persuade you to try?
- Q110 · What song has changed meaning as you have grown older?
- Q111 · What would open a playlist for a late-night chat?
- Q112 · Which song would you choose for an imaginary victory lap?
- Q113 · What musical detail always catches your ear?
- Q114 · What song makes you think of a particular journey?
- Q115 · What sound would you happily remove from your day?
- Q116 · Which voice could you listen to reading almost anything?
- Q117 · What is your method for deciding whether a new song stays?
- Q118 · Which track would you like me to hear with headphones?
- Q119 · What kind of silence do you enjoy?
- Q120 · What song would you put last on a playlist for a difficult week?

### Stories and screens

- Q121 · Which fictional place would you explore for one afternoon?
- Q122 · What film scene stayed with you after the details faded?
- Q123 · Which character makes choices you understand despite disagreeing?
- Q124 · What story would you like to experience again for the first time?
- Q125 · Which book or show caught you off guard?
- Q126 · What makes you abandon a series halfway through?
- Q127 · What ending would you rewrite if you could?
- Q128 · Which fictional friendship feels believable to you?
- Q129 · What do you look for in a comfort watch?
- Q130 · Who would narrate a documentary about your ordinary week?
- Q131 · What video have you replayed more times than expected?
- Q132 · What story taught you something without feeling like a lesson?
- Q133 · Which film would you watch together even if our tastes differed?
- Q134 · What genre have you barely explored?
- Q135 · What recurring plot device makes you laugh?
- Q136 · What would you name an episode about your last awkward moment?
- Q137 · Which scene would you like to see from another character's perspective?
- Q138 · What do you enjoy discussing after watching something?
- Q139 · Which side character deserves their own story?
- Q140 · What kind of story do you wish came from your community more often?

### Humor and inside jokes

- Q141 · What phrase could make us laugh with no further explanation?
- Q142 · Which emoji changes the tone of a sentence for you?
- Q143 · What do you find funny that is hard to explain in text?
- Q144 · What is the most harmlessly dramatic thing you have done?
- Q145 · Which of our messages would sound strangest out of context?
- Q146 · What tiny inconvenience deserves its own villain origin story?
- Q147 · Which animal best represents your reaction to losing a game?
- Q148 · What is a terrible excuse you would accept for comedic effort?
- Q149 · What would be the worst slogan for your morning routine?
- Q150 · What is your most unnecessarily specific opinion?
- Q151 · Which sound effect belongs after one of your mistakes?
- Q152 · What did you accidentally type that improved a conversation?
- Q153 · What silly hill would you happily lose an argument on?
- Q154 · What would your phone complain about if it could talk?
- Q155 · Which common phrase do you always hear in a funny voice?
- Q156 · What expression do you use when pretending to be offended?
- Q157 · What ordinary task would you make an Olympic event?
- Q158 · What is your signature move when you are obviously wrong?
- Q159 · Which joke took you ages to understand?
- Q160 · What title would you give our imaginary comedy special?

### Online memories

- Q161 · Which conversation of ours would you scroll back to reread?
- Q162 · What do you remember about the first time we got carried away talking?
- Q163 · Which message arrived at just the right moment?
- Q164 · What did we discover we both cared about by accident?
- Q165 · What is an old online username you can explain without giving it away?
- Q166 · What is one moment when distance briefly felt irrelevant?
- Q167 · Which online discovery were you excited to pass along?
- Q168 · What did the early internet look like in your own life?
- Q169 · Which digital habit have you happily outgrown?
- Q170 · What unexpected topic kept a conversation going?
- Q171 · What would you put in a three-item time capsule of our chats?
- Q172 · Which online community taught you a useful unwritten rule?
- Q173 · What is something I mentioned once that stuck with you?
- Q174 · Which compliment have you remembered long after closing an app?
- Q175 · What made you smile after you put your phone down?
- Q176 · What is your earliest memory of making a friend online?
- Q177 · Which moment would make a good opening scene for our chat history?
- Q178 · What small misunderstanding became funny later?
- Q179 · What have you learned about your own messaging style through our chats?
- Q180 · What is a message you were glad you took the time to send?

### Communication

- Q181 · What does a one-word reply usually mean coming from you?
- Q182 · How can I tell whether you want advice or company?
- Q183 · What makes a voice note easy for you to enjoy?
- Q184 · When do you prefer a message you can answer later?
- Q185 · How do you usually say that you need some quiet?
- Q186 · Which question feels warmer to you than “How are you?”
- Q187 · What makes a long silence comfortable between friends?
- Q188 · What do you wish people understood about your reply speed?
- Q189 · How do you like someone to bring up a misunderstanding?
- Q190 · What detail in a message makes you feel heard?
- Q191 · How do you tell playful teasing from a serious comment in text?
- Q192 · What is the easiest way to interrupt you kindly?
- Q193 · Which topic is easier for you to write about than say aloud?
- Q194 · When is an unexpected call a welcome surprise?
- Q195 · What do you do when you cannot find the right words?
- Q196 · How do you prefer a friend to check they understood you?
- Q197 · What makes a difference when someone apologizes?
- Q198 · How do you like to finish a conversation when you are tired?
- Q199 · Which kind of update do you enjoy getting out of the blue?
- Q200 · What communication habit of yours would come with a friendly footnote?

### Care and support

- Q201 · What is one small thing a friend can do when you have had a rough day?
- Q202 · What helps you feel included from far away?
- Q203 · How would you like good news to be celebrated?
- Q204 · What does a thoughtful check-in sound like to you?
- Q205 · When has someone helped by simply listening?
- Q206 · What is a sign that you are doing better after a difficult week?
- Q207 · What kind of encouragement do you actually believe?
- Q208 · What makes an offer of help easy to accept?
- Q209 · What is a low-energy way to keep you company?
- Q210 · When do you appreciate a distraction?
- Q211 · Which small achievement would you want someone to notice?
- Q212 · What is something you are learning to ask for more clearly?
- Q213 · What can make a hard morning a little gentler?
- Q214 · What do you like people to remember before an important day?
- Q215 · What makes a supportive message feel personal?
- Q216 · When have you felt proud of a friend from a distance?
- Q217 · What feels comforting when plans fall through?
- Q218 · What would you put in a digital care package for a friend?
- Q219 · How do you tell someone you are rooting for them?
- Q220 · What kindness have you quietly borrowed from someone else?

### Friendship and trust

- Q221 · What first makes you feel safe being honest with a friend?
- Q222 · What promise feels small to one person but important to you?
- Q223 · What do your closest friendships have in common?
- Q224 · What quality gets easier to appreciate the longer you know someone?
- Q225 · Which difference between friends can make a friendship interesting?
- Q226 · How do you know when friendly teasing has gone far enough?
- Q227 · What does showing up for someone look like online?
- Q228 · What helps you forgive an honest mistake?
- Q229 · What do you like being able to disagree about?
- Q230 · Which boundary makes it easier for you to relax?
- Q231 · What shows you that someone respects your time?
- Q232 · When have you felt accepted while changing your mind?
- Q233 · What should a friend ask before sharing something you told them?
- Q234 · What tells you a friendship has room for both people?
- Q235 · What do you most enjoy giving as a friend?
- Q236 · What do you admire in the way another person handles disagreement?
- Q237 · When do you feel comfortable admitting you do not know something?
- Q238 · What friendship lesson did you learn later than expected?
- Q239 · How do you like to reconnect after a busy month?
- Q240 · What would you hope stays true about our friendship five years from now?

### Values and choices

- Q241 · What do you make time for even on a crowded day?
- Q242 · Which principle have you changed your mind about?
- Q243 · What makes an achievement worth the effort to you?
- Q244 · What would you protect if your schedule suddenly got busier?
- Q245 · Whose judgment do you trust when you feel uncertain, and why?
- Q246 · What is an example of fairness you still remember?
- Q247 · Which decision are you grateful you made slowly?
- Q248 · What does having enough mean in your everyday life?
- Q249 · What is something worth being a beginner at?
- Q250 · When is saying no an act of kindness?
- Q251 · What do you consider a good use of an unexpected free hour?
- Q252 · Which quality do you notice in people you look up to?
- Q253 · What makes an apology feel complete?
- Q254 · When have you chosen curiosity over being right?
- Q255 · What makes you proud of how you handled a choice?
- Q256 · What is worth doing even when nobody notices?
- Q257 · What would you like to be more generous with?
- Q258 · Which rule of thumb helps when two good choices compete?
- Q259 · What is one opinion you enjoy having challenged?
- Q260 · What does success look like on an ordinary Tuesday?

### Goals and learning

- Q261 · What would you love to be a little better at by next month?
- Q262 · Which skill was harder to learn than it looked?
- Q263 · What is the first sign that you are getting good at something?
- Q264 · Who taught you a technique you still use?
- Q265 · What project would you try if you had a free weekend?
- Q266 · How do you like to track progress toward a goal?
- Q267 · What have you learned from a failed attempt recently?
- Q268 · Which skill could you teach me in ten minutes over chat?
- Q269 · What would you study purely for fun?
- Q270 · When do you learn best by watching someone else?
- Q271 · What question would you ask someone five years ahead of you?
- Q272 · Which piece of feedback changed how you practice?
- Q273 · What would make a useful practice challenge for us both?
- Q274 · What goal have you outgrown without regretting it?
- Q275 · What is a tiny step you could take toward a big idea this week?
- Q276 · Which part of beginning a project do you enjoy?
- Q277 · What helps you finish something when the novelty wears off?
- Q278 · What do you wish you had started learning earlier?
- Q279 · How do you prefer a friend to check on your progress?
- Q280 · What would you like to show me once you have figured it out?

### Games and rivalry

- Q281 · Which game brings out your most competitive side?
- Q282 · What does your victory celebration look like off camera?
- Q283 · What kind of loss immediately makes you want a rematch?
- Q284 · Which matters more to you in a game, a clever move or a close finish?
- Q285 · What game rule did you play wrong for ages?
- Q286 · What would your player introduction say before a big match?
- Q287 · Which game could you teach using only text messages?
- Q288 · What is your tell when you think you are about to win?
- Q289 · What do you enjoy about playing with someone more experienced?
- Q290 · What do you notice first when learning a new board game?
- Q291 · What would be a funny trophy for our longest losing streak?
- Q292 · What is the boldest move you remember making in a game?
- Q293 · Which game from your childhood deserves an online version?
- Q294 · What makes friendly trash talk fun for you?
- Q295 · When would you deliberately choose a risky move?
- Q296 · Which kind of game would make us good teammates?
- Q297 · What would your ideal five-minute game involve?
- Q298 · What is a house rule you would bring to a friendly tournament?
- Q299 · What challenge would you happily attempt even if you lost?
- Q300 · What would the commentator say about your style of play?

### Creativity and imagination

- Q301 · If your week were a color palette, what would be in it?
- Q302 · What everyday object would you redesign first?
- Q303 · What would you name a radio show we hosted from different cities?
- Q304 · What would the first exhibit in a museum about you be?
- Q305 · If you could invent a holiday, what would people do that day?
- Q306 · What would you draw on the cover of your own notebook?
- Q307 · What tiny problem deserves a wildly elaborate invention?
- Q308 · What would you build inside a spare room?
- Q309 · If you designed a postcard for an ordinary day, what would it show?
- Q310 · Which two unrelated hobbies would you combine?
- Q311 · What would you put in a shop that opens for only one hour a day?
- Q312 · What would the opening line of your imaginary novel be?
- Q313 · What would you choose as a personal sound effect?
- Q314 · What invention would have delighted your ten-year-old self?
- Q315 · What would you send as a souvenir from a dream?
- Q316 · If your handwriting became a font, what would you call it?
- Q317 · What would you teach a robot about having a good day?
- Q318 · Which object nearby would be the hero of a short film?
- Q319 · What theme would you pick for a photo challenge between us?
- Q320 · What would be the first item on a list of impossible things to try?

### Distance and timing

- Q321 · What makes an exchange of messages feel like spending time together?
- Q322 · Which hour is usually easiest for you to protect for a call?
- Q323 · What would you like me to know about the pace of your week?
- Q324 · What is the best part of waking up to a message?
- Q325 · How would you describe your evening to someone whose day is just beginning?
- Q326 · What detail about your surroundings would you enjoy sharing more often?
- Q327 · Which part of long-distance friendship came naturally to you?
- Q328 · What is one thing that is easier to share from a distance?
- Q329 · Which local event would be fun to experience through your phone camera?
- Q330 · How do you like to keep in touch during a hectic spell?
- Q331 · What do you wish I could hear from where you are today?
- Q332 · What would be a good signal that you have five minutes to talk?
- Q333 · What makes an asynchronous conversation worth coming back to?
- Q334 · What is one thing you wonder about my ordinary surroundings?
- Q335 · How do you feel about keeping someone company online while doing separate tasks?
- Q336 · What reminder would help us navigate a time difference if our schedules changed?
- Q337 · What would you include in a one-minute audio tour of your day?
- Q338 · What do you enjoy receiving when you cannot respond immediately?
- Q339 · Which part of your day would be funniest to describe live?
- Q340 · How would you explain our friendship to someone who has only made friends locally?

### Things we can do apart

- Q341 · What recipe could we each try with ingredients available locally?
- Q342 · What should be the first theme of a two-person movie night?
- Q343 · Which ordinary object could we each photograph and compare?
- Q344 · What would be a fun rule for a weeklong song swap?
- Q345 · What topic should we both learn about and explain back to each other?
- Q346 · What would you put on a bingo card for our next game night?
- Q347 · What would be a manageable reading challenge for the two of us?
- Q348 · What could we each make using only things already at home?
- Q349 · What should we compare on separate walks around our neighborhoods?
- Q350 · What would you ask me to find in a five-minute scavenger hunt?
- Q351 · What kind of online event would you like us to attend together?
- Q352 · What would make a low-effort weekend plan easy to keep?
- Q353 · Which drawing prompt would be funny to attempt with our eyes closed?
- Q354 · What could we each teach the other without preparing anything?
- Q355 · What food could we taste separately and review like serious critics?
- Q356 · What would we take turns adding to a shared story?
- Q357 · What small goal would be more enjoyable with a friend doing it too?
- Q358 · What would you send for a one-photo update challenge?
- Q359 · Which activity would still work if one of us had a weak connection?
- Q360 · What is one plan we could actually put on the calendar this month?

### Possibilities and future visits

- Q361 · If we ever met, how do you imagine the first hello going?
- Q362 · If you could show me one public place near you, what would you choose?
- Q363 · What would you want time for on a very short visit?
- Q364 · What local custom would you explain before a hypothetical trip?
- Q365 · What would be funny to discover we both do in person?
- Q366 · If we explored a third city, how would you choose where to start?
- Q367 · Which local meal would you want to introduce in its usual setting?
- Q368 · What would make a first meeting feel relaxed for you?
- Q369 · What question would you save for a long walk someday?
- Q370 · If we could watch one live performance together, what would you choose?
- Q371 · What everyday errand would give me a good glimpse of your life?
- Q372 · What souvenir would tell a better story than a postcard?
- Q373 · If our schedules aligned for a whole day online, how would you spend it?
- Q374 · What would you like to have accomplished by the time we might meet?
- Q375 · What common travel advice would you ignore on a trip of your own?
- Q376 · What place has looked better in your imagination than in photos?
- Q377 · What kind of trip leaves you feeling rested?
- Q378 · What board game would deserve space in a travel bag?
- Q379 · What would you put on a playlist for a hypothetical airport pickup?
- Q380 · Which part of our online friendship would you want to keep even if we lived nearby?

### Looking back and looking forward

- Q381 · What did this week teach you about yourself?
- Q382 · What is something small you would like to remember about today?
- Q383 · What belief about yourself has softened over time?
- Q384 · What are you looking forward to that you have barely mentioned?
- Q385 · Which version of yourself would be most surprised by your life now?
- Q386 · What would you like to do more slowly next week?
- Q387 · When did you last surprise yourself in a good way?
- Q388 · What habit would you like your future self to thank you for?
- Q389 · What ordinary moment from this year deserves a photograph?
- Q390 · What do you understand about friendship now that you once overlooked?
- Q391 · Which compliment would mean the most to you right now?
- Q392 · What would you like to leave behind when this month ends?
- Q393 · What is one question you would like to revisit a year from now?
- Q394 · What recent decision felt especially true to who you are?
- Q395 · What do you hope will feel easier by your next birthday?
- Q396 · What has brought you unexpected peace recently?
- Q397 · What would you like more space for in our conversations?
- Q398 · What is something new you learned about me that you want to remember?
- Q399 · What would you write on a postcard to yourself six months from today?
- Q400 · What question do you secretly hope I will ask next?
