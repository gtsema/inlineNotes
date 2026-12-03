# Review — `t29-01-note-flag` (Stage 29, task 01), **attempt 2 re-review**

**Verdict: `changes requested`**

Commit re-reviewed: `915a715` over `0dc0eb4`. Scope of this pass: the three blocking findings
of attempt 1, the polish findings 4–7, the three engineer open questions, and the vacuity
of every pin the attempt added. Nothing outside that scope was re-litigated; the attempt-1
verdict on AC1, AC5–AC7 still stands.

Attempt 2 is a real improvement: findings 2, 3, 4, 5, 6 and 7 are closed, and four of the
five attempt-1 probes now turn red as claimed. What it does not close is the **top-level
half of finding 1 (b)**: the delivered pin for `openCard`'s second guard does not redden on
the counterfactual the engineer itself used, and the new extraction it shipped for finding 3
is not observable at the one place that makes the shortcut work — the listener. Two new
blocking findings, numbered 9 and 10, one of them with a measured silent-failure proof.

---

## Acceptance criteria (unchanged from the brief, one line each)

1. **pass** — flag not card; `Сделать заметку` as hint/`aria-label`/`title`;
   `src/content/overlay/create-card-controller.tsx:325` `render(<NoteFlag … />)`;
   `src/content/overlay/note-flag.tsx:55-56`; pinned `tests/content-create-card-controller.spec.ts:1744`,
   `tests/content-card-events.spec.ts:646`, `tests/content-create-card-widget.spec.ts:393`.
   Non-vacuous: deleting the `showFlag(...)` call reddens 89 cases across the three files
   (probe P1 below).
2. **pass** — press opens the same session, `0/256`, no focus call; the "no re-capture"
   half is now genuinely pinned at `tests/content-create-card-controller.spec.ts:1841`
   (`measured.length === 2`), which probe P7 reddens.
3. **pass** — `Esc` / outside press / scroll / moved selection close it and write nothing;
   the "never repositioned" half is now pinned in both suites at
   `tests/content-create-card-controller.spec.ts:2071` and `tests/content-card-events.spec.ts:817`,
   with a rollback case each (`:2110`, `:884`). Caveat: the rollback proves the *assertion
   form*, not the surviving code path — see probe P9.
4. **pass** — `Alt+N` → worker → message → handler → `openCard()`; no flag is a no-op
   (`src/content/create-card-controller.tsx:360` guard, still `flag === null || session !== null`).
   The new handler is driven directly by `tests/content-make-note-command.spec.ts:236-400`.
   **But the listener that calls it is still pinned by source text only** — finding 10.
5. **pass** — `src/manifest.json` `commands` block, pinned field-by-field and in the key set
   (`tests/toolchain-contract.spec.ts:195-271`); untouched by `915a715`.
6. **pass** — settings gate, `contained own selection`, `A112` door and save path unchanged;
   `tests/content-create-card-controller.spec.ts:2149`, `content-throw-boundaries.spec.ts` green.
7. **pass** — all three gates run by this reviewer, output quoted at the end.

---

## Blocking findings

**9. The delivered pin for `openCard`'s second guard still does not redden on the
counterfactual the engineer used, and the case's own comment attributes it to the wrong
mechanism.**
- `openCard`'s guard is `if (flag === null || session !== null) { return; }`
  (`src/content/overlay/create-card-controller.tsx:360`) — the guard attempt 1's probe B
  asked to be made red-able, and the briefed probe (b). The claimed pin is
  `tests/content-create-card-controller.spec.ts:1920` "opens nothing further when a card
  already stands".
- Measured (probe P2 below): deleting **only** `|| session !== null` leaves
  `tests/content-create-card-controller.spec.ts` **64/64 green** (whole file), and all 127
  cases of the three t29 suites green. The engineer's report
  (`docs/state/t29-01-engineer.md`, "A real defect I found in my own first draft") records
  the reason itself: `hideFlag()` clears `flag` as the card mounts, so the single clause
  `flag === null` already answers the sequence. The case comment at `:1924-1928` claims the
  weakened guard "mounts a second card" and that "the count and the placement assertions
  read back" — measured false: nothing is mounted, because the original clause returns.
