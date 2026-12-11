/**
 * The create-card controller: the state machine that owns one open card.
 *
 * Rule owner: `docs/specs/content-overlay-ui.md` -> Flow / Sequence 1-2, Rules /
 * Semantics -> "Card placement" (ruling `A30`), "Card lifetime" (ruling `A32`),
 * "Settings gate before the card" (ruling `A31`), "The `contained own selection`"
 * (ruling `A103`), "Refusal message map" (ruling `A33`), "`focus on open`" and "`focus
 * restore`" (rulings `A97`, `A105`, **split by ruling `A111`**, **typing door by ruling
 * `A112`**); task `t3-01` AC1, AC3, AC4, AC5, task `t5-03` AC4, AC5, AC6, task `t6-01`
 * AC1 — the card half of `t5-04` AC1, AC3, AC4 was rewritten to that ruling, not
 * dropped — and task `t6-02` AC5, AC6 for the keystroke door and the restore it opens.
 *
 * One card at a time, and the controller is the only writer of the host's visible
 * state for this widget: it opens, it closes, and it never repositions an open card
 * (ruling `A32` — a card over moved text is closed, not chased).
 *
 * **The card takes no focus on open** (ruling `A111`, task `t6-01` AC1, which restores
 * the `A74` half for this path and leaves the caret-into-the-field of `A97` to the
 * `editor`): `open` makes **no focus call at all**. The reason is this module's own
 * shape: the card is opened **from** the page selection and reads it once here, and in
 * Chrome a focus that enters an editable element ends that selection — so the caret
 * `A97` moved into the field destroyed the gesture that opened the card.
 *
 * **Typing is the door** (ruling `A112`, task `t6-02`, after Run 3 item 2 of
 * `docs/state/browser-verification-run.md` measured in Chrome that `Tab` does not reach
 * an open card; **narrowed by ruling `A209`** to a card that already stands):
 * `takeCaretForTyping` is the card's **only** focus moment, and it runs
 * at the keystroke, never at the open. `card-events.ts` decides which keystroke counts
 * and calls this method; the caret move itself goes through `focus-handoff.ts`, the
 * overlay's one focus owner, so the handover records what the page held **before that
 * keystroke**, the field is focused with `FIELD_FOCUS_OPTIONS` (`preventScroll: true`),
 * and from that moment every close path of this card hands the caret back (`close` →
 * `restore`), exactly as the `editor` has since `A105`. A card nobody typed into still
 * makes no focus call on any close path: the handover was never opened, so `restore`
 * has nothing to restore and forces nothing. This module holds no `focus()` call of its
 * own, and no tab index attribute and no `Tab` interception appear anywhere — the rule
 * is layout-independent by construction.
 *
 * The two moments of a capture, and they are deliberately not shared:
 * - **opening** measures the selection once (one stream, one pass) to decide
 *   whether there is a span at all and where the card goes. A selection that has
 *   no span — empty, collapsed, whitespace-only — never opens a card, so the user
 *   is never invited to type into a note that cannot exist (`t2-03` residual
 *   risk 5: core allows a degenerate candidate, so the card is the only line of
 *   defence). The box is measured **before anything is mounted**, because a card
 *   whose position is unknown is a card the user cannot reach: a measurement that
 *   throws — the page shrank the selected text node during the settle delay, so
 *   `setStart` rejects — closes the card instead of leaving it mounted without
 *   coordinates, and it writes nothing (ruling `A64`). A span whose every fragment
 *   measures zero area is not a failure: it has no anchor point, and the card is
 *   placed by the viewport rule instead (ruling `A65`);
 * - **saving** re-derives everything from the boundaries it kept, against a stream
 *   built at that moment (`create-note.ts`). Nothing measured while opening is
 *   reused for the write: a page that re-rendered the article between the two
 *   moments gets a note on the text that is there now, or a refusal, and never a
 *   note on a position the page no longer has (ruling `A29`).
 *
 * The settings gate (`A31`, model AC9): one core read per capture attempt, and a
 * name the author rule refuses means no card at all — not a card with a disabled
 * button, because the user would have no way to see why.
 *
 * The `contained own selection` (ruling `A103`, task `t5-03` AC4): a settled selection
 * whose whole range lies inside the `resolved span` of one of the reader's own painted
 * entries opens **no widget at all**. The question is answered by
 * `contained-own-selection.ts` from the output of the last paint pass, and it is asked
 * after the author gate on purpose: with no usable name every entry of the page is
 * foreign, nothing of it is the reader's, and `A31` already answers with no widget. A
 * selection inside somebody else's entry is not one — the card opens there, because
 * creating over a foreign note is legal since ruling `A93` — and so is a selection that
 * only crosses one boundary of an own entry, which the `overlap` rule answers at the
 * write. Nothing is measured and no core write is attempted for a contained selection:
 * the page already shows the note that selection describes.
 *
 * Everything the controller reads from the environment arrives either through the
 * injected options or through the `Document` it is given, so the whole machine runs
 * in a unit test with an in-memory storage port.
 *
 * **The flag phase** (ruling `A207`, task `t29-01`). Since `A207` a settled selection no
 * longer mounts the card: `capture` mounts a `note flag` over the selection it measured,
 * and the card is mounted only by `openCard` — which a `pointerdown` on the flag or the
 * `make-note shortcut` reaches (`A208`). Two phases, one session: the selection read, the
 * settings gate (`A31`), the `contained own selection` silence (`A103`), the span capture
 * and the anchor measurement all still happen once, in `capture`, and `openCard` reuses
 * their **boundaries**: the page selection is never re-read at the press, so the card stands
 * over the words the flag was raised for and a press can never store a note on whatever the
 * reader's caret wandered to. The **anchor box**, by contrast, is measured again at the
 * press (`measuredBoxOf`) from the fragments the capture kept: the same measurement that
 * decided whether a widget appears at all (`A64`) decides where this one goes, because a box
 * is a fact about the page **now** (`A30`) and the page may have moved under a standing flag. `openCard` makes **no focus
 * call** either (`A111` unchanged by this task): the caret arrives only by typing into a card
 * that is already open (`A112`), and since ruling `A209` a keystroke does **not** open the card
 * over a standing flag — the flag's press and the `make-note shortcut` (`A208`) are the doorways.
 * The flag is removed as the card mounts, because one widget stands at a time,
 * and the flag's lifetime is the card's (`A32`): `close` closes whichever of the two
 * stands, writes nothing, and never repositions either.
 */

