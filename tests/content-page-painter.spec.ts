// @vitest-environment jsdom
/**
 * The load-time paint pass in situ: a stored page in, painted names out (task `t3-02`
 * AC1, AC2, AC5; rulings `A29`, `A38`, `A39`, `A40`, `A66`, `A68`, `A70`).
 *
 * The page side is faked in exactly one place — the `PaintSurface`, because jsdom has
 * no CSS Highlight API — and everything else is the shipped path: the entries come
 * from the hand-written `MemoryStoragePort` through core `loadEntries`, the anchors
 * are resolved by core against a stream of the real jsdom tree, the measurement goes
 * through the same box-only seam the create card uses, and the paint rules are written
 * by the real owner of `paint-style.ts`.
 *
 * Pinned behaviour:
 * - AC1: one stored visible entry becomes one named highlight of the whole span, and
 *   a hidden or unresolvable entry becomes none (rulings `A40`, `A24`);
 * - AC2: the page DOM is byte-identical after a pass. The paint path adds no element,
 *   no attribute and no text node, and it does not even create the overlay host — the
 *   stylesheet it needs is an adopted one, not a `<style>` (ruling `A41`);
 * - AC5: a second pass over an unchanged page registers each name once again and keeps
 *   exactly one set of ranges per entry, and a pass over a changed page removes the
 *   name it no longer needs (ruling `A39`). The removal stops at the extension's own
 *   prefix: `CSS.highlights` is document-global, so a page script's names survive;
 * - `A66`: one entry the page will not measure loses its own highlight, keeps the
 *   others, and the pass still performs no storage write;
 * - `A68`: closing the create card hides the shadow host and changes nothing about the
 *   painted text. Card visibility and paint visibility are separate decisions, and the
 *   pass is the only owner of the map. The card in that test is opened through an
 *   injected box seam, because a headless DOM gives a real `Range` no layout at all:
 *   without the seam the measurement throws, ruling `A64` answers with no card, and
 *   the property would be asserted over a card that never opened;
 * - a core read that could not read the page (`storage_unavailable` on the index) is
 *   answered with an empty pass and a teardown: the highlights of the previous pass do
 *   not survive as data older than this pass;
 * - `pageKeyOfPass()` answers `null` **before any pass** and **after a pass that ended
 *   early** (no address, a core read that threw — `page-painter.ts:196,208`), which is
 *   what the two watches of `src/content/refresh/` read per change, and it keeps the key
 *   of a pass that did resolve this page but reported a read it would not paint from. The
 *   consequence for the watch is pinned end-to-end in
 *   `tests/content-cross-tab-refresh.spec.ts`;
 * - `t5-02` (rulings `A94`, `A102`): the rule count stays one per painted entry on a page
 *   of six authors, the declarations of a rule come from the author's palette slot, a
 *   repaint keeps the colour of the entry that stayed and drops the rule of the one that
 *   went, and two `foreign entry` ranges that overlap the reader's own are **both**
 *   registered — the paint pass owns no `overlap` answer of its own.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { buildAnchor } from '../src/core/anchor-build';
import { codePointLength } from '../src/core/entry-rules';
import type { EntryAnchor } from '../src/core/entry';
import { loadEntries } from '../src/core/entry-store-read';
import { PAGE_INDEX_KEY, SETTINGS_KEY, entryStorageKey } from '../src/core/storage-keys';
import { pageKeyFromUrl } from '../src/core/page-key';
import { codePointOffsetAt } from '../src/core/text-normalize';
import { saveSettings } from '../src/core/settings-store';
import { buildTextStream } from '../src/content/anchor/text-stream';
import type { Box, RangeForFragment } from '../src/content/capture/fragment-rect';
import { OVERLAY_HOST_ID, ensureOverlayHost } from '../src/content/overlay/host';
import { createCreateCardController } from '../src/content/overlay/create-card-controller';
import { FLAG_BUTTON_CLASS } from '../src/content/overlay/card-style';
import { paintStyleOwnerOf } from '../src/content/paint/paint-style';
import { createPagePainter } from '../src/content/paint/page-painter';
import type { PagePainter } from '../src/content/paint/page-painter';
import type { PaintedFragment } from '../src/content/paint/paint-plan';
import { paintDeclarationsOfSlot, paintSlotOf } from '../src/content/paint/paint-palette';
import type { PaintSurface } from '../src/content/paint/paint-surface';
import type { Entry } from '../src/core/entry';
import {
  MemoryStoragePort,
  indexValue,
  slotValue,
  storedEntry,
} from './support/memory-storage-port';

const PAGE_URL = 'https://example.test/article';
const PAGE_KEY = pageKeyFromUrl(PAGE_URL) ?? '';
const AUTHOR = 'reader-one';
const BOX_A: Box = { left: 10, top: 40, width: 120, height: 18 };
const BOX_B: Box = { left: 10, top: 80, width: 100, height: 18 };
/** A lone surrogate code unit: the one page-key shape `slotKeyFor` refuses. */
const LONE_SURROGATE = '\ud800';

