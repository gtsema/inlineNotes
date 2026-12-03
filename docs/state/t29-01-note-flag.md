# t29-01 — the `note flag` and the `make-note shortcut`

Stage 29, task 01. Owner arc: PM drafted the spec slice; `extension-engineer` implements;
`code-reviewer` reviews.

## Goal

Stop opening the note card on a settled selection. A settled selection shows a small
`note flag` instead; the card opens only on a press on the flag, or on the
`make-note shortcut` (`Alt+N`, rebindable in Chrome's extension-shortcuts page). The
caret still reaches the textarea only by typing (`A111`/`A112` unchanged).

## Rulings

- `A207` — the `note flag` (Appearance / open rule / lifetime). Spec: Terms rows
  `note flag`, `make-note shortcut`; Flow 1; Rules "The `note flag`" and "The
  `make-note shortcut`"; "Card lifetime"; acceptance item 1.
- `A208` — the `make-note shortcut`: `src/manifest.json` `commands` entry named
  `make-note`, `suggested_key.default = Alt+N`, `suggested_key.mac = MacCtrl+N`;
  `chrome.commands.onCommand` in the service worker → message to the active tab →
  content script opens the card over the standing flag; no flag standing → no-op.
  `Ctrl+N` rejected (browser-reserved); recorded as `Assumption:`.

## Acceptance criteria

1. A settled selection shows a flag, not a card (no textarea in the DOM while only the
   flag stands). Flag carries the new string `Сделать заметку` as visible hint,
   `aria-label` and `title`.
2. A `pointerdown` on the flag opens the existing `selection card` over the same
   selection, at the same `card placement`, with an empty textarea and `0/256`; opening
   makes **no** focus call.
3. `Esc` / `pointerdown` outside the host / scroll / selection moved elsewhere close the
   flag and write nothing; flag is never repositioned.
4. `Alt+N` (via the command path) opens the card while a flag stands; with no flag it is
   a no-op; it makes no focus call.
5. `src/manifest.json` declares the `commands` block; `commands` is added to the pinned
   key set in `tests/toolchain-contract.spec.ts` and the block is pinned there.
6. Existing behavior preserved: `contained own selection` still opens nothing; settings
   gate still applies; typing door `A112` unchanged; save/refusal/cap unchanged.
7. Gates green: `npm test`, `npm run build`, `node scripts/check-agent-config.mjs`.

## Delegation counter

Engineer attempts: 3 (attempt 1 `0dc0eb4`; attempt 2 `915a715`; attempt 3 `6d7557a`,
user-authorized beyond the ≤2 budget because findings 9/10 were test-quality only).
Reviews: 3. Budget respected with the user's explicit sanction.

## Verdicts

- engineer: done (attempt 1) — gates green: `npm test` 70 files / 1470 tests, `npm run build`
  17 files, `node scripts/check-agent-config.mjs` 0 errors. Commit `0dc0eb4`.
- review: **changes requested** (run `c680f466`) — 3 blocking findings, 5 non-blocking.
  Report: `docs/state/t29-01-review.md`. Verdict decided by findings 1–3, not by a gate.
- engineer attempt 2: done — commit `915a715` (+ report commit `d94b99f`). Gates green:
  `npm test` 70 files / **1486** tests (+16), `npm run build` 17 files,
  `node scripts/check-agent-config.mjs` 0 errors. Findings 1–3 fixed, polish 4–7 fixed,
  finding 1 tail stated-not-coded. Report: `docs/state/t29-01-engineer.md`.
- review attempt 2: **changes requested** (run `96344b97`) — findings 2, 3(partial), 4, 5,
  6, 7 closed; **2 new blocking findings 9, 10** (both about pin red-ability, not
  functional defects) + wording 11∸13. Report: `docs/state/t29-01-review-attempt2.md`.
- engineer attempt 3: done — commit `6d7557a`. Gates green: `npm test` 70 files / **1488**
  tests, `npm run build` 17 files, `node scripts/check-agent-config.mjs` 0 errors.
  Findings 9, 10 fixed (finding 10's acceptance probe now RED, was green at attempt 2);
  11–13 fixed. Report: `docs/state/t29-01-engineer.md`.
- review attempt 3: **accepted** (run `ae030e9d`) — 0 blocking findings, all 7 AC pass.
  Report: `docs/state/t29-01-review-attempt3.md`. Non-blocking 15–18 are documentation/follow-up.

## Task closed

Final commit: `6d7557a`. Gates: `npm test` 1488/1488, `npm run build` 17 files,
`node scripts/check-agent-config.mjs` 0 errors. Accepted by `code-reviewer`.

## Follow-up debt (non-blocking, recorded)

- 15: `content-overlay-ui.md:92` — reword the "empty body turns the spec red" sentence to
  name the harness reason (reader refuses / verbatim-text floor), not only execution.
- 17: `create-card-controller.tsx:338` — one sentence on why the null-flag clause is kept
  while `openCard`'s redundant half was dropped.
- 18: a second comment-stripping reader now exists in `tests/content-make-note-command.spec.ts`;
  extract to `tests/support/shipped-function-lift.ts` before a third copy.
- Pre-existing: `tests/popup-window-look.spec.ts:870` unused `editorPaths` (`tsc` only, not a gate).

## Status: AUTHORIZED attempt 3 (user said «да»)

Third pass authorized by the user despite the ≤2-attempt budget, because findings 9 and 10
are test-quality only: the functional code is correct (the review confirms it under both
options for finding 9), and finding 10 is a measured **silent-failure** gap in the shortcut
path the user asked for. Scope is bounded: tests + one extraction; no functional change.

PM decisions for attempt 3:
- **Finding 9:** option (b) — drop the redundant `|| session !== null` clause from
  `openCard` and rewrite the case to say what it pins (the sequence, whose outcome
  `hideFlag` already forces), recording the two-clause counterfactual that actually reddens.
  Also rewrite the `showFlag` docblock (`create-card-controller.tsx:307-313`, finding 11).
- **Finding 10:** export `pageMessageListener(controller)` (or an equivalently named
  factory) from `src/content/main.ts`; `boot()` calls it inside the existing `try`; drive it
  in `tests/content-make-note-command.spec.ts` with a recording controller stub and the
  worker's own `makeNoteMessage()`. Acceptance: replacing the shipped listener body with
  `void message; void controller;` must turn the spec **red** — that probe is the deliverable.
  Prefer no `new Function`: build the listener from the exported function.
- **Wording 12, 13:** fix (`A193` → `A112` citation in the spec; the "reused vs copied"
  comment in the spec file).

Original blocking note (for the record):

## Known pre-existing debt (not this task)

- `npx tsc -p tsconfig.spec.json --noEmit` is red on the baseline:
  `tests/popup-window-look.spec.ts:870` declares `editorPaths` unused. Confirmed present on
  `0dc0eb4` and untouched here. `npm run typecheck` is not one of the three gates, so it
  never blocked. A one-task cleanup is owed and out of this scope.

## PM decisions on the blocking findings (attempt 2 brief)

- **Finding 2 (`preventDefault`): keep it, and write the spec sentence.** The press is the
  flag's whole purpose; consuming the `pointerdown` keeps the page from reading it as a
  press on its own text, and it cancels no key and no scroll. Decision: add one sentence to
  the spec's `note flag` rule (`content-overlay-ui.md`) stating that the flag's `pointerdown`
  is consumed by the widget (`event.preventDefault()`), and fix the module header drift
  (finding 5). Add one pin asserting `defaultPrevented === true` on the flag's press.
- **Finding 1 (vacuous/dead pins): fix as the reviewer asks.** Add real pins for: flag
  coordinates unchanged across `selectionchange`, `scroll`, and a second `capture()`;
  the "no re-capture" pin asserts `measured.length === measuredByFlag`; rewrite the dead
  "no flag" negatives so they fail when `showFlag`'s call and the `session !== null`
  guard are removed; add a pin that the flag `<svg>` declares `width`/`height`/`fill`/`stroke`
  as attributes (probe C).
- **Finding 3 (end-to-end command path): extract a callable handler.** Move the page-side
  decision out of `main.ts`'s `boot()` into a pure, injectable handler (e.g.
  `handleMakeNoteMessage(message, controller)` beside the controller or in
  `src/core/make-note-command.ts`) and drive it from `tests/content-make-note-command.spec.ts`:
  flag standing → card opens; no flag → nothing; a foreign message → untouched. `main.ts`
  keeps only the `try`/guard registration, which the boundary enumeration already covers.
- **Finding 4 (stale `Escape` in A112 non-trigger sentences): fix the spec.** `Esc` is a
  close of the flag/card, not an `A112` non-trigger; update `content-overlay-ui.md` line ~158
  and acceptance item 17 (~line 376) so the two spec sentences agree.
- **Findings 6, 7: adopt the reviewer's wording fixes.** `measuredBoxOf` re-measures by
  design — fix the docblock/test comment wording; rename the `content-card-events.spec.ts`
  case (line ~684) to what it asserts and add the real negative (a `pointerdown` on the
  shadow root outside the button keeps the flag).
- **Editor-vs-flag coexistence (finding 1 tail): state it, do not code it.** The spec's
  "one widget at a time" is about flag-vs-card. Add a sentence that a flag raised while an
  `editor` stands is out of scope of this task and behaves as the existing `isHostBusy`
  wiring does; do not add a guard unless the reviewer's probe shows a real defect.

- `Assumption:` `Ctrl+N` is browser-reserved, so `Alt+N` is the default and the reader
  can rebind it in `chrome://extensions/shortcuts` (per the user's answer to question 5).
- `Assumption:` (defaults confirmed by the user, questions 1–4, 6–8): flag disappears when
  the card opens; flag lifetime mirrors the card's `A32`; flag is an inline SVG like
  `A114`; string is `Сделать заметку`.

## Resolved during implementation

- `Alt+N` while a card is already open: the command path is a **no-op** (no flag stands,
  so `openCard()` returns early). The earlier `Assumption:` sentence ("same as a printable
  keystroke today") was wrong — a printable keystroke behaves the same way today only
  **with a card open** it takes the caret; the command path is not the typing door. The
  implemented no-op matches the user's answer (the shortcut replaces the **press**, not
  the typing door) and AC4 (no focus call on the command path). Corrected here.
- `Esc` was removed from the `A112` non-trigger table and is now its own **close** case
  for the flag; this is consistent with `A207` (Esc closes the flag).
- `preventDefault()` on the flag's `pointerdown` is taken (documented in the spec's
  `note flag` rule as a press consumed by the widget); it cancels no keystroke and no
  scroll.
- Printable keystroke while only a flag stands opens the card **and** takes the caret —
  the `A112` door one step earlier. Written into the spec's `note flag` rule with its
  reasoning (no dead end for a keyboard-only reader). Confirmed by the PM as the shipped
  behavior.
