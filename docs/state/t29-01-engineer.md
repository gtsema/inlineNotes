# t29-01 — engineer report, **attempt 3**

Owner: `extension-engineer`. Brief: the attempt-3 re-brief (user-authorized) on commit
`915a715` over `0dc0eb4`, closing the two blocking findings of the attempt-2 re-review
(`docs/state/t29-01-review-attempt2.md`, findings 9 and 10) plus wording 11–13. PM decisions
are in `docs/state/t29-01-note-flag.md` ("Status: AUTHORIZED attempt 3").

Scope kept: tests + one extraction; no functional behavior change beyond dropping the
redundant guard clause of finding 9. A111 untouched (no `focus()` call added or removed —
`git diff` over the two source files shows no `+` line naming `focus`).

## Changed paths

Source:

- `src/content/overlay/create-card-controller.tsx`
  - **finding 9** — `openCard`'s guard is now the single clause `if (flag === null) return;`.
    The redundant `|| session !== null` is dropped, because `hideFlag()` clears `flag` as the
    card mounts, so the single clause already answers the "`openCard` while a card stands"
    sequence (measured by the review's probe P2: deleting it left every suite green).
  - **finding 9 / 11** — the `openCard` docblock now says there is **one** guard and explains
    why no second clause about a standing card can decide anything.
  - **finding 11** — the `showFlag` docblock no longer describes an unreachable caller. It now
    states the `if (session !== null) return;` clause as an **invariant** ("one widget stands
    at a time", stated where a widget is made), records that no shipped path is stopped by it
    (`capture()` returns early on `session !== null || flag !== null`), and names the
    measurement (review probe P12).
- `src/content/main.ts`
  - **finding 10** — new exported factory
    `pageMessageListener(controller): (message: unknown) => undefined`. It returns the
    listener body that used to be inlined in `boot()`'s subscription. `boot()` now calls
    `chrome.runtime.onMessage.addListener(pageMessageListener(controller))` inside the same
    `try` guard; nothing else in `boot()` changed.

Spec:

- `docs/specs/content-overlay-ui.md`
  - **finding 12** — the `note flag` rule's "never cancels a key" exception now cites `A112`
    (the sentence it excepts) instead of `A193` (the keyboard-isolation rule). One word.
  - **finding 10** — the `make-note shortcut` rule now states that the connection between the
    handler and the subscription is exported too (`pageMessageListener(controller)`), that it
    is driven by the same spec over a recording controller, and that the text scan of the
    entry point is a ceiling rather than the pin.

Tests:

- `tests/content-create-card-controller.spec.ts`
  - **finding 9** — the comment on the case "opens nothing further when a card already
    stands" now says what the case actually pins (the **sequence**, whose outcome `hideFlag`
    already forces) and records the counterfactual that does redden it (the two-clause
    reduction).
  - **finding 11** — the case "keeps `showFlag` itself honest" is renamed to say it pins the
    **state** a card-standing settle produces, and its comment now records the measured
    truth (deleting the `session !== null` clause leaves the file 64/64 green) instead of
    claiming a probe that does not reproduce.
- `tests/content-make-note-command.spec.ts`
  - **finding 10** — new `loadPageListener(controller)` reader lifts the **returned arrow**
    of the shipped `pageMessageListener` (comments stripped, line-anchored on the
    declaration, type annotations erased by a small fixed table, loud failure on an
    unreadable shape) and executes it against a recording controller and the worker's own
    `makeNoteMessage()`. New case "drives the shipped listener's own call to the handler, not
    its text".
  - **finding 10, counterfactual kept** — new case "keeps the shipped listener calling the
    handler: the empty body is red": it plants `void message; void controller;` in place of
    the shipped call **by verbatim text** and asserts the recorded controller sees **zero**
    opens. The `expect(source).toContain(shippedCall)` above it makes the case fail if the
    shipped call ever changes wording, so the probe cannot rot into a vacuous pass.
  - **finding 13** — the `:230`-area comment now says the comment-stripping reader is
    **copied** from the build-script harness, "deliberately not shared yet", matching the
    docblock above it.
  - the source scan keeps its `toHaveLength(1)` ceiling and now also pins the subscription
    byte-shape: `chrome.runtime.onMessage.addListener(pageMessageListener(` exactly once.

## Commands run (real output)

```
$ npx vitest run tests/content-make-note-command.spec.ts
 Test Files  1 passed (1)
      Tests  19 passed (19)

$ npm test
 Test Files  70 passed (70)
      Tests  1488 passed (1488)
   Duration  8.18s

$ npm run build
[build] dist/ is a self-contained MV3 folder (17 files)
[build] manifest references resolved: content.js, popup/index.html, options/index.html, service-worker.js, icons/icon-128.png, icons/icon-128.png

$ node scripts/check-agent-config.mjs
0 error(s), 0 warning(s), 272 info(s)
```

Pre-existing debt, unchanged and out of scope:
`npx tsc -p tsconfig.spec.json --noEmit` still prints only
`tests/popup-window-look.spec.ts(870,11): error TS6133: 'editorPaths' is declared but its value is never read.`
`npx tsc -p tsconfig.content.json --noEmit` exits 0. Neither is one of the three gates.

## Findings, one line each

- **9 — FIXED.** The redundant `|| session !== null` clause is dropped; the case comment now
  says it pins the sequence, and records the counterfactual that really reddens (probe F9b
  below). The clause's absence is now asserted by the same case's own behavior in the other
  direction (probe F9c below).
- **10 — FIXED.** `pageMessageListener(controller)` is exported; `boot()` calls it inside the
  existing `try`; the spec drives the shipped returned listener. The acceptance probe
  (replacing the shipped listener body with `void message; void controller;`) is **RED**
  (probe F10 below) — the exact deliverable the brief asked for.
- **11 — FIXED.** The `showFlag` docblock no longer describes an unreachable caller (folded
  into the finding-9 edit); the adjacent test comment that made the same false claim is
  aligned with the measurement.
- **12 — FIXED.** `docs/specs/content-overlay-ui.md` `A193` → `A112` in the one sentence.
- **13 — FIXED.** `tests/content-make-note-command.spec.ts` now says "copied, deliberately not
  shared yet".

## Probe outputs (required by the brief)

### Finding 10 — the listener-body replacement turns the spec RED

Probe: in `src/content/main.ts`, the shipped listener body

```
    handleMakeNoteMessage(message, controller);
    return undefined;
```

was replaced with

```
    void message; void controller;
    return undefined;
```

and `npx vitest run tests/content-make-note-command.spec.ts` was run. Output:

```
   × the page turns the worker's message into the card (A208, t29-01 AC4) > drives the shipped listener's own call to the handler, not its text
   × the page turns the worker's message into the card (A208, t29-01 AC4) > keeps the shipped listener calling the handler: the empty body is red
   ✓ the page turns the worker's message into the card (A208, t29-01 AC4) > keeps the subscription in `main.ts` a subscription and nothing else
 Test Files  1 failed (1)
      Tests  2 failed | 17 passed (19)
```

Under attempt 2 the identical probe was **17/17 green** (review P6) — a measured silent
failure in which `Alt+N` would stop working with every test passing. It is now red. The
shipped source was restored from a backup afterwards; `git diff` shows the shipped call in
place.

### Finding 9 — the counterfactual that reddens the case

**F9a — dropping `|| session !== null` changes nothing (why the clause is redundant).**
The review measured this at attempt 2 and it is the reason the clause is gone; my
re-measurement of the *remaining* `showFlag` clause confirms the same mechanism:

- deleting `if (session !== null) return;` from `showFlag` → `tests/content-create-card-controller.spec.ts` **64 passed (64)** (`Tests  64 passed (64)`), i.e. fully green. This is review probe P12, re-measured.

**F9b — the two-clause reduction DOES redden the case** (this is the counterfactual recorded
in the case comment). Probe applied to `openCard`:

```ts
function openCard(): void {
  if (flag === null && session === null) {   // was: if (flag === null)
    return;
  }
  const pending: FlagSession = flag ?? session;   // session fallback body
  if (pending === null) {
    return;
  }
  hideFlag();
  open(...);
}
```

Output (`npx vitest run tests/content-create-card-controller.spec.ts`):

```
 FAIL  ... > opens nothing further when a card already stands (the `make-note shortcut` with a card open)
AssertionError: expected [ …(3) ] to have a length of 2 but got 3
  ❯ tests/content-create-card-controller.spec.ts:1954:30
 Tests  1 failed | 63 passed (64)
```

So the two-clause reduction re-measures the anchor box (2 → 3) over the standing card, which
the case's `expect(fixture.measured)` length assertion reads back. The review's P3 measured
the sibling placement assertion instead (`{ left: '8px', top: '8px' }` vs the card's
`{ left: '100px', top: '126px' }`); both are recorded in the case comment. The shipped source
was restored; `openCard` carries the single clause.

**F9c — the shipped single clause is what returns.** With the shipped `if (flag === null)`
guard, the case passes (64/64 in the file): the flag is cleared by `hideFlag()` as the card
mounts, so the second `openCard()` returns on its first line.

## AC self-check (unchanged from attempt 2; this attempt is test-quality only)

1. flag not card, `Сделать заметку` hint/aria/title — unchanged; still pinned (89 cases red
   on deleting the `showFlag(...)` call, review P1).
2. press opens the same session, `0/256`, no focus call, no re-capture — unchanged (`:1841`).
3. `Esc` / outside / scroll / moved selection close it and write nothing; never repositioned —
   unchanged (`:2071`, `content-card-events.spec.ts:817`).
4. `Alt+N` → worker → message → handler → `openCard()`; no flag is a no-op — **now with the
   listener connection executable** (finding 10). Probe F10 above is the red.
5. `commands` block pinned field-by-field in `toolchain-contract.spec.ts` — unchanged.
6. settings gate, `contained own selection`, `A112` door, save/refusal/cap — unchanged;
   `content-throw-boundaries.spec.ts` green.
7. Gates: `npm test` 1488/1488, `npm run build` 17 files, `check-agent-config.mjs` 0 errors.

## Open questions

- **Q3 (review): sharing the extraction.** The review asked that the comment-stripping reader
  be moved to `tests/support/` before its second use. This task stays within the briefed
  boundary ("tests + one extraction"), so the reader is **copied** (finding 13's wording
  records exactly that: "copied, deliberately not shared yet") and the extraction lives in
  the spec file that uses it. Extracting both readers into
  `tests/support/shipped-function-lift.ts` is a small, self-contained follow-up and is **not**
  done here; flagging it for the PM rather than widening this task.
- **Pre-existing debt** (`tests/popup-window-look.spec.ts:870` unused `editorPaths`) is still
  open and still out of this task's scope.