const ARTICLE = [
  '<article id="art">',
  '  <p id="p1">The quick brown fox jumps over the lazy dog.</p>',
  '  <p id="p2">Second paragraph of the article.</p>',
  '</article>',
].join('\n');

/** Records what the pass asked the page to paint, in call order. */
class RecordingSurface implements PaintSurface {
  /** Every `paint` call in order, so a repeat is visible. */
  readonly writes: string[] = [];
  /** Every `clear` call in order. */
  readonly clears: string[] = [];
  private readonly held = new Map<string, readonly PaintedFragment[]>();

  paint(name: string, fragments: readonly PaintedFragment[]): void {
    this.writes.push(name);
    this.held.set(name, fragments);
  }

  clear(name: string): void {
    this.clears.push(name);
    this.held.delete(name);
  }

  heldNames(): readonly string[] {
    return [...this.held.keys()];
  }

  /** A name another script owns, held in the same document-global map. */
  seedForeign(name: string): void {
    this.held.set(name, []);
  }

  fragmentCountOf(name: string): number {
    return this.held.get(name)?.length ?? -1;
  }
}

function textOf(id: string): Text {
  const element = document.getElementById(id);
  if (element === null || element.firstChild === null) {
    throw new Error(`fixture element ${id} is missing`);
  }
  return element.firstChild as Text;
}

/** An anchor built from the live page, the way the capture site builds one. */
function storedAnchorOf(needle: string, fragments = 1): EntryAnchor {
  const stream = buildTextStream(document.body);
  const utf16At = stream.text.indexOf(needle);
  if (utf16At < 0) {
    throw new Error('fixture needle is not in the stream');
  }
  const start = codePointOffsetAt(stream.text, utf16At);
  const anchor = buildAnchor(stream.text, start, start + codePointLength(needle), { fragments });
  if (anchor === null) {
    throw new Error('fixture anchor could not be built');
  }
  return anchor;
}

function seedPage(port: MemoryStoragePort, records: readonly Record<string, unknown>[]): void {
  port.seed(entryStorageKey(PAGE_KEY), slotValue(records));
  port.seed(PAGE_INDEX_KEY, indexValue([PAGE_KEY]));
}

function recordFor(
  id: string,
  needle: string,
  overrides: Record<string, unknown> = {},
  fragments = 1,
): Record<string, unknown> {
  // `fragments` is the anchor's `fragmentCount`: a span that crosses a block
  // boundary is located as two `text fragment`s and must be stored as one.
  return storedEntry({
    id,
    text: needle,
    anchor: storedAnchorOf(needle, fragments),
    ...overrides,
  });
}