import { render } from 'preact';
import { buildTextStream } from '../anchor/text-stream';
import { captureSpan } from '../capture/selection-span';
import type { CapturedSpan } from '../capture/selection-span';
import { documentRangeForFragment, placementFragmentBox } from '../capture/fragment-rect';
import type { Box, RangeForFragment } from '../capture/fragment-rect';
import {
  capturePageSelection,
  selectionBoundaries,
  sameSelectionBoundaries,
} from '../capture/page-selection';
import type { SelectionBoundaries, CapturedSelection } from '../capture/page-selection';
import { currentAuthorName, createNote } from '../create/create-note';
import type { CreateNoteResult } from '../create/create-note';
import { placeCard, placeCardInViewport } from './card-placement';
import type { Viewport } from './card-placement';
import { CARD_ROOT_CLASS, FLAG_ROOT_CLASS, WIDGET_ROOT_CLASS, ensureCardStyle } from './card-style';
import { isContainedOwnSelection } from './contained-own-selection';
import { CreateCard } from './create-card';
import { createFocusHandoff } from './focus-handoff';
import { setOverlayHostHidden } from './host';
import type { OverlayHost } from './host';
import { NoteFlag } from './note-flag';
import type { PaintedEntry } from '../paint/paint-plan';
import type { Entry } from '../../core/entry';
import type { RandomSource } from '../../core/entry-rules';
import type { StoragePort } from '../../core/storage-port';
import type { TextFragment } from '../anchor/text-stream';

