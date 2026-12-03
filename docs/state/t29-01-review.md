# Review — `t29-01-note-flag` (Stage 29, task 01): the `note flag` + the `make-note shortcut`

**Verdict: `changes requested`**

Commit reviewed: `0dc0eb4` (single commit, `git show --stat HEAD` → 22 files, 1609 insertions / 62 deletions). Brief: `docs/state/t29-01-note-flag.md` (AC1–AC7, rulings `A207`/`A208`). Spec: `docs/specs/content-overlay-ui.md` Terms `note flag` / `make-note shortcut`, Flow 1, Rules "The `note flag`" + "The `make-note shortcut`", "Card lifetime", "Page-boundary throws", acceptance item 1 — all edited in the same commit as the code (a boundary the brief watches: satisfied).

Three blocking findings: 1 (a pinned AC that cannot fail), 2 (a spec sentence the code contradicts), 3 (an untested shipped behaviour). Findings 4–8 are non-blocking.

---

## Acceptance criteria, one line each

1. **pass** — `src/content/overlay/create-card-controller.tsx:527` `showFlag(...)` from `capture()`; the flag button is `src/content/overlay/note-flag.tsx:40-52` with `aria-label`/`title` = `CONTENT_STRINGS.noteFlag` (`src/content/text.ts:99` = `Сделать заметку`). Pinned at `tests/content-create-card-controller.spec.ts:1733-1790` (no `textarea`, no `CARD_COUNTER_CLASS`, no `CARD_ACTIONS_CLASS`, `title`/`aria-label`/string all `Сделать заметку`), `tests/content-card-events.spec.ts:645-672` (host path: flag stands, 0 cards), `tests/content-create-card-widget.spec.ts:369-431` (widget: one `<button type="button">`, one `<svg>`, no draft). Non-vacuous: deleting `showFlag(selection, authorName, measured.box)` reddens **46** of 59 controller cases (probe run, restored).
2. **pass** — `note-flag.tsx:44-49` → `onPress` = `openCard` (`create-card-controller.tsx:347`); `open()` reuses the captured `range`/`root`/`authorName`, mounts a fresh `CreateCard` (empty field, `0/256`) and calls **no** `focus()` (`create-card-controller.tsx:270-291`); both widgets placed by the one `placeCard` (`:396-402` flag, `:369` card). Pinned `tests/content-create-card-controller.spec.ts:1792-1832` (`0/256`, Save disabled, single measurement pass, same fragment `start 4 end 15`, flag gone) and `:1000-1030` (focus recorder: **zero** calls across capture **and** press, `document.activeElement` still the page button). Caveat carried by finding 1: the "no second capture pass" half of that pin is vacuous.
3. **fail** — `Esc`, outside `pointerdown`, scroll and a moved selection do close the flag and write nothing (`card-events.ts:148-161` `onEscape`, `:209`; `create-card-controller.tsx:410-424` `close()`; pinned `tests/content-card-events.spec.ts:695-760`, `tests/content-create-card-controller.spec.ts:1885-1915`) — but the AC's last clause "flag is never repositioned" is **not covered by any test** (finding 1: the only placement assertions run once, `tests/content-create-card-controller.spec.ts:933-947`; `content-card-events.spec.ts:690` asserts only that the flag is *kept*, never where). The code is correct by inspection (`positionFlag` is called only from `showFlag`); the AC half has no executable pin, and the "no flag was mounted" negative (`create-card-controller.spec.ts:1983-1988`) was proven insufficient by probe.
4. **pass** — manifest `commands` → worker → one message → guarded page listener → `openCard()`; no flag = no-op (`create-card-controller.tsx:348`); no focus call on that path (the listener calls `openCard()` and nothing else, `src/content/main.ts:339-346`). Pinned `tests/content-make-note-command.spec.ts:60-137` (message + tab + quiet paths), `tests/content-create-card-controller.spec.ts:1836-1850` (no flag → nothing, host still hidden, no write), spec Fields pinned `tests/toolchain-contract.spec.ts:231-271`. The `openCard`-while-a-card-is-open mirror (`content-create-card-controller.spec.ts:1872-1883`) is **vacuous** (finding 1).
5. **pass** — `src/manifest.json` `commands` block is one key `make-note`, `suggested_key { default: Alt+N, mac: MacCtrl+N }`, `description` = the flag's Russian string; it is on the literal manifest key set in `tests/toolchain-contract.spec.ts:195-216` and pinned field-by-field at `:231-271` (incl. `not.toContain('"Ctrl+N"')`). `dist/manifest.json` after `npm run build` carries the block verbatim. Pinned against `MAKE_NOTE_COMMAND` too (`tests/content-make-note-command.spec.ts:154-162`).
6. **pass** — settings gate `create-card-controller.tsx:502-505`, `contained own selection` `:507-514`, `A112` door `card-events.ts:186-196`, save/refusal/cap untouched (`submit()` `:265-288` unchanged in shape). Pinned `tests/content-create-card-controller.spec.ts:1919-1970` (no flag for no name / contained own selection / throwing measurement) and the whole unchanged save suite; `tests/content-throw-boundaries.spec.ts` still pins every `catch`.
7. **pass** — all three gates run by this reviewer, output quoted below.

