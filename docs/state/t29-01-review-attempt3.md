## Attempt 3 re-review — `t29-01-note-flag` (commit `6d7557a` over `915a715`)

**Verdict: `accepted`** — 0 blocking findings. All seven acceptance criteria pass, the two gate/probe deliverables that decided attempts 2 and 3 now behave as the brief requires, and the three gates re-run green by me.

### Scope of this pass
Only findings **9, 10** (blocking) and wording **11, 12, 13**, plus the vacuity of the two pins added by `6d7557a` and A111. Closed items from attempts 1–2 were not re-litigated.

### Acceptance criteria (one line each)
1. **pass** — flag not card, `Сделать заметку` hint/`aria-label`/`title`; unchanged by `6d7557a`; still pinned (`create-card-controller.tsx:325`, `note-flag.tsx:55-56`, `content-create-card-controller.spec.ts:1744`, `content-card-events.spec.ts:646`, `content-create-card-widget.spec.ts:393`).
2. **pass** — press opens the same session, `0/256`, no focus call, no re-capture (`content-create-card-controller.spec.ts:1841`).
3. **pass** — `Esc` / outside press / scroll / moved selection close it and write nothing; never-repositioned pinned in two suites (`:2071`, `content-card-events.spec.ts:817`); carry-forward caveat 16 below is unchanged and non-blocking.
4. **pass** — `Alt+N` → worker → message → handler → `openCard()`; no flag is a no-op. **Now genuinely end-to-end**: `main.ts` exports `pageMessageListener(controller)` (`:120-129`), `boot()` installs it inside the existing `try` (`:404`), and the spec drives the *lifted shipped* factory (attempt-3 probe 1 below: emptying the body turns the spec red).
5. **pass** — `src/manifest.json` `commands` block, pinned field-by-field in `tests/toolchain-contract.spec.ts:195-271`; untouched by `6d7557a`.
6. **pass** — settings gate, `contained own selection`, `A112` door and save path unchanged.
7. **pass** — three gates re-run by me, output at the end.

### Finding 9 — closed
- `openCard`'s guard is the single clause `if (flag === null) return;` — `src/content/overlay/create-card-controller.tsx:367-369`. No `|| session !== null` anywhere in `openCard` (only the `showFlag` invariant at `:338` remains, by design).
- The case comment (`tests/content-create-card-controller.spec.ts:1915-1936`) now says it pins the **sequence**, not a guard clause, and records the two-clause counterfactual that reddens it (2→3 measured, with the attempt-2 placement assertion recorded as the sibling observable).
- Probes re-run by me (probe 2 below): the two-clause reduction `if (flag === null && session === null) return;` **plus** a session-fallback body that calls `open(...)` → **RED**, exactly as documented: first `→ expected { left: '8px', top: '8px' } to deeply equal { left: '100px', top: '126px' }`, and with `measuredBoxOf(...)` in the fallback `→ expected [ …(3) ] to have a length of 2 but got 3`. Shipped single clause → **64/64 green**. The record "measured by the attempt-2 review (its probe P3) and re-measured for this report" matches what I reproduced.