/** What the controller needs from its environment; every seam is injectable. */
export interface CreateCardOptions {
  /** Storage seam handed to core untouched. */
  port: StoragePort;
  /** Current page URL, read per attempt: an SPA move changes the page key. */
  pageUrl: () => string;
  /** One ISO stamp per create (ruling `A9`). */
  clock: () => string;
  /**
   * The page title (`A190` of `all-notes-page.md`), read per create; an absent
   * seam is an entry without the field (an old-shape record).
   */
  pageTitle?: () => string;
  /** Random source for the entry id. */
  rng: RandomSource;
  /** Test seam: which selection to open a card for. */
  readSelection?: (doc: Document, host: HTMLElement) => CapturedSelection | null;
  /** Test seam: how a fragment is measured, so the UTF-16 rule is observable. */
  rangeFor?: RangeForFragment;
  /** Test seam: the viewport the placement is clamped against. */
  viewport?: () => Viewport;
  /** Handover to the painting stage (`t3-02`): the entry that was just stored. */
  onCreated?: (entry: Entry) => void;
  /**
   * The entries the last `paint pass` put on the page, in paint order — the only
   * description of the page this controller consults for the `contained own selection`
   * silence of ruling `A103`. It never resolves an anchor to answer it.
   */
  paintedEntries: () => readonly PaintedEntry[];
}

/** The open card, or nothing. */
interface CardSession {
  readonly range: Range;
  readonly root: Node;
  readonly authorName: string;
  readonly boundaries: SelectionBoundaries;
}

/**
 * The standing `note flag` (ruling `A207`, task `t29-01`): the selection it was raised
 * for, the name the settings gate answered, and where it was placed. It holds no draft,
 * so there is nothing else to keep — the card that a press opens is built from exactly
 * these three fields, and from no fresh read of the page.
 */
interface FlagSession {
  readonly range: Range;
  readonly root: Node;
  readonly authorName: string;
  readonly boundaries: SelectionBoundaries;
}

/** The controller the page wiring talks to. */
export interface CreateCardController {
  /**
   * One capture attempt: settings gate, `contained own selection` silence, capture,
   * measurement, and the `note flag` mounted at the `card placement` (ruling `A207`).
   * It mounts **no** card: that is `openCard`'s work, reached by a press on the flag or
   * by the `make-note shortcut`.
   */
  capture(): Promise<void>;
  /**
   * Opens the card over the standing flag (ruling `A207`, task `t29-01`): the press on
   * the flag and the `make-note shortcut` (`A208`) both land here.
   *
   * It is a no-op when no flag stands — with nothing selected there is nothing to write a
   * note about, and the shortcut is a keyboard substitute for the **press**, not for the
   * selection. It re-reads no selection, re-measures nothing and calls no focus
   * (`A111`): the card it mounts stands over the boundaries and the anchor box `capture`
   * already resolved.
   */
  openCard(): void;
  /** Closes whichever widget stands — the card or the flag — and writes nothing. */
  close(): void;
  /** `true` while the **card** is open (the flag is not a card: it holds no draft). */
  isOpen(): boolean;
  /** `true` while the flag stands and no card does. */
  isFlagShown(): boolean;
  /**
   * Ruling `A32`: `true` when the selection of the standing widget has moved to other
   * boundary points. The same question is asked of the card and of the flag, because the
   * flag's lifetime is the card's: a selection that moved closes either one and writes
   * nothing. A collapsed or empty page selection answers `false`: an open card keeps its
   * text, because the user may be typing.
   */
  selectionMovedElsewhere(range: Range | null): boolean;
  /**
   * Ruling `A112` (task `t6-02`), narrowed by ruling `A209`: the printable keystroke
   * that enters a card **that already stands**. Moves the caret into the open card's note
   * field and records what the page held **before that keystroke**, so every close of this
   * card hands it back (`A105`). It is the card's only focus moment: `open` still calls
   * nothing (ruling `A111`), and no keystroke opens the card over a standing flag (`A209`).
   */
  takeCaretForTyping(): void;
}