---

## Blocking findings

**1. Two of the new pins cannot fail: the AC3 "never repositioned" half and the AC2 "no re-capture"/"no second card" halves are unpinned, and one AC3 negative pin is dead.**
- `docs/specs/content-overlay-ui.md:91` (Rules, "The `note flag`": "it is never repositioned to follow the text") and `docs/state/t29-01-note-flag.md` AC3. No test asserts a flag keeps its coordinates across `selectionchange`, `scroll` or a second `capture()`. The only placement assertions are `tests/content-create-card-controller.spec.ts:933-947` (one placement, once) and `tests/content-card-events.spec.ts:684-690`, whose comment claims the flag "survives its own press" and whose `expect(flagCount()).toBe(1)` is checked **after** `dispatchEvent`-with-`preventDefault` already mounted the card, i.e. the assertion is a restatement of the next line's outcome, not a statement about the flag.
- `tests/content-create-card-controller.spec.ts:1792-1830`: the comment at `:1801-1804` promises the press causes "no second capture pass", but the pin it then makes — `fixture.measured.slice(0, measuredByFlag)` — trims the very second pass that `measuredBoxOf` (`create-card-controller.tsx:370-378`) performs by design. Probe: instrumenting `void measured` after `:524` leaves the file green.
- `tests/content-create-card-controller.spec.ts:1983-1988` (behaviour-derived) and `:1872-1883` (pins the `session !== null` guard) are both vacuous as written. Probe A: deleting the whole `showFlag(...)` call at `create-card-controller.tsx:527` leaves **this** case green (13 of 59 cases pass in the mutated tree; this one is among them), because "no flag" is asserted through `isFlagShown()`/a `null` button instead of the host's un-revealed state. Probe B: weakening the guard to `if (flag === null) { return; }` (dropping `|| session !== null`) leaves **all 100** controller+wiring tests green, because `openCard` dereferences `flag` on line 352 and the flag is already `null` once a card stands.
- Zero-size `<svg>`/stylesheet rules for the flag are likewise unpinned (probe C: `GLYPH_ATTRIBUTES = {}` keeps `tests/content-create-card-widget.spec.ts` green for the `width`/`stroke` assertions; only stricter `tsc` would object). The spec sentence `docs/specs/content-overlay-ui.md:91` ("explicit `width`, `height`, `fill` and `stroke` on the element **and** as rules") therefore has no executable pin for the flag.
- One regression risk the same gap hides: `openCard` guards on `session !== null` but **not** on "an editor stands": clicking a `tooltip` opens the editor (`editor-controller`), a flag raised afterwards would mount the create card beside it, and the spec's "one widget at a time" (`docs/specs/content-overlay-ui.md:91`) is stated for flag-vs-card only. Nothing tests or forbids that sequence.