### Finding 10 — closed, and the adjudication the PM needs (no action required for this verdict)
- Deliverable met: emptying the shipped listener body (probe 1) leaves **2 failed | 17 passed (19)** — the acceptance probe is RED, where attempt 2 measured 17/17 green.
- One thing must be on the record rather than left to a green suite: **the red comes from the new vacuity case's verbatim-text assertion, not from executing the emptied body.** The two red cases are `drives the shipped listener's own call to the handler, not its text` and `keeps the shipped listener calling the handler: the empty body is red`; the failure of the first is `expect(source).toContain('    handleMakeNoteMessage(message, controller);\n    return undefined;')` at `tests/content-make-note-command.spec.ts:503`. Given the file's own `loadPageListener` (`:292-301`) and the shipped declaration (`src/content/main.ts:120-121`), an emptied body (a) keeps the `export function pageMessageListener(` header line, whose preceding line after comment-stripping is `}` — not `''` — so the comment-free reader throws `the pageMessageListener of src/content/main.ts is not line-anchored` before executing anything, and (b) throws `the shipped pageMessageListener no longer returns one \`(message) => …\` arrow` if it ever got past the anchor. So the emptied-body mutation is caught by the reader's loud-failure guard plus the text floor; it is never *driven* as an empty listener.
- That is acceptable and not blocking, because the real dropped-call counterfactual **is** executable and I verified it (probe 3): a comment-only change next to `handleMakeNoteMessage(message, controller);` leaves the reader's anchor intact (comments stripped on both sides) and leaves `toContain(shipped)` satisfied, while the executed shipped factory emits **zero** `openCard` calls → `expect(recorded.openCards()).toBe(1)` fails. So the connection is pinned behaviourally for every mutation the reader can lift, and loudly for the shapes it refuses. The spec line that overstates the mechanism — `docs/specs/content-overlay-ui.md:92`, "…replacing the returned listener's body with `void message; void controller;` turns that spec red" — is directionally true but should name the *harness* reason; recorded as non-blocking finding 15.
- Minor artefact under the empty-body mutation, for the record: the case `keeps the subscription in \`main.ts\` a subscription and nothing else` stayed **green** (`:550` still matches `pageMessageListener(` once). Expected — that block is the declared one-sided ceiling over additive mutations, and its comment now says so.

### Wording 11–13 — closed
- **11 closed** — `create-card-controller.tsx:305-313`: the `showFlag` docblock no longer names an unreachable caller; it states the clause as defence in depth, names `capture()`'s early return, and records probe P12 as the measurement. Tests' rename to "the state a card-standing settle produces" (`content-create-card-controller.spec.ts:1991`) matches the source wording.
- **12 closed** — `content-overlay-ui.md:91` cites `A112` for the "never cancels a key" exception it holds to, and `A193` is no longer in that sentence (grep of the line: `A112` only).
- **13 closed** — `tests/content-make-note-command.spec.ts:238-243`: "this file's reader is **copied** from that module rather than imported — deliberately not shared yet", consistent with the docblock above it.

### Non-blocking findings (new)
**15.** `docs/specs/content-overlay-ui.md:92` — "replacing the returned listener's body with `void message; void controller;` turns that spec red" is true of the suite but for the wrong reason: it reddens at `tests/content-make-note-command.spec.ts:503` (verbatim-text floor) and at the reader's line-anchor throw, not by executing the emptied listener. Worth one clause: "(the reader refuses, or the verbatim call floor fails; a dropped *or re-worded* call is caught by execution)". Documentation only.
**16.** Carry-forward unchanged, still not this task: attempt-1 finding 14's rollback cases prove the assertion form, not the path (attempt-2 P9); `openCard` does not guard on "an editor stands", now stated out of scope at `content-overlay-ui.md:91`.
**17.** Meh-16 note on `showFlag`'s third, outer clause `if (flag === null) { return; }` (`create-card-controller.tsx:338`): the docblock at `:305-313` explains only the `session` clause and remains silent on why the null-flag clause is retained while `openCard`'s redundant half was dropped. If the PM's rule is "state the invariant, drop what can never decide", this clause deserves the same one sentence. Non-blocking: it is a boundary check on a function that also runs as `capture()`'s tail, not a dead branch.
**18.** Open question 3 (shared comment-stripping reader): the second copy now exists in the same file (`topLevelFunctionSourceFrom` and `loadPageListener` both strip comments with their own inlined regexes, `tests/content-make-note-command.spec.ts:80-82` and `:288-290`). The engineer flags the `tests/support/shipped-function-lift.ts` extraction as follow-up and the file states "deliberately not shared yet". Acceptable for this task; it should be a one-task follow-up before a third copy, per `code-review-flow`-style rules. Not blocking.
**19.** Harness/brief observation for the PM (not a finding against the engineer): the brief's A111 probe was "no `focus()` call added or removed". **pass** (`git diff 915a715 6d7557a -- src/` has no `focus(` line; the only two `focus(FIELD_FOCUS_OPTIONS)` calls in `src/` are `focus-handoff.ts:93,104`, untouched). Also noticed while verifying scope: `docs/state/t29-01-note-flag.md` sits modified-but-uncommitted against `6d7557a`, and no attempt-2/3 *review* artifact is committed — correct per the read-only rule, but the PM's own verdicts should be committed before the next task starts.

