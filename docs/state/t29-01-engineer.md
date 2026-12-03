# t29-01 — engineer report, **attempt 2**

Owner: `extension-engineer`. Brief: the attempt-2 re-brief on commit `0dc0eb4`
(the review `docs/state/t29-01-review.md`, findings 1–3 blocking, 4–8 polish;
PM decisions in `docs/state/t29-01-note-flag.md`).
Commit of this attempt: `915a715` (`t29-01: attempt 2 — …`).

## Changed paths

Source / spec:

- `src/content/main.ts` — the page-side message decision is extracted into an exported,
  pure-in-its-arguments handler `handleMakeNoteMessage(message, controller)`; `boot()`
  keeps only the guarded `chrome.runtime.onMessage` subscription that calls it.
- `src/content/overlay/create-card-controller.tsx` — `showFlag()` gains the
  `if (session !== null) return;` guard ("one widget stands at a time", stated where a
  widget is made, not only at the door that opens one); the module docblock now says the
  press reuses the capture's **boundaries** while it **re-measures** the anchor box.
- `src/content/overlay/note-flag.tsx` — the module header no longer claims "nothing here
  calls `preventDefault()`"; it states the call, why it is the widget's own decision, and
  names its two pins.
- `docs/specs/content-overlay-ui.md` — the `note flag` rule gains (a) the sentence that the
  flag's `pointerdown` **is consumed by the widget** (`event.preventDefault()`), (b) the
  "one widget at a time … enforced where a widget is made as well as at the door" sentence,
  (c) the out-of-scope sentence for a flag raised while an `editor` stands (existing
  `isHostBusy`/`A68` wiring); `Escape` leaves the two `A112` non-trigger lists (the rule at
  ~line 158 and acceptance item 17) and is stated as a **close**; the `make-note shortcut`
  rule names the new handler and its driver.

Tests:

- `tests/content-create-card-controller.spec.ts`
- `tests/content-card-events.spec.ts`
- `tests/content-create-card-widget.spec.ts`
- `tests/content-make-note-command.spec.ts`

## Commands run (real output)

```
$ npm test
 Test Files  70 passed (70)
      Tests  1486 passed (1486)
   Duration  8.41s

$ npm run build
[build] dist/ is a self-contained MV3 folder (17 files)
[build] manifest references resolved: content.js, popup/index.html, options/index.html,
        service-worker.js, icons/icon-128.png, icons/icon-128.png

$ node scripts/check-agent-config.mjs
0 error(s), 0 warning(s), 272 info(s)

$ npx tsc -p tsconfig.content.json --noEmit
exit 0

$ npx tsc -p tsconfig.spec.json --noEmit
tests/popup-window-look.spec.ts(870,11): error TS6133: 'editorPaths' is declared but its value is never read.
```

Test count on `0dc0eb4` was 70 files / 1470 tests; this attempt is **70 / 1486** (+16
cases). The two type errors I introduced while iterating
(`tests/content-card-events.spec.ts` unused local, `content-make-note-command.spec.ts`
unused import) are fixed; the single remaining `tsconfig.spec.json` error is
**pre-existing** on `0dc0eb4` (verified by `git stash`-free reading of `HEAD`'s copy of
that file) and is `tsc`-only — `npm test` and `npm run build` never run it.

## A real defect I found in my own first draft of finding 2's pin

While proving probe B I hit something worth recording. My first rewrite of the "does not
open a second card" case pre-filled the card with a draft via `typeDraft`, which calls
`pressFlag` when the field is absent — so the flag was **added back**, and under the
weakened guard the re-entered `openCard` remounted the card from the kept session, wiping
the draft. My probe read `measured.length` **before** that, and the old
`inputOf(...).value` assertion happened to still be green, so the case **passed under the
mutation** while looking like a live pin. It is now split in two:

- `opens nothing further when a card already stands (the \`make-note shortcut\` with a card
  open)` — an **empty** card, `openCard()` driven directly, and the assertions are the card
  count, the textarea count, the measurement count and the wrapper's placement;
- `keeps the open card and its draft when a flag is raised from an event` — the page
  sequence, which is actually answered by `capture()`'s `session !== null` early return.

Probe B (`if (flag === null || session !== null)` → `if (flag === null)` in `openCard`)
now fails the first case. `showFlag`'s own `session !== null` guard is **not** observable
through the controller's public API (that is what the second case above measures: I tried
deleting the `showFlag` guard first and the file stayed green, because `capture()` returns
before it). That is why the guard ships together with the case that pins
`capture()`'s early return — the invariant is stated where a widget is made, and the
observable half is pinned.

## Blocking findings, one line each