**2. Spec vs code conflict on `preventDefault()`: the spec says the flag's press is not cancelled, the shipped widget cancels it.**
- Code: `src/content/overlay/note-flag.tsx:48` calls `event.preventDefault()` on the flag's `pointerdown`.
- Spec: the `note flag` rule (`docs/specs/content-overlay-ui.md:91`) says "the press is the reader's own request, not the selection gesture… the caret still arrives only by typing (`A111`, `A112`)" and the same bullet says of the `A112` half "it cancels no key"; **no** sentence states that the press is consumed, and the spec's own `dock`-style guarantee for the overlay is "never cancels a key" (`A193`). The engineer's resolution note (`docs/state/t29-01-note-flag.md:118-120`) claims "documented in the spec's `note flag` rule as a press consumed by the widget" — that sentence **does not exist** in `docs/specs/content-overlay-ui.md` (verified by reading the whole rule at `:91`). A behavior change documented only in a state file and not in its owning spec violates "a behavior change edits its spec in the same commit" (`AGENTS.md`, Documentation Expectations).
- Everything else about it is *behaviourally* safe and worth keeping: `preventDefault()` on `pointerdown` cancels neither a keystroke nor a scroll (`wheel`/`scroll` untouched), the page's `pointerup`/`click` still fire, and `composed: true` keeps the `document`-level "outside the host" handler off the press anyway (`card-events.ts:115-130`; `isInsideOverlayHost`). The `click` alternates — a focused page button not blurred (arguably good for `A111`), a page `selection` not yet collapsed — are real but untested either way (probe D: removing `preventDefault()` leaves `tests/content-create-card-widget.spec.ts` + `tests/content-card-events.spec.ts` 69/69 green, i.e. **no test pins either the presence or the absence of the cancelling**). Either the spec gains the sentence the state file already claims, or the call is removed; the reviewer does not choose — the PM does.

**3. The `make-note shortcut`'s end-to-end path — the worker's message reaching the page's listener and opening the card — is shipped but untested.**
- `src/content/main.ts:339-346`: the page listener is the only place that turns `MAKE_NOTE_MESSAGE` into `controller.openCard()`. `tests/content-make-note-command.spec.ts:181-186` pins that by **grepping `main.ts`'s source text** for `isMakeNoteMessage` and `controller.openCard()`, not by driving the listener; and the listener is not reachable from `src/content/main.ts` at all (it lives inside `boot()`, so no test can inject a `chrome.runtime` stub). `tests/content-create-card-controller.spec.ts:1836-1850` proves `openCard()` with no flag opens nothing, which is the controller half only.
- The spec makes this the shortcut's contract (`docs/specs/content-overlay-ui.md:92`: "the content script opens the `selection card` over the standing flag exactly as a press on the flag does, and with no flag standing the command is a no-op") and `docs/specs/code-review-flow.md`-style rule "tests present for testable rules" applies: the decide-and-act half is pure enough to extract (a `handleMakeNoteMessage(message, controller)` in `src/core/make-note-command.ts` or beside the controller) and is currently inlined in an untestable entry point. A source-text `toContain` is not a test of the rule; the same gap is exactly what `tests/content-card-events.spec.ts` exists to avoid for the press.

---

## Non-blocking findings

**4.** `docs/specs/content-overlay-ui.md:158` still lists `Escape` among the `A112` non-triggers ("`Tab`, `Enter`, `Backspace`, `Escape`, `ArrowDown`…") while `t29-01` moved `Esc` to its own **close** case (`docs/state/t29-01-note-flag.md:110-112`, `tests/content-card-events.spec.ts:531-534` removes it from the non-door table). The behaviour is right; the two spec sentences now say different things about the same key. `content-overlay-ui.md:376` (acceptance item 17: "no trigger … for `Escape`") carries the same stale sentence.