/**
 * Creates the controller for one shadow host. The card wrapper and the card style
 * are created once per shadow root, so a second capture attempt finds the same two
 * elements and the page still holds exactly one element of the extension.
 */
export function createCreateCardController(
  doc: Document,
  overlay: OverlayHost,
  options: CreateCardOptions,
): CreateCardController {
  const wrapper = ensureCardWrapper(doc, overlay.root);
  const flagWrapper = ensureFlagWrapper(doc, overlay.root);
  const rangeFor = options.rangeFor ?? documentRangeForFragment(doc);
  const readSelection = options.readSelection ?? capturePageSelection;
  const viewport = options.viewport ?? defaultViewportOf(doc);

  let session: CardSession | null = null;
  /**
   * The flag that stands when no card does (ruling `A207`). It holds the selection the
   * card will be opened over, so a press re-reads nothing.
   */
  let flag: FlagSession | null = null;

  /**
   * The card's focus handover: opened by the typing keystroke of ruling `A112` and
   * restored by every close. One instance per controller, like the editor's, and this
   * module never calls `focus()` itself.
   */
  const focus = createFocusHandoff(doc, overlay);

  async function submit(comment: string): Promise<CreateNoteResult> {
    if (session === null) {
      return { ok: false, code: 'selection_lost' };
    }
    const result = await createNote({
      port: options.port,
      url: options.pageUrl(),
      root: session.root,
      range: session.range,
      comment,
      authorName: session.authorName,
      now: options.clock(),
      rng: options.rng,
      ...(options.pageTitle !== undefined ? { pageTitle: options.pageTitle() } : {}),
    });
    if (result.ok) {
      close();
      if (options.onCreated !== undefined) {
        options.onCreated(result.entry);
      }
    }
    return result;
  }

  /**
   * Opens the card over a captured selection (ruling `A30` for the placement, `A111` for
   * the absent focus call). Reached from exactly one place since `A207`: `openCard`, which
   * is the flag's press and the `make-note shortcut` behind it.
   */
  function open(
    selection: CapturedSelection,
    authorName: string,
    anchorBox: Box | null,
  ): void {
    session = {
      range: selection.range,
      root: selection.root,
      authorName,
      boundaries: selectionBoundaries(selection.range),
    };
    render(<CreateCard onSubmit={submit} onCancel={close} />, wrapper);
    setOverlayHostHidden(overlay, false);
    positionCard(anchorBox);
    // `A111` (task `t6-01` AC1): no focus call here. The page keeps the element it had
    // focused, because a focus moving into this `textarea` is what ends the page
    // selection this card was opened from. The reader gets the caret in by typing
    // (`A112`, `takeCaretForTyping`), which happens later and is a keystroke the reader
    // chose, not an intrusion at open.
  }

  /**
   * Raises the `note flag` (ruling `A207`, task `t29-01`): the widget a settled selection
   * shows instead of the card, at the placement the card itself would take.
   *
   * It is removed before it is mounted again, so a second capture can never leave two
   * flags in the shadow root; it holds the captured selection for `openCard` and nothing
   * else. No focus call runs here either — a flag the reader did not ask for must not move
   * the caret, and the flag holds nothing to type into (`A111`).
   *
   * `session` is asked here as an invariant, stated where a widget is made rather than only
   * at the door that opens one (`capture()`'s own early return). It is defence in depth and
   * **not** the thing any shipped path is stopped by: no shipped caller reaches `showFlag`
   * while a card stands (`capture()` returns early on `session !== null || flag !== null`,
   * and the only other caller is `capture()`'s own tail), so deleting this clause leaves
   * every suite green — the review of `t29-01` measured exactly that (its probe P12). The
   * rule it states is the spec's "one widget stands at a time".
   */
  function showFlag(
    selection: CapturedSelection,
    authorName: string,
    anchorBox: Box | null,
  ): void {
    if (session !== null) {
      return;
    }
    hideFlag();
    flag = {
      range: selection.range,
      root: selection.root,
      authorName,
      boundaries: selectionBoundaries(selection.range),
    };
    render(<NoteFlag onPress={openCard} />, flagWrapper);
    setOverlayHostHidden(overlay, false);
    positionFlag(anchorBox);
  }

  /** Removes the standing flag, without hiding the host (the card's `close` does that). */
  function hideFlag(): void {
    // The null-flag clause is kept while `openCard`'s redundant `|| session !== null` was
    // dropped (finding 9 of the attempt-3 review): `hideFlag` runs both as a close path and
    // as the first line of `showFlag`, so it is a genuine boundary check on a function two
    // callers reach, not a branch that can never decide — unlike `openCard`'s second clause,
    // which `hideFlag`'s own clearing of `flag` already answered.
    if (flag === null) {
      return;
    }
    flag = null;
    render(null, flagWrapper);
    flagWrapper.style.left = '';
    flagWrapper.style.top = '';
  }

  /**
   * The flag's press, and the `make-note shortcut` behind it (rulings `A207`, `A208`):
   * the card opens over **the same** captured session.
   *
   * One guard, and it is the no-op sentence of the spec: with no flag standing there is
   * nothing to open, and nothing at all happens (the command with no flag is a no-op).
   *
   * There is deliberately no second clause about a card already standing. A card that
   * stands means the flag is already gone (`hideFlag()` runs as the card mounts), so
   * `flag === null` answers that sequence on its own and an `|| session !== null` beside it
   * could never decide anything (measured: deleting it leaves every suite green, the same
   * reduction the review's probe P2 recorded). The sequence itself — `openCard` while a
   * card stands — is pinned by `tests/content-create-card-controller.spec.ts`, where the
   * two-clause counterfactual that does redden it is recorded in the case comment.
   *
   * The selection is not re-read at the press. The anchor box is measured again from the
   * fragments the capture kept, and it is never taken from the flag's own box, which is a
   * different and much smaller thing: the flag was placed against the selection's box, and
   * this is the same placement rule against the same anchor.
   */
  function openCard(): void {
    if (flag === null) {
      return;
    }
    const pending: FlagSession = flag;
    hideFlag();
    open(
      { range: pending.range, root: pending.root },
      pending.authorName,
      measuredBoxOf(pending),
    );
  }

  /**
   * The anchor box of a standing flag's selection, measured at the press.
   *
   * The capture already measured once, and that answer decided whether a widget appears at
   * all (`A64`). Here the same measurement decides **where** the card goes: a measurement
   * that throws, or a span that is gone from the page, answers "no box", which is the
   * viewport rule of `A65`. The card still opens, because the flag the reader pressed is
   * proof the span existed, and a reader who asked for the field is served before a corner
   * is made exact.
   */
  function measuredBoxOf(standing: FlagSession): Box | null {
    const span = captureFromPage({ range: standing.range, root: standing.root });
    if (span === null) {
      return null;
    }
    const measured = measureAnchorBox(span.fragments);
    return measured.ok ? measured.box : null;
  }

  /**
   * `A112` (task `t6-02`): the door is the keystroke. Guarded here as well as in
   * `card-events.ts` — a keystroke that finds no open card moves nothing — and the
   * reveal has already happened, because a field inside a hidden host takes no focus
   * (`t5-04` AC2). The `A209` narrowing lives at the wiring; this guard is what keeps it
   * safe: with no open card there is nothing to enter, whatever the keystroke was.
   */
  function takeCaretForTyping(): void {
    if (session === null) {
      return;
    }
    focus.open(wrapper);
  }

  function close(): void {
    // `A32` governs one lifetime for both widgets: a scroll, a selection that moved and a
    // press outside the host close whichever of the two stands, and write nothing.
    const hadSomething = session !== null || flag !== null;
    hideFlag();
    if (session === null) {
      if (hadSomething) {
        setOverlayHostHidden(overlay, true);
      }
      // A close of a flag restores nothing: the flag never took the caret, so the handover
      // was never opened and forcing one here would invent a focus move (`A111`).
      return;
    }
    session = null;
    render(null, wrapper);
    wrapper.style.left = '';
    wrapper.style.top = '';
    setOverlayHostHidden(overlay, true);
    // `A112` + the `focus restore` half of `A105`: after the unmount, and on **every**
    // close path. Only a card the reader typed into has a handover open at this point,
    // so for a card nobody typed into this call restores nothing and forces nothing —
    // the `A111` negative proof of task `t6-01` AC1 still holds, and a page element that
    // left the document is never substituted (`t5-04` AC4).
    focus.restore();
  }

  /**
   * Writes the placement of the card (ruling `A30`). The card's own box is measured
   * after the mount, because the stylesheet — not this module — decides its size.
   *
   * `null` anchor box means "this span has no box to place against": every fragment
   * of the selection measures zero area (a hidden subtree is in the stream by ruling
   * `A1`). The card is then placed by the viewport rule, not left at the corner of
   * the shadow host, which is inside the `card gutter` (ruling `A65`).
   */
  function positionCard(anchorBox: Box | null): void {
    const cardBox = boxOf(wrapper);
    const position =
      anchorBox === null
        ? placeCardInViewport(cardBox, viewport())
        : placeCard(anchorBox, cardBox, viewport());
    wrapper.style.left = `${String(position.left)}px`;
    wrapper.style.top = `${String(position.top)}px`;
  }

  /**
   * The flag's placement (ruling `A207`): **the same** `card placement` rule as the card,
   * against the same measured anchor box, so the flag and the card it opens cannot sit in
   * different places. Only the box being placed differs — the flag is 24 px where the card
   * is 300 wide — so a flag near the bottom of the window may sit above the selection where
   * the card would sit below it. That is the rule answering two different boxes, not a
   * second rule.
   */
  function positionFlag(anchorBox: Box | null): void {
    const flagBox = boxOf(flagWrapper);
    const position =
      anchorBox === null
        ? placeCardInViewport(flagBox, viewport())
        : placeCard(anchorBox, flagBox, viewport());
    flagWrapper.style.left = `${String(position.left)}px`;
    flagWrapper.style.top = `${String(position.top)}px`;
  }

  /**
   * The box the card will be placed against.
   *
   * Two different answers, and they must not collapse into one:
   * - `{ ok: false }` — the measurement **threw**. `setStart` / `setEnd` reject
   *   exactly when the page shrank the text node under the fragment list during the
   *   settle delay, and this is the only place that knows what to do about it: the
   *   card closes (ruling `A64`). The measurement runs before `open` mounts anything,
   *   so a failed measurement leaves no mounted card without coordinates, the host
   *   stays hidden, and no write is attempted; the next settled selection is a fresh
   *   capture.
   * - `{ ok: true, box: null }` — the span is fine but has **no box**: every fragment
   *   measures zero area, and the card is placed by the viewport rule (`A65`).
   */
  function measureAnchorBox(fragments: readonly TextFragment[]): AnchorMeasurement {
    try {
      return { ok: true, box: placementFragmentBox(fragments, rangeFor) };
    } catch {
      return { ok: false };
    }
  }

  /**
   * Reads the selected span out of the page at the open moment (Flow 1 step 2).
   *
   * Guarded at the call site (task `t3-05` AC1, ruling `A75`): the text node the
   * selection sits in may leave the document during the `await` of the author gate
   * above, and a real engine then **throws** `InvalidAccessError` from
   * `Range.intersectsNode` rather than answering `false`. `card-events.ts` runs `void
   * controller.capture()`, so a rejection leaving this function is an unhandled
   * rejection on a page that has no idea the extension exists. Flow 1's answer to "no
   * usable span" is no card at all, so a throw answers the same way as a `null`.
   */
  function captureFromPage(selection: CapturedSelection): CapturedSpan | null {
    try {
      return captureSpan(buildTextStream(selection.root), selection.range);
    } catch {
      return null;
    }
  }

  /**
   * One capture attempt: settings gate, the `contained own selection` silence, capture,
   * measurement, and the `note flag` (ruling `A207`). The card is **not** mounted here —
   * that is `openCard`, reached by a press on the flag or by the `make-note shortcut`.
   */
  async function capture(): Promise<void> {
    if (session !== null || flag !== null) {
      return;
    }
    const selection = readSelection(doc, overlay.host);
    if (selection === null) {
      return;
    }
    const authorName = await currentAuthorName(options.port);
    if (authorName === null) {
      return;
    }
    if (isContainedOwnSelection(options.paintedEntries(), selection.range, authorName)) {
      // `A103`: the page already says everything this selection would say — the note is
      // painted there and its `tooltip` answers a pointer inside it. Flow 1 of the spec is
      // explicit that this silence covers the flag too: **no widget at all**, and no editor
      // either, because a selection is not the click that opens one (ruling `A96`).
      return;
    }
    const span = captureFromPage(selection);
    if (span === null) {
      return;
    }
    const measured = measureAnchorBox(span.fragments);
    if (!measured.ok) {
      // `A64`: no coordinates, so no widget. Nothing was mounted and nothing is written.
      return;
    }
    showFlag(selection, authorName, measured.box);
  }

  /**
   * The `A32` question, asked of whichever widget stands: the flag holds the same
   * boundaries the card would, so a selection that moved closes the flag exactly as it
   * closes the card — and writes nothing either way.
   */
  function selectionMovedElsewhere(range: Range | null): boolean {
    const standing = session ?? flag;
    if (standing === null || range === null) {
      return false;
    }
    return !sameSelectionBoundaries(standing.boundaries, selectionBoundaries(range));
  }

  return {
    capture,
    openCard,
    close,
    isOpen: (): boolean => session !== null,
    isFlagShown: (): boolean => flag !== null,
    selectionMovedElsewhere,
    takeCaretForTyping,
  };
}