/** The box seam of the pass: a box per fragment in call order. */
function seam(boxes: readonly Box[] = [BOX_A, BOX_B]): {
  rangeFor: RangeForFragment;
  answers: Box[];
} {
  const answers: Box[] = [];
  const rangeFor: RangeForFragment = () => {
    const box = boxes[answers.length % boxes.length] ?? BOX_A;
    answers.push(box);
    return { getBoundingClientRect: () => box };
  };
  return { rangeFor, answers };
}

/** A seam that refuses the fragment of one node, as a shrunken text node does. */
function refusingSeam(badNode: Text, boxes: readonly Box[] = [BOX_B]): RangeForFragment {
  const inner = seam(boxes);
  return (node, start, end) => {
    if (node === badNode) {
      throw new DOMException('The offset is out of the range.', 'IndexSizeError');
    }
    return inner.rangeFor(node, start, end);
  };
}

function needPainter(
  surface: PaintSurface,
  rangeFor: RangeForFragment,
  storage: MemoryStoragePort,
): PagePainter {
  return createPagePainter(document, {
    port: storage,
    url: () => PAGE_URL,
    surface,
    style: paintStyleOwnerOf(document),
    rangeFor,
  });
}

function styleRules(): readonly string[] {
  const owner = paintStyleOwnerOf(document);
  if (owner === null) {
    throw new Error('fixture document has no constructed stylesheets');
  }
  return owner.ruleTexts();
}

function portWrites(port: MemoryStoragePort): string[] {
  return port.calls.filter((call) => call.op !== 'get').map((call) => call.op);
}

let port: MemoryStoragePort;

beforeEach(async () => {
  document.body.innerHTML = ARTICLE;
  // The paint style owner is cached per document, so every test starts from the same
  // empty sheet: `styleRules()` then reports what this test's pass wrote.
  paintStyleOwnerOf(document)?.clear();
  port = new MemoryStoragePort();
  await saveSettings(port, { name: AUTHOR });
  port.calls.length = 0;
});

describe('a page of stored entries reaches the page (AC1, A70)', () => {
  it('paints one named highlight per visible resolvable entry', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'Second paragraph'),
      recordFor('c3d4e5f6a1b2', 'lazy dog', { visible: false }),
    ]);
    const surface = new RecordingSurface();
    const boxes = seam([BOX_A, BOX_B]);
    const painter = needPainter(surface, boxes.rangeFor, port);

    const outcome = await painter.refresh();

    expect(outcome.pageKey).toBe(PAGE_KEY);
    expect(surface.writes).toEqual([
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
    ]);
    expect(surface.heldNames()).toEqual([
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
    ]);
    expect(outcome.skipped).toEqual([{ entryId: 'c3d4e5f6a1b2', reason: 'hidden' }]);
    expect(outcome.painted.map((entry) => entry.entry.id)).toEqual([
      'a1b2c3d4e5f6',
      'b2c3d4e5f6a1',
    ]);
    // A40: the hidden entry is absent, not dimmed: one rule per painted entry.
    expect(styleRules()).toHaveLength(2);
  });

  it('paints every fragment of a span that wraps, and keeps them under one name (A36)', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'dog. Second', {}, 2)]);
    const surface = new RecordingSurface();
    const boxes = seam([BOX_A, BOX_B]);
    const painter = needPainter(surface, boxes.rangeFor, port);

    await painter.refresh();

    expect(surface.fragmentCountOf('inlinenotes-a1b2c3d4e5f6')).toBe(2);
    expect(boxes.answers).toHaveLength(2);
  });

  it('reports an entry whose text the page lost, and keeps it stored (A24, A40)', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'Second paragraph')]);
    const paragraph = document.getElementById('p2');
    if (paragraph !== null) {
      paragraph.remove();
    }
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    const outcome = await painter.refresh();

    expect(surface.heldNames()).toEqual([]);
    expect(outcome.skipped).toEqual([{ entryId: 'a1b2c3d4e5f6', reason: 'anchor_not_found' }]);
    const stored = await loadEntries(port, PAGE_URL);
    expect(stored.entries.map((entry: Entry) => entry.id)).toEqual(['a1b2c3d4e5f6']);
  });

  it('reads the author name once per pass, for the ownership header', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();

    expect(painter.authorNameOfPass()).toBe(AUTHOR);
    const settingsReads = port.calls.filter(
      (call) => call.op === 'get' && call.keys.includes(SETTINGS_KEY),
    );
    expect(settingsReads).toHaveLength(1);
  });

  it('answers a page with no name set as painted, with the header falling back', async () => {
    const anonymous = new MemoryStoragePort();
    seedPage(anonymous, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = createPagePainter(document, {
      port: anonymous,
      url: () => PAGE_URL,
      surface,
      style: paintStyleOwnerOf(document),
      rangeFor: seam().rangeFor,
    });

    const outcome = await painter.refresh();

    expect(painter.authorNameOfPass()).toBeNull();
    expect(surface.heldNames()).toEqual(['inlinenotes-a1b2c3d4e5f6']);
    expect(outcome.painted).toHaveLength(1);
  });
});