**5.** `src/content/overlay/note-flag.tsx:26-27` says "nothing here calls `preventDefault()`" in the module header twelve lines above the call at `:48`. Not load-bearing (comment only) but it is the same drift finding 2 reports in the spec.

**6.** `src/content/overlay/create-card-controller.tsx:370-378` `measuredBoxOf` re-measures the captured fragment at the press (one extra `captureSpan` + one extra `placementFragmentBox` per press). The spec (`content-overlay-ui.md:91`) only says "the same measured anchor box"; the code's own comment (`:337-345`) argues the re-measure is needed so the card lands where the text is *now*. That is consistent with `A30` (measured at the moment of use) but it contradicts the docblock's "reuses their outcome" (`:83-90`) and the test comment "no second capture pass". Pick one wording; the code is the better answer.

**7.** `tests/content-card-events.spec.ts:684-690` (case title "keeps the flag when the press lands inside a widget of the host") does not test what its title says: the flag is gone after the press (by design) and the assertions hold for a plain press. Rename to what it asserts ("a press inside the host opens the card and is not read as outside") and add the real negative: a `pointerdown` on the shadow root *outside* the button keeps the flag.

**8.** Harness check: unchanged in this commit and clean — `node scripts/check-agent-config.mjs` → `0 error(s), 0 warning(s), 268 info(s)`. No role frontmatter, `timeoutMs`, settings or override line changed in `0dc0eb4` (the commit touches only `src/`, `tests/` and `docs/specs/content-overlay-ui.md`).

---

## Evidence checked against the brief's nine points

1. AC1–AC7 — above, one line each.
2. `A111` preserved — `src/content/overlay/create-card-controller.tsx:270-291` (`open`: no focus call; comment `:287-290`), `:334-345` (`openCard` → `open` only), `:396-402` (`positionFlag`: no focus), `:301-311` (`showFlag`: no focus). `grep -rn "focus("` under `src/content/overlay/` → only `focus-handoff.ts` and the editor. Pinned `tests/content-create-card-controller.spec.ts:1000-1030` (flag **and** press under one recorder, zero calls), `tests/content-create-card-widget.spec.ts:420-431`, `tests/content-card-events.spec.ts:790-812` (the keystroke door **does** focus, once, `{ preventScroll: true }`). No new `focus()` on either open path. **pass**
3. `A207` shape — flag holds no draft (`note-flag.tsx:36-53`; pinned `tests/content-create-card-widget.spec.ts:398-410`); same placement rule (`positionFlag` `:396-402` calls the same `placeCard`/`placeCardInViewport` as `positionCard` `:369-378`; pinned `tests/content-create-card-controller.spec.ts:920-947` "the same `card placement`", but see finding 1 for the never-repositioned half); lifetime `card-events.ts:105-161` + `create-card-controller.tsx:410-424`; writes nothing (`tests/content-create-card-controller.spec.ts:1783-1789`, `:1885-1895`).
4. `A208` worker rule — `src/background/make-note-command.ts:59-77`: command filter, `tabs[0]?.id`, exactly one `sendToTab`, `.catch` on both the query and the send; `src/background/service-worker.ts:46-56` names the two `chrome` calls and owns no rule. Page listener guarded like the `A167` channel (`src/content/main.ts:299-303` vs `:331-350`, same `try`/empty `catch` shape); no flag = no-op (`create-card-controller.tsx:348`). **pass**
5. Printable keystroke while a flag stands opens the card **and** takes the caret — code `card-events.ts:186-196` (`if (!controller.isOpen()) controller.openCard(); controller.takeCaretForTyping();`), deliberately in that order, one `keydown`, no `preventDefault`. Spec `docs/specs/content-overlay-ui.md:91` states the same, with its reasoning (keyboard-only reader has no other way in). **Consistent.** It does contradict the older, untouched sentence at `docs/specs/content-overlay-ui.md:158` ("no keystroke moves the caret while the card is closed") and acceptance item 17 (`:376`) — that is finding 4, and it is a spec-internal drift, not a code/spec conflict (the rule the engineer wrote and the code agree).
6. `preventDefault()` on the flag's `pointerdown` — see finding 2 (blocking, spec says otherwise). Page-behaviour risk itself is low: it cancels no key and no scroll, and the widget is inside the shadow root; the burn-down is that it suppresses the compat `click` (so a focused page control is not blurred and the page selection is not collapsed on that press). No test pins either direction.
7. Purity of `src/core/make-note-command.ts` — **confirmed**: 64 lines, two string constants, one interface, one factory and one predicate; `grep` for `chrome.` / `document` / `window` / `fetch` / Cyrillic in the file → 0 hits. No storage, no clock, no DOM.
8. Throw-boundary drift — `tests/content-throw-boundaries.spec.ts:113` and `:170` (22 → 23; `main.ts` 3 → 4) **is** enumerated: `docs/specs/content-overlay-ui.md:353` (row "`main.ts` listener subscriptions (the popup's question, `A167`; and since `t29-01` the `make-note` command, `A208`)…") names the new guard and its pin. Matches the code count (`catch` in `main.ts` = 5, of which 4 are the enumerated ones plus the module-level `boot()` guard already counted). **pass**
9. Gates — below, run here.
10. Vacuity — probes A–D above; the new pins are *mostly* non-vacuous (deleting `showFlag` reddens 46 cases; deleting the `openCard` guard reddens none because the guard is behaviour-redundant, which is fine, but the *case that claims to pin it* is dead; `preventDefault` and the `<svg>` attributes are unpinned).