/** The one card wrapper element inside a shadow root. */
function ensureCardWrapper(doc: Document, root: ShadowRoot): HTMLElement {
  return ensureWrapper(doc, root, CARD_ROOT_CLASS);
}

/** The one flag wrapper element inside a shadow root (ruling `A207`). */
function ensureFlagWrapper(doc: Document, root: ShadowRoot): HTMLElement {
  return ensureWrapper(doc, root, FLAG_ROOT_CLASS);
}

/**
 * One positioned wrapper per widget class. Every wrapper carries
 * `WIDGET_ROOT_CLASS` — the class the stylesheet is written against — plus its own
 * identity class, so a controller finds its own element and a test counts one widget at a
 * time (`card-style.ts`).
 */
function ensureWrapper(doc: Document, root: ShadowRoot, identityClass: string): HTMLElement {
  const existing = root.querySelector(`.${identityClass}`);
  if (existing instanceof HTMLElement) {
    ensureCardStyle(doc, root);
    return existing;
  }
  ensureCardStyle(doc, root);
  const wrapper = doc.createElement('div');
  wrapper.className = `${WIDGET_ROOT_CLASS} ${identityClass}`;
  root.append(wrapper);
  return wrapper;
}

/** The outcome of one measurement attempt (`A64` versus `A65`). */
type AnchorMeasurement = { ok: true; box: Box | null } | { ok: false };

/** The box of an element in viewport coordinates. */
function boxOf(element: HTMLElement): Box {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/** The viewport of this document, without reaching for a global. */
function defaultViewportOf(doc: Document): () => Viewport {
  return (): Viewport => {
    const box = doc.documentElement;
    return {
      width: box === null ? 0 : box.clientWidth,
      height: box === null ? 0 : box.clientHeight,
    };
  };
}