describe('the second pass of one page (AC5, A39)', () => {
  it('registers each name again and keeps one set of ranges per entry', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'Second paragraph'),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();
    await painter.refresh();
    await painter.refresh();

    expect(surface.heldNames()).toEqual([
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
    ]);
    // Each pass writes each name once: the highlight object of a name is replaced,
    // never appended to, so a range cannot appear twice.
    expect(surface.writes).toHaveLength(6);
    expect(surface.fragmentCountOf('inlinenotes-a1b2c3d4e5f6')).toBe(1);
    expect(styleRules()).toHaveLength(2);
  });

  it('drops the name of an entry that went hidden and keeps the rest', async () => {
    const hiddenRecord = recordFor('b2c3d4e5f6a1', 'Second paragraph', { visible: false });
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown'), recordFor('b2c3d4e5f6a1', 'Second paragraph')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();
    expect(surface.heldNames()).toHaveLength(2);

    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown'), hiddenRecord]);
    const outcome = await painter.refresh();

    expect(surface.heldNames()).toEqual(['inlinenotes-a1b2c3d4e5f6']);
    expect(surface.clears).toEqual(['inlinenotes-b2c3d4e5f6a1']);
    expect(outcome.skipped).toEqual([{ entryId: 'b2c3d4e5f6a1', reason: 'hidden' }]);
    expect(styleRules()).toHaveLength(1);
  });

  it('removes only the names of this extension, never a page script name (A39)', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    surface.seedForeign('author-highlight');
    surface.seedForeign('inlinenotes-not-an-entry-name-but-ours');
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();
    painter.clearPaint();

    expect(surface.heldNames()).toEqual(['author-highlight']);
    expect(styleRules()).toEqual([]);
  });

  it('clearPaint removes every paint name and every rule of the sheet (A39)', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();
    expect(styleRules()).toHaveLength(1);

    painter.clearPaint();

    expect(surface.heldNames()).toEqual([]);
    expect(painter.paintedEntries()).toEqual([]);
    expect(styleRules()).toEqual([]);
  });

  it('re-resolves the page on the next pass instead of trusting its last boxes (A29)', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();
    expect(surface.heldNames()).toEqual(['inlinenotes-a1b2c3d4e5f6']);

    const paragraph = document.getElementById('p1');
    if (paragraph !== null) {
      paragraph.textContent = 'Nothing of the old sentence survives here.';
    }

    const outcome = await painter.refresh();

    expect(surface.heldNames()).toEqual([]);
    expect(outcome.skipped).toEqual([{ entryId: 'a1b2c3d4e5f6', reason: 'anchor_not_found' }]);
  });
});