### Probes run by me (all reverted; `git status --porcelain` after the last probe shows only the pre-existing `D META-INSTRUCTION-compact.md`, `M docs/state/t29-01-note-flag.md`, `?? docs/state/t29-01-review-attempt2.md`; `git diff --stat` shows no `src/` or `tests/` change)
- **Probe 1 (finding 10 acceptance)** — shipped body `handleMakeNoteMessage(message, controller); return undefined;` → `void message; void controller; return undefined;` in `src/content/main.ts:125-127`:
  `× drives the shipped listener's own call to the handler, not its text` / `× keeps the shipped listener calling the handler: the empty body is red` / `Test Files 1 failed (1)`, `Tests 2 failed | 17 passed (19)`; failing assertion `expect(source).toContain(shipped)` at `:503`. Restore → `Test Files 1 passed (1)`, `Tests 19 passed (19)`.
- **Probe 2a (finding 9, two-clause reduction, review's P3 shape)** — `if (flag === null && session === null) return;` + session-fallback `if (flag === null) { … open(..., null); return; }` → `× opens nothing further when a card already stands`, `→ expected { left: '8px', top: '8px' } to deeply equal { left: '100px', top: '126px' }`, `Tests 1 failed | 63 skipped`.
- **Probe 2b (finding 9, the shape the case comment records)** — same guard plus `measuredBoxOf(standing)` in the fallback → `→ expected [ …(3) ] to have a length of 2 but got 3` (2→3), `Tests 1 failed | 63 skipped`. Both reds confirmed; the comment's "re-measured here: measured goes 2 → 3" reproduces.
- **Probe 2c (shipped single clause)** — restored file → `Tests 64 passed (64)`.
- **Probe 3 (new, the executable dropped-call counterfactual)** — comment-only append to `const pending: FlagSession = flag;` (`create-card-controller.tsx:371`) with the shipped listener: `loadPageListener` still lifts (anchors intact, comments stripped) and the executed factory emits 0 `openCard` calls → the "drives … not its text" case fails; both files `2 passed` before the patch, red after. This is what proves finding 10 is closed behaviourally, not only by the text floor.
- **Probe 4 (finding 12)** — `grep` of `content-overlay-ui.md:91`: `A112` present, `A193` absent in that sentence; `A193` remains only at its own section (`:274-283`).
- **Probe 5 (finding 13)** — `content-make-note-command.spec.ts:238-243` reads "copied … deliberately not shared yet".
- **Probe 6 (vacuity of the two new pins)** — `drives the shipped listener's own call to the handler, not its text` is non-vacuous (probe 3 reddens it); `keeps the shipped listener calling the handler: the empty body is red` is non-vacuous in its own terms (it fails when the verbatim shipped call changes, `:503`) but plants `void controller;` inside a body it then executes with a controller it depends on — its red under the real mutation comes from `:503`, see finding 15. Restore → `Tests 83 passed (83)` over the two files.

### Gates (run by me, not quoted from the engineer)
```
$ npm test
 Test Files  70 passed (70)
      Tests  1488 passed (1488)
   Duration  7.97s

$ npm run build
[build] dist/ is a self-contained MV3 folder (17 files)
[build] manifest references resolved: content.js, popup/index.html, options/index.html, service-worker.js, icons/icon-128.png, icons/icon-128.png

$ node scripts/check-agent-config.mjs
0 error(s), 0 warning(s), 272 info(s)
```
All three match the engineer's quote (1488 tests, 17 dist files, 0 errors, 272 info).

---

Attempt 3 closes findings 9 and 10 and the wording trio; the remaining items (15–18) are documentation and follow-up debt, none of which blocks acceptance.