---

## Gates (run by this reviewer, not quoted from the engineer)

```
$ npm test
 Test Files  70 passed (70)
      Tests  1470 passed (1470)
   Start at  01:39:17
   Duration  8.19s (transform 2.91s, setup 0ms, collect 9.74s, tests 19.85s, environment 33.57s, prepare 10.00s)

$ npm run build
[build] dist/ is a self-contained MV3 folder (17 files)
[build] manifest references resolved: content.js, popup/index.html, options/index.html, service-worker.js, icons/icon-128.png, icons/icon-128.png

$ node scripts/check-agent-config.mjs
0 error(s), 0 warning(s), 268 info(s)
```

Gate output matches the engineer's quote (`docs/state/t29-01-note-flag.md:38-40`: 70 files / 1470 tests, 17 dist files, 0 errors). Gates are green; the verdict is decided by findings 1–3, not by a gate.

**Mutation probes used for the vacuity call (all reverted; `git status --short` after the last probe shows only the pre-existing `D META-INSTRUCTION-compact.md` and the two untracked state files, no `src/` change):**
- A: `showFlag(...)` call deleted at `create-card-controller.tsx:527` → `tests/content-create-card-controller.spec.ts` 46 failed / 13 passed; the "opens nothing when no flag stands" case stayed green.
- B: `openCard` guard reduced to `if (flag === null) { return; }` → controller + wiring 100/100 green.
- C: `GLYPH_ATTRIBUTES = {}` → widget spec green on `width`/`stroke`.
- D: `event.preventDefault()` removed at `note-flag.tsx:48` → widget + wiring 69/69 green.

---

## Smallest next step

Re-brief the engineer with findings 1–3 only (4–8 are optional polish): (1) add one pin per unpinned claim — flag coordinates unchanged across a `selectionchange`, a `scroll`, and a second `capture()`; make the "no re-capture" pin assert `measured.length === measuredByFlag` instead of slicing to the first pass; rewrite the dead "no flag" negatives (`content-create-card-controller.spec.ts:1983-1988`, `:1872-1883`) so they fail when `showFlag`'s call and the `session !== null` guard are removed; (2) settle `preventDefault()` in `docs/specs/content-overlay-ui.md:91` in the same commit — keep it and state it, or drop it, PM's call; (3) move the page-side message decision out of `main.ts`'s `boot()` into a callable handler and drive it from `tests/content-make-note-command.spec.ts` (flag standing → card opens; no flag → nothing; a foreign message → untouched).