describe('one bad entry does not dim the page (A66)', () => {
  it('loses the highlight of the entry the page will not measure, and nothing else', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'Second paragraph'),
    ]);
    const surface = new RecordingSurface();
    const healthy = seam([BOX_B]);
    const painter = needPainter(surface, healthy.rangeFor, port);
    await painter.refresh();
    expect(surface.heldNames()).toHaveLength(2);

    const broken = refusingSeam(textOf('p1'), [BOX_B]);
    const brokenPainter = createPagePainter(document, {
      port,
      url: () => PAGE_URL,
      surface,
      style: paintStyleOwnerOf(document),
      rangeFor: broken,
    });
    const outcome = await brokenPainter.refresh();

    expect(outcome.skipped).toEqual([{ entryId: 'a1b2c3d4e5f6', reason: 'measurement_failed' }]);
    expect(surface.heldNames()).toEqual(['inlinenotes-b2c3d4e5f6a1']);
    expect(surface.clears).toEqual(['inlinenotes-a1b2c3d4e5f6']);
    expect(styleRules()).toHaveLength(1);
  });

  it('touches no storage while it decides what to paint', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'Second paragraph'),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, refusingSeam(textOf('p1')), port);
    const before = port.snapshot();

    await painter.refresh();
    await painter.refresh();

    expect(portWrites(port)).toEqual([]);
    expect(port.snapshot()).toEqual(before);
  });

  it('paints nothing when the store cannot be read, and reports the code', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);
    await painter.refresh();
    expect(surface.heldNames()).toHaveLength(1);

    // The port answers "the storage area is unreachable"; core turns any port
    // failure into the load code `storage_unavailable`.
    port.failNextRead('unavailable');
    const outcome = await painter.refresh();

    expect(outcome.readCodes).toContain('storage_unavailable');
    expect(outcome.painted).toEqual([]);
    expect(surface.heldNames()).toEqual([]);
    expect(portWrites(port)).toEqual([]);
  });
});

describe('the page DOM stays the page (AC2, A41)', () => {
  it('leaves the document element byte-identical and adds no host', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'dog. Second', {}, 2),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);
    const before = document.documentElement.outerHTML;

    await painter.refresh();

    expect(document.documentElement.outerHTML).toBe(before);
    expect(document.getElementById(OVERLAY_HOST_ID)).toBeNull();
    expect(document.querySelector('style')).toBeNull();
    expect(surface.heldNames()).toHaveLength(2);
  });
});

describe('a browser without the Highlight API (A38)', () => {
  it('paints nothing, throws nothing and writes no rule', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const painter = createPagePainter(document, { port, url: () => PAGE_URL, rangeFor: seam().rangeFor });

    const outcome = await painter.refresh();

    expect(outcome.painted).toEqual([]);
    expect(painter.paintedEntries()).toEqual([]);
    expect(styleRules()).toEqual([]);
  });
});

/** The press on the `note flag` (ruling `A207`): the only way into a create card. */
function pressFlag(overlay: { readonly root: ShadowRoot }): void {
  const flag = overlay.root.querySelector(`.${FLAG_BUTTON_CLASS}`);
  if (flag === null) {
    throw new Error('expected the note flag inside the shadow root');
  }
  flag.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
}