- To be fair to the counterfactual rather than to a weaker one, I also ran a **behaviour
  -equivalent** reduction (probe P3): `if (flag === null) return;` **plus** a fallback body
  that opens from `session` when no flag stands. That does redden the case (the placement
  assertion, `{ left: '8px', top: '8px' }` vs the card's `{ left: '100px', top: '126px' }`).
  So the case is not dead in the way attempt 1's `isFlagShown()` negative was; it is a pin
  for the *sequence* `openCard` while a card stands, not for the guard clause.
- Why this is blocking and not a remark: the AC half ("`Alt+N` with a card open is a
  no-op", `docs/state/t29-01-note-flag.md` AC4 + "Resolved during implementation") is
  satisfied by the code, but the review asked for the pin and the deliverable is a pin
  whose stated counterfactual does not reproduce. Either the case comment says what it
  actually pins ("the sequence, whose outcome `hideFlag` already forces") and the guard
  clause is dropped as redundant, or the builder records the two-clause counterfactual it
  can actually be shown to fail on. Fixes that only need a sentence plus a re-run.

**10. The extraction of finding 3 is honest but still leaves the `make-note shortcut`
breakable with every test green — measured silent failure.**
- `src/content/main.ts:371-379`: the `chrome.runtime.onMessage` listener body now calls
  `handleMakeNoteMessage(message, controller)`. The handler itself
  (`src/content/main.ts:88-99`) is driven behaviourally by
  `tests/content-make-note-command.spec.ts:236-400` and that half is genuine: deleting the
  `controller.openCard()` call inside the handler reddens 5 cases (probe P4), replacing the
  guard reddens 1 (probe P5).
- The **call site** — the only thing that connects the worker's message to the handler —
  is asserted as text: `tests/content-make-note-command.spec.ts:400`
  `expect(source.match(/controller\.openCard\(\)/g) ?? []).toHaveLength(1)` and
  `:398 expect(source).toContain('handleMakeNoteMessage')`.
- Measured (probe P6): replacing the listener body with
  `void message; void controller;` — i.e. shipping the extension where `Alt+N` **can never
  work**, one of the two headline features of this task — leaves
  `tests/content-make-note-command.spec.ts` **17/17 green**. `toContain('handleMakeNoteMessage')`
  is satisfied by the handler's own declaration and the docblock cross-reference;
  `controller.openCard()` still occurs once, inside the handler. Probes that *are* caught
  are additive ones (P7: a second `openCard()` call in the handler reddens 3; P8: a second
  call in the listener reddens 1) — so the text pin is a one-sided ceiling, not a
  connection test.
- This is the same shape as attempt 1's finding 3, one level up: the decision moved out of
  `boot()` and became testable (good, and correctly done), and the *seam that consumes it*
  stayed unpinnable. `docs/specs/code-review-flow.md`-style "tests present for testable
  rules" plus `AGENTS.md` "`tests/` — exclusive owner of executable rule verification"
  make this the remaining gap. The same recipe as the handler extraction closes it cheaply
  and keeps the harness's documented pattern: lift the **subscription body**, not the
  statement — `tests/support/build-script-guards.ts` already exports
  `buildScriptFunctionSourceFrom(source, name)`-style comment-free, line-anchored extraction
  with a decoy case in `tests/toolchain-contract.spec.ts`; the shipped handler here is
  already a top-level `export function`, so the reader could execute
  `function (message) { handleMakeNoteMessage(message, controller); return undefined; }`
  lifted from the same text and inject `isMakeNoteMessage` + a recording controller. A
  minimal, honest alternative: have the entry point build the listener **from** an exported
  function (`export function pageMessageListener(controller)`, `main.ts`'s `boot()` calls it)
  and drive that function in the existing spec — no `new Function` and no text lift needed.
- Note for the PM: the third-engineer-open-question answer (a) below already says this
  pattern should be shared if used a second time; this finding makes it the second use.

---

## Attempt-1 findings, one line each

1. **partially closed** — (a) AC3 never-repositioned: **closed** (controller :2071, events
   :817, plus two rollback cases; probe P9). (b) AC2 no-re-capture: **closed** (:1841, probe
   P7). (c) AC2 no-second-card / `openCard` guard: **not closed** → escalated to finding 9.
   (d) flag `<svg>` attributes: **closed** (`action-icons.tsx:34-46`, controller :1765-1777,
   widget :411-419; probe P10 reddens 2 cases). (e) `preventDefault`: **closed** (probe P11
   reddens 2 cases). (f) the `showFlag` `session !== null` clause added at
   `create-card-controller.tsx:328` is **unobservable** (probe P12: deleting it leaves all
   127 t29 cases green) — accepted as engineer open question 2, see below.
2. **closed** — `docs/specs/content-overlay-ui.md:91` now states "That `pointerdown` **is
   consumed by the widget** (`event.preventDefault()` …)", names `A193` as a posture about
   keys, and names both pins; `note-flag.tsx:20-23,27-34,58-63` no longer contradicts
   itself. Code/spec agree, and the presence of the cancelling is pinned (probe P11).
   One drift remains, non-blocking: the sentence cites `A193` as the exception it holds to,
   while `A193` (`content-overlay-ui.md:274-283`) is a rule about *keyboard isolation*
   (`stopPropagation` on the host), not a "never cancels a key" posture — the posture it
   means is `A112`'s "the handler never calls `preventDefault()`" (:158). Wording only.
3. **partially closed** — the handler is extracted and genuinely driven (see finding 10 for
   the residual gap). The extraction shape itself answers open question 3 below.
4. **closed** — `Escape` is out of both `A112` non-trigger lists and stated as a close:
   `content-overlay-ui.md:158` and acceptance item 17 (`:376`). Both sentences now agree.
5. **closed** — the "nothing here calls `preventDefault()`" header is gone; the module
   header now states the opposite with two pins named (`note-flag.tsx:20-34`).
6. **closed** — the docblock (`create-card-controller.tsx:80-92`) now says the press reuses
   the **boundaries** and **re-measures** the anchor box (`A30`), and the test comment at
   `tests/content-create-card-controller.spec.ts:1826-1830` matches. Wording conflicts gone.
7. **closed** — the mis-titled case became "opens the card on a press inside the host, and
   the press is not read as outside" (`tests/content-card-events.spec.ts:684`) and the real
   negative was added (`:712` "keeps the flag when the press lands on the shadow root
   outside the button"). Both pass and both are behaviour pins.

---

## Engineer open questions, answered

**Q1 — `tests/popup-window-look.spec.ts:870` `editorPaths` unused: PRE-EXISTING, confirmed.**
`git show 0dc0eb4:tests/popup-window-look.spec.ts` already carries
`const editorPaths = readFileSync(…action-icons.tsx…).match(…) ?? [];` at the same line, and
`0dc0eb4` itself is the commit that stopped using it (it replaced the `filter(...)`
consumer with a `slice(...)` one and left the binding). `git log 0dc0eb4..HEAD --
<that file>` is empty and `git diff 0dc0eb4 HEAD -- <that file>` is empty, so `915a715`
did not introduce or worsen it. `npx tsc -p tsconfig.spec.json --noEmit` today prints that
exactly one line and nothing else; `npx tsc -p tsconfig.content.json --noEmit` exits 0.
Not a gate (`npm test` / `npm run build` / `node scripts/check-agent-config.mjs`), so it is
debt, not a finding; agreed that it is its own one-line task.

**Q2 — the `showFlag` guard: the invariant + case split is acceptable; a behavioural pin is
*not* owed, but the docblock must stop describing a caller that does not exist.**
Deleting `if (session !== null) { return; }` (`create-card-controller.tsx:328`) leaves all
127 t29 cases green (probe P12), and I could not reach `showFlag` while a card stands from
any public surface: `capture()` returns early on `session !== null || flag !== null`
(`:533`), and the only other caller is `capture()`'s tail. So the clause is genuinely
redundant defence-in-depth, and "state the invariant where a widget is made" is a
legitimate reason to keep it. The problem is the sentence above it at
`create-card-controller.tsx:307-313` ("`session` is not asked here, and the guard is not
redundant: the **only** shipped caller of `openCard` is reached from a page event that asks
a different question … and a raise over an open card would mount a second widget") — its
first clause is false (that is `*not*` what the case at `:1955` shows; it shows the
`capture()` early return), and its last clause describes no reachable path. That is a
comment editing task inside finding 9's fix, not a separate blocking item.

**Q3 — the `new Function` text-lift: sound as an instrument, honest in shape, and it must
be shared before a second use.**
- *Sound?* Yes. It executes the shipped function rather than asserting about its text:
  P4 (call removed inside the handler) reddens 5 cases, P5 (guard replaced) reddens 1. The
  reader fails loud on every shape it cannot read — no declaration → throw
  (`content-make-note-command.spec.ts:71`), not line-anchored → throw (`:76`), no closing
  brace → throw (`:80`) — and the declarations are comments-first, line-anchored, which is
  the property `tests/support/build-script-guards.ts` earned the hard way (t10-01b AC8).
- *Honest?* Yes, with two stated limits. `eraseTypeAnnotations` (`:94-102`) is a fixed
  three-entry string table; a declaration that changes shape (a third parameter, a generic,
  an arrow) trips the loud-failure path rather than a parse, which the comment declares
  (`:88-91`). The `lineStart` check (`:74-77`) is an `indexOf('\n')` scan rather than the
  `m`-anchored regex the harness uses — equivalent for this input, and the harness's regex
  is Java-Script-legal here, so the stated reason ("a `source` module has to stay free of
  the test-only `RegExp` escape shapes") is weaker than it reads. Non-blocking: no text
  mode escapes into control flow.
- *Shared rather than copied?* The file says it copies the shape "rather than added to that
  module because the build-script harness is pinned to its **exact exported-function set**"
  (`tests/toolchain-contract.spec.ts`) — a real constraint, and the right instinct is not to
  loosen it casually. But finding 10 needs a second extraction from the same file, and a
  third copy of comment-stripping would be exactly the drift t10-01 D3 closed (`codeOnly`
  is "the **one** comment-stripping helper in the repository"). The honest route is a new
  `tests/support/shipped-function-lift.ts` with a `topLevelFunctionSourceFrom`-shaped
  reader, pinned with the same decoy-case treatment the build-script harness got (t10-01b
  AC8 item 2), and this spec reduced to a caller of it. Do not solve it by copying again.

---

## Vacuity of every pin added in `915a715` (measured)

| Pin added by `915a715` | Probe | Result |
|---|---|---|
| controller: `opens nothing and mounts nothing when no flag stands` (:1889) | delete `showFlag(selection, authorName, measured.box)` call | **red** (already red at attempt 1's probe A within the same 46-mutation set; file as a whole 89/127 red across the three files) |
| controller: `opens nothing further when a card already stands` (:1920) | delete `\|\| session !== null` only | **green** — finding 9 |
| same | `flag === null` + `session` fallback body | **red** (placement assertion) |
| controller: `keeps the open card and its draft when a flag is raised from an event` (:1955) | delete `showFlag`'s `session !== null` clause | **green** — engineer open question 2, accepted |
| controller: `keeps the flag exactly where capture placed it` (:2071) | see P9 | **red**, but by an aliasing artefact (below) |
| controller: `pins the observable the case above reads` (:2110) | rewrite `wrapper.style.left` | **red** by construction |
| controller: `opens exactly one card and measures exactly once per press` (:1841) | add a `captureSpan` pass to the press path | **red** (2 measured → 3) — probe P7 |
| controller + widget: `<svg>` attribute presence loop (:1765, widget :411) | `GLYPH_ATTRIBUTES = {}` | **red**, 2 cases — probe P10 |
| widget: `consumes its own pointerdown` (:431); events: `defaultPrevented` (:703) | delete `event.preventDefault()` | **red**, 2 cases — probe P11 |
| spec: `handleMakeNoteMessage` behaviour cases (:236-400) | delete the `openCard()` call in the handler | **red**, 5 cases — probe P4 |
| same | replace `isMakeNoteMessage` guard with `true` | **red**, 1 case — probe P5 (the negative/foreign case; correctly one-sided) |
| spec: `keeps the subscription … a subscription` (:390) | disconnect the listener body | **green** — finding 10 |

**P9 detail (non-blocking, but the pin is weaker than it reads).**
`tests/content-create-card-controller.spec.ts:2071-2100` dispatches a real
`selectionchange`, a real `scroll`, and calls `capture()` directly. I traced the surviving
flag by instrumentation: coordinates stay `8px/8px` and a second `selectionchange` neither
closes nor replaces it (`flagCount` 1 throughout). **But** that spec binds no page events
on purpose (`mount(...)` builds the controller only, `card-events.ts` lives in the events
spec), and jsdom paints nothing, so `positionFlag` ends in `placeCardInViewport`'s 8 px
gutter — a value that would not change even if the flag *were* re-positioned for the same
box. Executed correctly, the same three events through the live wiring
(`tests/content-card-events.spec.ts:817-864`, plus a live selection so
`capturePageSelection` answers non-null) also keep `8px/8px` and keep one flag node, so the
**claim holds**; the assertion form is just insensitive to a same-box re-placement. A
one-line strengthening would pin `positionFlag`'s call count instead of (or beside) the
coordinates. Not blocking: the AC half is covered, and the requirement was "no test asserts
coordinates at all", which two suites now do.

---

## Non-blocking findings (new, on top of finding 9's and 10's wording asks)

**11.** `src/content/overlay/create-card-controller.tsx:307-313` — the `showFlag` guard
docblock's "the **only** shipped caller of `openCard`" sentence is wrong twice: the only
shipped caller of `openCard` is the page listener and the flag's `onPress`, and the case
that "shows" its necessity (`tests/content-create-card-controller.spec.ts:1955-1980`)
shows `capture()`'s early return instead. Same fix as finding 9/Q2.
**12.** `docs/specs/content-overlay-ui.md:91` cites `A193` for the "never cancels a key"
posture; `A193` (`:274-283`) is the keyboard-isolation rule (`stopPropagation`). The
sentence being excepted is `A112`'s, at `:158`. One word.
**13.** `tests/content-make-note-command.spec.ts:230-231` — the comment says "that module's
own reader is reused, so this file carries no second copy of the comment-stripping rule",
and the same docblock (`:66-73`) says it was "copied here". One is true; the comment at
`:230` should say "copied, deliberately not shared yet".
**14.** Carry-forward from attempt 1, still true and still not this task: the AC3 rollback
cases prove the assertion form, not the path (P9 above); `openCard` still does not guard on
"an editor stands" — now *stated* out of scope at `content-overlay-ui.md:91`, as the PM
decided, so this is a spec line to revisit when an editor-vs-flag task is opened.

---

## Gates (run by this reviewer, not quoted from the engineer)

```
$ npm test
 Test Files  70 passed (70)
      Tests  1486 passed (1486)
   Duration  8.90s

$ npm run build
[build] dist/ is a self-contained MV3 folder (17 files)
[build] manifest references resolved: content.js, popup/index.html, options/index.html, service-worker.js, icons/icon-128.png, icons/icon-128.png

$ node scripts/check-agent-config.mjs
0 error(s), 0 warning(s), 272 info(s)

$ npx tsc -p tsconfig.content.json --noEmit
exit 0

$ npx tsc -p tsconfig.spec.json --noEmit
tests/popup-window-look.spec.ts(870,11): error TS6133: 'editorPaths' is declared but its value is never read.
```

Gates match the engineer's quote (1486 tests, 17 dist files, 0 errors, 272 info). The
verdict rests on findings 9 and 10, not on a gate.

---

## Probes run (all reverted; `git status --short` after the last one shows only the
pre-existing `D META-INSTRUCTION-compact.md` and the PM's `M docs/state/t29-01-note-flag.md`,
and `git diff --stat` shows no `src/` or `tests/` change)

- **P1** `showFlag(selection, authorName, measured.box)` → `void selection; void authorName; void measured;`
  at `create-card-controller.tsx:542`: 89 failed / 38 passed across the three t29 suites;
  `opens nothing and mounts nothing when no flag stands` among the reds.
- **P2** `if (flag === null || session !== null)` → `if (flag === null)` at `:361`: **all
  three suites green (127/127)**, controller 64/64. Finding 9.
- **P3** `if (flag === null && session === null) return;` + `flag ?? <session-derived FlagSession>`:
  `opens nothing further when a card already stands` red (`left` `8px` vs `100px`); 1 failed / 63 passed.
- **P4** handler body `controller.openCard()` → `void controller;`: 5 failed / 12 passed.
- **P5** handler guard `isMakeNoteMessage(message)` → `true`: 1 failed (the foreign-message case) / 16 passed.
- **P6** listener body `handleMakeNoteMessage(message, controller)` → `void message; void controller;`:
  **17/17 green.** Finding 10.
- **P7** second `controller.openCard()` added inside the handler: 3 failed.
- **P8** second `controller.openCard()` added in the listener: 1 failed (the `toHaveLength(1)` ceiling).
- **P9** instrumented the surviving flag through `selectionchange` / `scroll` / `capture()`:
  `8px/8px` throughout, one flag node, the same wrapper; same result through the live wiring
  with a real `window.getSelection()` (`"quick brown"`, 1 range). Claim holds; observable is block-box-insensitive.
- **P10** `GLYPH_ATTRIBUTES = {} as const`: 2 failed (controller `draws the flag as an inline svg`,
  widget `is a button of the icon-only shape`).
- **P11** `event.preventDefault()` deleted at `note-flag.tsx:63`: 2 failed (widget
  `consumes its own pointerdown`, events `opens the card on a press inside the host`).
- **P12** `showFlag`'s `if (session !== null) { return; }` deleted: all three suites green (127/127).

---

## Smallest next step

Re-brief the engineer with findings 9 and 10 only (11–13 are comment/wording), and require
the probe output in the report:

1. **Finding 9:** make the delivered statement true. Either (a) keep the guard and record the
   counterfactual that actually reddens `opens nothing further when a card already stands`
   (the `flag === null` + session-fallback reduction, measured red at `{ left: '8px', top:
   '8px' }`), and drop the claim that deleting `|| session !== null` changes anything; or
   (b) drop the redundant clause, rewrite `:1924-1928` to say what the case pins (the
   sequence), and rewrite the `showFlag` docblock at `:307-313`. The PM picks; the code is
   correct under either.
2. **Finding 10:** make the listener's call observable without a text `toContain`. Preferred,
   no `new Function` at all: export `pageMessageListener(controller)` (or
   `attachMakeNoteMessage(chromeLike, controller)`) from `src/content/main.ts`, let `boot()`
   call it inside the existing `try`, and drive it in
   `tests/content-make-note-command.spec.ts` with a stub whose `openCard` records a call and
   the worker's own `makeNoteMessage()`. Acceptance: replacing the shipped listener body with
   `void message; void controller;` must turn the spec **red** — that probe is the deliverable.
   If the `new Function` shape is kept, move it into `tests/support/` first (open question 3).