1. **fixed** — the AC3 "never repositioned" half and the AC2 "no second capture"/"no
   second card" halves now have executable pins that fail on the counterfactuals:
   flag coordinates unchanged across a `selectionchange`, a `scroll` (close, not a slide)
   and a second `capture()` at both the controller
   (`content-create-card-controller.spec.ts`, with a rollback case proving the coordinate
   observable is live) and the wiring (`content-card-events.spec.ts`); the "no re-capture"
   pin asserts `measured.length === measuredByFlag + 1` and the range of the added pass
   instead of slicing the added pass away; the dead "no flag" negatives are rewritten
   (probe A: deleting the `showFlag(...)` call fails `opens nothing and mounts nothing when
   no flag stands`; probe B: weakening `openCard`'s guard fails
   `opens nothing further when a card already stands`); the flag `<svg>`'s
   `width`/`height`/`fill`/`stroke` (+`viewBox`) are pinned as attributes with a presence
   loop in **both** suites (probe C: `GLYPH_ATTRIBUTES = {}` fails two cases).
2. **fixed** — `preventDefault()` is kept and the spec's `note flag` rule now **states**
   it ("That `pointerdown` **is consumed by the widget** (`event.preventDefault()` …). It
   is the one exception this overlay carries to \"never cancels a key\" (`A193`), and it
   cancels a press rather than a key"); `note-flag.tsx`'s header no longer contradicts the
   call (finding 5); `defaultPrevented === true` is pinned on the flag's press at the
   widget (`content-create-card-widget.spec.ts`, `cancelable: true`) and through the page
   wiring (`content-card-events.spec.ts`). Probe D (removing the call) now fails 2 cases,
   where the reviewer measured 69/69 green.
3. **fixed** — the page-side decision is a callable handler:
   `handleMakeNoteMessage(message, controller)` is exported from `src/content/main.ts` and
   `tests/content-make-note-command.spec.ts` drives it with the **worker's** own
   `makeNoteMessage()` — standing flag → the card opens (real host, real controller, real
   selection; one textarea, host revealed), no flag → nothing (host still hidden, no
   textarea), a foreign message → untouched (the popup's question, a sync fetch, `null`,
   `undefined`, a string, a number, `{}`, and the worker's message with a dropped field).
   `main.ts` keeps only the `try`/guard registration, pinned to remain a subscription
   (`handleMakeNoteMessage` named once, `controller.openCard()` once).
   **How the extraction works, since it is a departure worth flagging:** the entry point
   cannot be imported (`boot()` runs at module scope and names `chrome`), so the test
   lifts the **live declaration** out of `src/content/main.ts` as text — comments removed
   first, header anchored to a line start, `export` dropped and TypeScript's annotations
   erased — and evaluates it with `new Function`, injecting the real `isMakeNoteMessage`
   from core. The pins therefore execute the shipped function, not a statement about its
   text; dropping its guard or its `controller.openCard()` call turns the behavioural cases
   red. The reader throws rather than guessing if the declaration's shape changes.

Polish findings: 4 **fixed** (`Esc` removed from both `A112` non-trigger lists and stated
as a close); 5 **fixed**; 6 **fixed** (docblock + the test comment now say the press
re-measures the anchor box by design and re-reads no selection); 7 **fixed** (the wiring
case is renamed to what it asserts — the flag is *gone* by design — and the real negative
was added: a `pointerdown` on the shadow root **outside** the button keeps the flag);
finding 1 tail **stated, not coded** — the spec now says a flag raised while an `editor`
stands follows the existing `isHostBusy`/`A68` wiring unchanged and is out of this task's
scope. My probe (deleting the `showFlag` guard alone) showed no defect in shipped paths:
`capture()`'s `flag !== null` check, or the early return, covers every reachable sequence,
which is why the guard ships as an invariant plus the case above rather than as a claimed
observable.

## Open questions

1. **`tsconfig.spec.json` is red on the baseline.** `tests/content-card-events.spec.ts:443`
   (a `CreateCardController` stub missing `openCard`/`isFlagShown` — fixed in this
   attempt), `content-make-note-command.spec.ts:19` (unused `vi` — fixed here) and
   `tests/popup-window-look.spec.ts:870` (`editorPaths` unused — **not** mine, untouched).
   `npm run typecheck` is not a gate, so this has never blocked; a one-task cleanup is owed
   and the third error is out of this brief's scope. I did not touch it.
2. **The `showFlag` guard has no behavioural pin through the public API.** The nearest the
   public surface gets is `capture()`'s own early return, and both are now guarded and
   pinned (`keeps the open card and its draft when a flag is raised from an event` drives
   the page sequence; probe: deleting the `capture` guard reddens it, deleting the
   `showFlag` guard alone does not). If a reviewer wants the `showFlag` guard itself
   red-able, the honest route is a test seam on `capture()`'s internal call — a new
   exported surface, which I did not invent.
3. **The `main.ts` extraction in the test is a text lift, not an import.** It is the only
   shape available for an unimportable entry point, and the harness's own build-script
   extraction is the precedent. Worth the reviewer's attention as a pattern, since a second
   use of it would deserve a shared support module rather than a second copy.