describe('the card and the paint do not own each other (A68)', () => {
  it('keeps every highlight when the create card opens and closes', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);
    await painter.refresh();
    const names = surface.heldNames();

    const overlay = ensureOverlayHost();
    if (overlay === null) {
      throw new Error('jsdom is the top frame, so the host must exist');
    }
    // The selection is deliberately **not** the painted entry's own words: since ruling
    // `A103` a selection wholly inside the reader's own painted entry opens no card at
    // all, and this case needs a card that really opens and really closes.
    const range = document.createRange();
    range.setStart(textOf('p1'), 16);
    range.setEnd(textOf('p1'), 25);
    const controller = createCreateCardController(document, overlay, {
      port,
      pageUrl: () => PAGE_URL,
      clock: () => '2026-01-02T03:04:05.006Z',
      rng: () => 0.5,
      readSelection: () => ({ range, root: document.body }),
      // The paint pass of this fixture really ran, so the card is given that pass's own
      // answer to the `contained own selection` question rather than an empty list.
      paintedEntries: painter.paintedEntries,
      // Task `t3-02`: the selection and the document are real, but a headless test DOM
      // reports no layout for a `Range`, so the shipped measurement seam throws and
      // ruling `A64` correctly opens no card. The box seam is injected so this fixture
      // really opens and closes a card, which is what `A68` is about: a card close
      // hides the host and must leave every paint name standing.
      rangeFor: seam([BOX_A]).rangeFor,
    });

    // `A207`: the capture raises the flag, which already shows the overlay host; the press
    // on it is what mounts the card. Both moments must leave the paint untouched.
    await controller.capture();
    expect(controller.isFlagShown()).toBe(true);
    pressFlag(overlay);
    expect(controller.isOpen()).toBe(true);
    controller.close();
    expect(controller.isOpen()).toBe(false);
    expect(overlay.host.hidden).toBe(true);

    expect(surface.heldNames()).toEqual(names);
    expect(surface.clears).toEqual([]);
    expect(painter.paintedEntries()).toHaveLength(1);
  });
});

describe('the page key of the last pass (`pageKeyOfPass`, t4-03 review remark 4)', () => {
  it('answers null before any pass has run, having read nothing', () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const painter = needPainter(new RecordingSurface(), seam().rangeFor, port);

    expect(painter.pageKeyOfPass()).toBeNull();
    // Not one storage read: the answer is the state of the pass, not a guess from the
    // address seam.
    expect(port.calls).toHaveLength(0);
  });

  it('answers null after a pass that could not read the page address', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const painter = createPagePainter(document, {
      port,
      url: (): string => {
        throw new Error('injected: the page address could not be read');
      },
      surface: new RecordingSurface(),
      style: paintStyleOwnerOf(document),
      rangeFor: seam().rangeFor,
    });

    const outcome = await painter.refresh();

    expect(outcome.readCodes).toEqual(['url_unparsable']);
    expect(painter.pageKeyOfPass()).toBeNull();
  });

  it('forgets the page key it had after a pass whose core read threw', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    const painter = needPainter(new RecordingSurface(), seam().rangeFor, port);
    await painter.refresh();
    expect(painter.pageKeyOfPass()).toBe(PAGE_KEY);

    // The reachable throw of the read stage: the index lists a page key whose slot key
    // the encoder refuses (`slot-key.ts` -> a lone surrogate reaches `escapeCodePoint`),
    // so core answers by throwing and this pass has no page state at all. A port that
    // merely *fails* a read is not this case: core turns it into the
    // `storage_unavailable` code, which is the state the next test pins.
    port.seed(PAGE_INDEX_KEY, { version: 1, pageKeys: [`${PAGE_KEY}?x=${LONE_SURROGATE}`] });
    const outcome = await painter.refresh();

    expect(outcome.pageKey).toBeNull();
    expect(outcome.readCodes).toEqual(['storage_unavailable']);
    // A reset, not only an initial value: a watch must not keep following the slot of a
    // page this document no longer has a read of.
    expect(painter.pageKeyOfPass()).toBeNull();
    // The pass that could not read the page still wrote nothing to it.
    const stored = port.snapshot()[entryStorageKey(PAGE_KEY)] as { entries: unknown[] };
    expect(stored.entries).toHaveLength(1);
  });

  it('keeps the key of a pass that resolved this page but reported a read it will not paint from', async () => {
    seedPage(port, [recordFor('a1b2c3d4e5f6', 'quick brown')]);
    // A stored index the decoder refuses: core still resolved which page this document
    // is, so the slot of that page is the slot the watches must keep following. This is
    // the boundary of the two `null` answers above, and it is the answer the pass
    // itself reports in `outcome.pageKey`.
    port.seed(PAGE_INDEX_KEY, { version: 1, pageKeys: 'not-an-array' });
    const painter = needPainter(new RecordingSurface(), seam().rangeFor, port);

    const outcome = await painter.refresh();

    expect(outcome.readCodes).toEqual(['index_malformed']);
    expect(outcome.pageKey).toBe(PAGE_KEY);
    expect(painter.pageKeyOfPass()).toBe(PAGE_KEY);
  });
});

