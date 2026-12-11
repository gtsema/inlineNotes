# t30-01 — a keystroke never opens the card (ruling `A209`)

Stage 30, task 01. Source: the reader's bug report of 2026-12-11 (first live use of the
flag build). Owner arc: PM drafted the spec slice and the ruling; `extension-engineer`
implements; `code-reviewer` reviews. Gates: `npm run build`, `npm test`,
`node scripts/check-agent-config.mjs`.

## The report

> «баг: при выделении текста и начале ввода с клавиатуры появляется окно создания заметки
> без клика по иконци заметки или без нажатия ctrl-N»

Measured against the shipped code: the behavior was neither an accident nor a regression.
It is the "flag half" of ruling `A207` (task `t29-01`, commit `0dc0eb4`): `capture()` raises
a `note flag` for a settled selection, and `card-events.ts`'s `onKeyDown` opened the card
over that flag on the first printable keystroke and took the caret in the same keystroke.
The rationale written for that half — "a keyboard user with no mouse press would otherwise
have no way in at all" — was already dead when it shipped: `A208` (the `make-note`
shortcut, `Alt+N`) was ruled in the same stage and is a press-free doorway. The flag flow
had **no browser run**: stage 29 was accepted on three code reviews, and Runs 1–6 of
`browser-verification-run.md` predate the flag, which is why first live use found it. The
reader's wording overrules the reading (project profile: latest user wording first).

## Ruling

- `A209` — a printable keystroke while only a `note flag` stands **opens nothing**: no card,
  no focus call, no `preventDefault`. The key stays the page's, and the flag stands or
  closes exactly as it did before that keystroke. The `A112` typing door applies only to a
  card that **already stands**. The doorways into the card are the flag's `pointerdown` and
  the `make-note shortcut` (`A208`, `Alt+N`, rebindable on `chrome://extensions/shortcuts`).
- `Assumption:` the keystroke that opens nothing also **closes** nothing — the flag keeps
  its `A32` lifetime (a page scroll, a selection that moved, `Esc`, a press outside the
  overlay host).
- `Assumption:` the user's «ctrl-N» names the shortcut; the shipped key stays `Alt+N`
  because `Ctrl+N` is browser-reserved (`A208`) and rebindable by the reader.

## Acceptance criteria

1. With a flag standing and no card, a printable `keydown` (`a`) mounts no card, makes no
   focus call, leaves `defaultPrevented === false`, and the flag still stands.
2. With a card open, a printable `keydown` still moves the caret into the `textarea` with
   `preventScroll: true` (`A112` unchanged).
3. The non-door keys (`Space`, `Tab`, `Enter`, `ctrl`/`meta`/`alt` combinations) and the
   no-widget state are unchanged.
4. `Esc` still closes the flag, and the `make-note` command still opens the card over a
   standing flag.
5. The spec states `A209` in the Terms row `note flag`, Flow 1, the `note flag` rule, the
   typing-door rule and AC17; no sentence anywhere claims that typing opens the card over a
   flag; README matches (reviewed as a factual document, `A92` class).
6. No gate regresses against the baseline: `npm run build` and the checker pass, and the
   two `npm test` failures of this working copy are the same two measured before the change
   (see Gates below).

## Files in the slice

- `src/content/overlay/card-events.ts` — the door: `onKeyDown` no longer reads or mounts a
  flag; the comments state `A209`.
- `src/content/overlay/create-card-controller.tsx` — comments only; `openCard`,
  `takeCaretForTyping` and `isFlagShown` are unchanged and keep their other callers.
- `tests/content-card-events.spec.ts` — the flag-half cases rewritten to the negative.
- `docs/specs/content-overlay-ui.md`, `README.md` — the rule and the reader-facing prose.
- `docs/state/t30-01-flag-typing-door.md`, `docs/retro.md`,
  `docs/state/browser-verification-run.md` (Run 7) — the record.

## Delegation counter

Engineer: 1 attempt. Reviews: 0 so far.

## Deviation note

This session exposed no `subagent` tool, so the PM could not delegate the engineer/reviewer
roles as `.pi/agents/` defines them. The spec slice, the ruling and the implementation were
therefore made in one session, and the mandatory `code-reviewer` pass is **owed** — the
next review should probe `A209`'s counterfactual (restoring `|| controller.isFlagShown()`
and the `openCard()` call must redden `tests/content-card-events.spec.ts`) before the task
is accepted.

## Gates (this session, 2026-12-11)

- `npm run build` — **green**, `dist/` 17 files.
- `npm test` — **1487 passed / 2 failed / 1489 total**. Both failures are **pre-existing in
  this working copy** and unrelated to this slice; a `git stash` probe ran the same two
  suites on the clean baseline and reproduced them:
  - `tests/content-make-note-command.spec.ts` — `src/content/main.ts` is checked out with
    CRLF line endings, while the verbatim pin expects `\n`.
  - `tests/options-window-look.spec.ts` — the gap/parenthetical pin (`A137`/`A138`).
- `node scripts/check-agent-config.mjs` — **0 errors, 0 warnings**.
- `npx tsc -p tsconfig.spec.json --noEmit` — only the pre-existing baseline error
  `tests/popup-window-look.spec.ts(870,11): 'editorPaths' is never read` (already recorded
  in `t29-01`).

## Counterfactual probe (for the owed review)

Restoring the old flag half (`|| controller.isFlagShown()` and the `openCard()` call in
`onKeyDown`) makes `tests/content-card-events.spec.ts` -> "typing while only a flag stands
opens nothing (ruling `A209`)" -> "opens no card, moves no caret and leaves the key to the
page on one printable key" **red** (measured). The pin is not vacuous.

## Status

Implemented; gates run in the same session. `code-reviewer` pass and commit are **owed**;
browser verification owed: **Run 7** of `docs/state/browser-verification-run.md`.