describe('the colour of a highlight follows its author (t5-02 AC1, AC5, AC7, AC8; A94, A102)', () => {
  /** The `paint name` one written rule paints. */
  function ruleNameOf(ruleText: string): string {
    return /::highlight\(([^)]+)\)/.exec(ruleText)?.[1] ?? '';
  }

  /** The declaration block of one written rule, selector removed. */
  function ruleBodyOf(ruleText: string): string {
    return ruleText.slice(ruleText.indexOf('{'));
  }

  /** The background declaration the palette gives one author. */
  function backgroundOf(authorName: string): string {
    return paintDeclarationsOfSlot(paintSlotOf(authorName))[0];
  }

  it('keeps one rule per painted entry on a page of six authors, and adds none for the palette (AC5)', async () => {
    // Six authors chosen to occupy all six slots, so the sheet shows six hues at once.
    // The count is the criterion: a rule set grouped by slot would answer 6 for six slots
    // and 1 for one author, and the teardown of `A39` would stop working.
    const authors = ['reader', 'reader-four', 'ann', 'reader-one', 'Я', 'Вася'];
    const needles = ['quick', 'brown', 'fox', 'jumps', 'lazy dog', 'Second paragraph'];
    const ids = [
      'a1b2c3d4e5f6',
      'b2c3d4e5f6a1',
      'c3d4e5f6a1b2',
      'd4e5f6a1b2c3',
      'e5f6a1b2c3d4',
      'f6a1b2c3d4e5',
    ];
    seedPage(
      port,
      authors.map((authorName, index) =>
        recordFor(ids[index] ?? '', needles[index] ?? 'quick', { authorName }),
      ),
    );
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    const outcome = await painter.refresh();

    expect(outcome.painted).toHaveLength(6);
    expect(outcome.skipped).toEqual([]);
    // `A196`: the registry paints a later registration on top, so the plan answers
    // the current author's entry first (`reader-one` -> `d4e5f6a1b2c3`) and every
    // other author's entry after, in the store's order — a foreign note is always
    // over an own one where the ranges overlap.
    expect(surface.writes).toEqual([
      'inlinenotes-d4e5f6a1b2c3',
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
      'inlinenotes-c3d4e5f6a1b2',
      'inlinenotes-e5f6a1b2c3d4',
      'inlinenotes-f6a1b2c3d4e5',
    ]);

    const rules = styleRules();
    expect(rules).toHaveLength(6);
    expect(rules.map(ruleNameOf)).toEqual(surface.writes);
    // Six distinct authors on six distinct slots answer six distinct bodies: the palette
    // is the only source, and it is not walked to make extra rules.
    expect(new Set(rules.map(ruleBodyOf)).size).toBe(6);
    // The slot-0 author keeps the frame that shipped before ruling `A94`, character for
    // character, so a one-author page can look unchanged after this task. `A196`
    // moved the registration order (the current author first), so the slot-0 rule is
    // found by name, not by position.
    const slotZero = rules.find((rule) => ruleNameOf(rule) === 'inlinenotes-a1b2c3d4e5f6');
    expect(slotZero).toBeDefined();
    expect(slotZero).toContain('background-color: rgba(122, 162, 247, 0.26);');
    expect(slotZero).toContain('text-decoration: underline solid rgba(31, 111, 235, 0.7);');
  });

  it('paints two entries of one author with the same declarations (AC1)', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown'),
      recordFor('b2c3d4e5f6a1', 'Second paragraph'),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();

    const rules = styleRules();
    expect(rules).toHaveLength(2);
    expect(rules[0]).not.toBe(rules[1]);
    expect(ruleBodyOf(rules[0])).toBe(ruleBodyOf(rules[1]));
    expect(rules[0]).toContain(backgroundOf(AUTHOR));
  });

  it('registers both ranges of two authors on the same words, and colours them apart (AC8)', async () => {
    // The `overlap` refusal is core's and answers at the write (`A93`, `A100`); the paint
    // pass has no rejection of its own, so both names reach `CSS.highlights` and the
    // blend the Highlight API produces is the answer the spec accepts (`A94`).
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown', { authorName: AUTHOR }),
      recordFor('b2c3d4e5f6a1', 'quick brown', { authorName: 'ann' }),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    const outcome = await painter.refresh();

    expect(outcome.skipped).toEqual([]);
    expect(surface.writes).toEqual([
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
    ]);
    expect(surface.fragmentCountOf('inlinenotes-a1b2c3d4e5f6')).toBe(1);
    expect(surface.fragmentCountOf('inlinenotes-b2c3d4e5f6a1')).toBe(1);

    const rules = styleRules();
    expect(rules).toHaveLength(2);
    expect(rules[0]).toContain(backgroundOf(AUTHOR));
    expect(rules[1]).toContain(backgroundOf('ann'));
    expect(ruleBodyOf(rules[0])).not.toBe(ruleBodyOf(rules[1]));
  });

  it('paints two authors that share a slot alike, and keeps their names apart (AC2, A94)', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown', { authorName: 'reader-one' }),
      recordFor('b2c3d4e5f6a1', 'Second paragraph', { authorName: 'reader-two' }),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);

    await painter.refresh();

    const rules = styleRules();
    expect(rules).toHaveLength(2);
    expect(rules.map(ruleNameOf)).toEqual([
      'inlinenotes-a1b2c3d4e5f6',
      'inlinenotes-b2c3d4e5f6a1',
    ]);
    // The accepted collision, on the page: one colour, two names, two entries, and the
    // per-entry teardown still addresses each of them alone.
    expect(ruleBodyOf(rules[0])).toBe(ruleBodyOf(rules[1]));
    // And no marker of ownership reaches the page: the reader's own entry occupies the
    // same slot as this foreign one and is drawn exactly alike, and no author name appears
    // in the sheet at all (ruling `A94`).
    expect(rules[0]).not.toContain(AUTHOR);
    expect(rules[1]).not.toContain('reader-two');
  });

  it('keeps the colour of the entry that stayed and drops the rule of the one that went (AC7, A39)', async () => {
    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown', { authorName: AUTHOR }),
      recordFor('b2c3d4e5f6a1', 'Second paragraph', { authorName: 'ann' }),
    ]);
    const surface = new RecordingSurface();
    const painter = needPainter(surface, seam().rangeFor, port);
    await painter.refresh();
    expect(styleRules()).toHaveLength(2);

    seedPage(port, [
      recordFor('a1b2c3d4e5f6', 'quick brown', { authorName: AUTHOR }),
      recordFor('b2c3d4e5f6a1', 'Second paragraph', { authorName: 'ann', visible: false }),
    ]);
    const outcome = await painter.refresh();

    expect(outcome.skipped).toEqual([{ entryId: 'b2c3d4e5f6a1', reason: 'hidden' }]);
    const rules = styleRules();
    expect(rules).toHaveLength(1);
    expect(ruleNameOf(rules[0])).toBe('inlinenotes-a1b2c3d4e5f6');
    expect(rules[0]).toContain(backgroundOf(AUTHOR));

    // The sheet is reset by the same teardown that removes the names (`A39`): a pass with
    // nothing to paint leaves no rule behind in any slot.
    painter.clearPaint();
    expect(styleRules()).toEqual([]);
  });
});
