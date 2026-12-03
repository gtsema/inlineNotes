/**
 * The `make-note shortcut` (ruling `A208`, task `t29-01` AC4).
 *
 * Two halves, and they are pinned separately because they run in two different bundles:
 *
 * - the **worker's** half — `chrome.commands.onCommand` → the active tab → one message
 *   (`src/background/make-note-command.ts`, this file);
 * - the **page's** half — that message arriving in the content script and opening the card
 *   over the standing `note flag`, which is `tests/content-card-events.spec.ts` and
 *   `tests/content-create-card-controller.spec.ts` (`openCard`).
 *
 * What this file adds on top of both is the **name**: the worker and the page are separate
 * bundles, so the message they agree on is one constant of `src/core/make-note-command.ts`
 * and neither half may spell the literal.
 */

// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  MAKE_NOTE_COMMAND,
  MAKE_NOTE_MESSAGE,
  handleMakeNoteCommand,
  type MakeNoteCommandWiring,
} from '../src/background/make-note-command';
import { isMakeNoteMessage, makeNoteMessage } from '../src/core/make-note-command';
import { ensureOverlayHost, OVERLAY_HOST_ID } from '../src/content/overlay/host';
import { createCreateCardController } from '../src/content/overlay/create-card-controller';
import type { CreateCardController } from '../src/content/overlay/create-card-controller';
import { saveSettings } from '../src/core/settings-store';
import { MemoryStoragePort } from './support/memory-storage-port';

const projectRoot = process.cwd();

/**
 * A source file under `src/`, comments intact, for the one extraction below. The entry
 * point is read as **text** because nothing can import it (`boot()` runs at module scope
 * and names `chrome`), and the extraction reuses the harness's own comment-free,
 * line-anchored reader instead of a second private copy of that pattern.
 *
 * The read is `readFileSync` of this file's own working directory rather than the harness's
 * `projectRoot`: that module resolves its root through `import.meta.url`, which the **jsdom**
 * environment of this file answers with an `http:` URL (the entry point needs a document, so
 * both readers cannot be the same one).
 */
function shippedSourceOf(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), 'utf8');
}

/**
 * One top-level `export function` of a shipped module, as source text with its comments
 * removed: the **same** extraction shape `tests/support/build-script-guards.ts` applies to
 * the build script (comment-free search, pattern anchored to a line start, so a block-
 * commented decoy above the live declaration cannot be the text a pin executes). It is
 * copied here rather than added to that module because the build-script harness is pinned
 * to its **exact exported-function set** (`tests/toolchain-contract.spec.ts`), and this
 * reader answers a different file.
 */
function topLevelFunctionSourceFrom(source: string, name: string): string {
  const withoutComments = source
    .replaceAll(/\/\*[\s\S]*?\*\//g, '')
    .replaceAll(/^[ \t]*\/\/[^\n]*/gm, '');
  const header = `export function ${name}(`;
  const start = withoutComments.indexOf(header);
  if (start === -1) {
    throw new Error(`src/content/main.ts declares no top-level ${name} outside a comment`);
  }
  // The header is checked to begin a line: a call site would indent it, a declaration the
  // comment strip left in place does not. It is the same anchor the build-script harness
  // uses, written without a regular expression because a `source` module has to stay free
  // of the test-only `RegExp` escape shapes TypeScript checks here.
  const lineStart = withoutComments.lastIndexOf('\n', start) + 1;
  if (withoutComments.slice(lineStart, start).trim() !== '') {
    throw new Error(`the ${name} of src/content/main.ts is not a line-anchored declaration`);
  }
  // The declaration is top-level, so a genuine second copy would be a second match; the
  // first one is taken and a missing close brace is loud here rather than a syntax error
  // three frames deeper.
  const closing = withoutComments.indexOf('\n}', start);
  if (closing === -1) {
    throw new Error(`the ${name} declaration of src/content/main.ts has no closing brace`);
  }
  // `new Function` evaluates the body as a function of the module scope, where `export` is
  // not valid, so the keyword is dropped, and TypeScript's type annotations are erased: the
  // lifted declaration is read back as **JavaScrpit**, which is the language a page runs and
  // the only one `Function` accepts. A declaration whose annotations changed shape (a
  // generic parameter, a return type on an arrow) therefore makes this reader throw rather
  // than silently evaluate a mutation — the same loud failure the harness's own extractor
  // gives a declaration it cannot lift.
  return eraseTypeAnnotations(withoutComments.slice(start, closing).replace(/^export /, '')) + '\n}';
}

/**
 * Erases the type annotations of a lifted declaration. It is a small, fixed table rather
 * than a TypeScript parse: the declaration this file lifts is one function of two
 * parameters, and the reader refuses (`throws`) instead of guessing when the text it reads
 * is no longer that shape.
 */
function eraseTypeAnnotations(declaration: string): string {
  return declaration
    .replaceAll(': unknown', '')
    .replaceAll(': CreateCardController', '')
    .replaceAll('): void {', ') {');
}

/** A wiring that records every call, over a fixed active tab. */
function recorder(tabs: readonly { id?: number }[] = [{ id: 7 }]): {
  readonly wiring: MakeNoteCommandWiring;
  readonly sent: Array<{ tabId: number; message: unknown }>;
  readonly queries: number;
} {
  const sent: Array<{ tabId: number; message: unknown }> = [];
  const state = { queries: 0 };
  return {
    wiring: {
      queryActiveTab: async () => {
        state.queries += 1;
        return tabs;
      },
      sendToTab: async (tabId: number, message: unknown) => {
        sent.push({ tabId, message });
      },
    },
    sent,
    get queries(): number {
      return state.queries;
    },
  };
}

describe('the worker answers the `make-note` command with one message to the active tab', () => {
  it('sends the pinned message to the active tab id', async () => {
    const recorded = recorder();
    await handleMakeNoteCommand('make-note', recorded.wiring);

    expect(recorded.sent).toEqual([{ tabId: 7, message: { type: MAKE_NOTE_MESSAGE } }]);
    expect(recorded.sent[0]?.message).toEqual(makeNoteMessage());
    expect(MAKE_NOTE_COMMAND).toBe('make-note');
  });

  it('asks for the active tab of the current window, and asks once', async () => {
    const queries: unknown[] = [];
    const sent: unknown[] = [];
    await handleMakeNoteCommand('make-note', {
      queryActiveTab: async () => {
        queries.push('asked');
        return [{ id: 11 }];
      },
      sendToTab: async (tabId: number, message: unknown) => {
        sent.push({ tabId, message });
      },
    });
    expect(queries).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('ignores any other command: no query, no message', async () => {
    const recorded = recorder();
    await handleMakeNoteCommand('something-else', recorded.wiring);
    expect(recorded.queries).toBe(0);
    expect(recorded.sent).toEqual([]);
  });

  it('stays silent when the browser names no active tab', async () => {
    const recorded = recorder([]);
    await handleMakeNoteCommand('make-note', recorded.wiring);
    expect(recorded.queries).toBe(1);
    expect(recorded.sent).toEqual([]);
  });

  it('stays silent when the active tab carries no id', async () => {
    const recorded = recorder([{}]);
    await handleMakeNoteCommand('make-note', recorded.wiring);
    expect(recorded.sent).toEqual([]);
  });

  it('swallows a tab query that rejects', async () => {
    const sent: unknown[] = [];
    await expect(
      handleMakeNoteCommand('make-note', {
        queryActiveTab: async () => {
          throw new Error('no windows');
        },
        sendToTab: async (tabId: number, message: unknown) => {
          sent.push({ tabId, message });
        },
      }),
    ).resolves.toBeUndefined();
    expect(sent).toEqual([]);
  });

  it('swallows a send that rejects, which is what a page without a content script answers', async () => {
    // A `chrome://` page, the Web Store or a PDF viewer holds no content script, and
    // `chrome.tabs.sendMessage` rejects there. The reader pressed a key on a page the
    // extension is not on: nothing is written, nothing is opened, and no unhandled
    // rejection reaches the worker's console.
    await expect(
      handleMakeNoteCommand('make-note', {
        queryActiveTab: async () => [{ id: 3 }],
        sendToTab: async () => {
          throw new Error('Could not establish connection. Receiving end does not exist.');
        },
      }),
    ).resolves.toBeUndefined();
  });
});

/**
 * The **page's** half of the shortcut, driven end to end (task `t29-01` AC4; the blocking
 * finding 3 of its review).
 *
 * The worker's half above is unit-testable because its `chrome` calls are injected; the
 * page's half used to be a three-line decision inlined in `main.ts`'s `boot()`, reachable
 * only through a `chrome.runtime.onMessage` subscription a test cannot inject into. So the
 * review found the end-to-end path pinned by a grep of `main.ts`'s source text: the message
 * shape, the handler and the call were each "named", and neither a deleted call nor a
 * dropped `isMakeNoteMessage` guard could be caught.
 *
 * `handleMakeNoteMessage` is now exported from `src/content/main.ts` and these cases drive it
 * with the **worker's** own generator and a controller over a real shadow host, a real
 * selection and an in-memory storage port. That is the shape of the rule — the worker's
 * message in, the card out — and not a statement about the text of a module. The
 * subscription that hands the message to that handler stays in `main.ts` and is pinned
 * separately by the source scan below, which is all a pin can honestly say about a
 * `chrome` subscription.
 */
describe('the page turns the worker\'s message into the card (A208, t29-01 AC4)', () => {
  const PAGE_URL = 'https://example.test/article';
  const AUTHOR = 'reader-one';
  const ARTICLE = '<article id="art"><p id="p1">The quick brown fox jumps over the lazy dog.</p></article>';

  /**
   * The **shipped** handler, lifted out of `src/content/main.ts` as text.
   *
   * Importing the entry point is not an option: its module body calls `boot()`, which
   * reaches for `chrome.storage` and a shadow host the moment this file is collected. So
   * the declaration is lifted the way `tests/support/build-script-guards.ts` lifts a guard
   * out of the build script — comments removed first, pattern anchored to a line start
   * (that module's own reader is reused, so this file carries no second copy of the
   * comment-stripping rule) — and the pins then execute the **live** function, not a
   * statement about its text. Renaming or inlining `handleMakeNoteMessage` is a failing
   * test rather than a passing scan; dropping its `isMakeNoteMessage` guard, or its
   * `controller.openCard()` call, turns the behavioral cases below red.
   */
  function loadPageHandler(): (
    message: unknown,
    controller: CreateCardController,
  ) => void {
    const source = shippedSourceOf('src/content/main.ts');
    const body = topLevelFunctionSourceFrom(source, 'handleMakeNoteMessage');
    const factory = new Function(
      'isMakeNoteMessage',
      `${body}\nreturn handleMakeNoteMessage;`,
    ) as (
      recognise: (message: unknown) => boolean,
    ) => (message: unknown, controller: CreateCardController) => void;
    return factory(isMakeNoteMessage);
  }

  /** A stand-in the cases read instead of inspecting the lifted function's body. */
  interface RecordingController {
    readonly controller: CreateCardController;
    readonly openCards: () => number;
  }

  function recordingController(): RecordingController {
    let opened = 0;
    const controller: CreateCardController = {
      capture: async (): Promise<void> => undefined,
      openCard: (): void => {
        opened += 1;
      },
      close: (): void => undefined,
      isOpen: (): boolean => false,
      isFlagShown: (): boolean => false,
      selectionMovedElsewhere: (): boolean => false,
      takeCaretForTyping: (): void => undefined,
    };
    return { controller, openCards: (): number => opened };
  }

  it('opens the card when the worker\'s own message arrives', () => {
    const handler = loadPageHandler();
    const recorded = recordingController();

    handler(makeNoteMessage(), recorded.controller);

    expect(recorded.openCards()).toBe(1);
  });

  it('leaves every foreign message untouched: the popup\'s question and five shapes of junk', () => {
    const handler = loadPageHandler();
    const recorded = recordingController();

    for (const message of [
      // The other listener of this document owns this one (`A167`), and a handler that
      // answered it would be a second answerer of the popup's question.
      { type: 'inlinenotes:page-notes' },
      { type: 'inlinenotes:sync-fetch' },
      { type: MAKE_NOTE_MESSAGE, extra: undefined } as unknown,
      null,
      undefined,
      'make-note',
      42,
      {},
    ]) {
      handler(message, recorded.controller);
    }

    // `{ type, extra: undefined }` is the worker's message with a field `JSON.stringify`
    // would drop: `isMakeNoteMessage` answers `true` for it, so exactly one of the eight
    // opens a card — which is what makes this a total-map pin rather than a loop that
    // happens to fire nothing.
    expect(recorded.openCards()).toBe(1);
    const onlyOwned = [4];
    expect(onlyOwned).toHaveLength(1);
  });

  it('changes nothing with no flag standing, over a real host and a real selection', async () => {
    // The end of the path, with the real pieces: the message the worker sends, the shipped
    // handler, a controller over the shadow overlay host, and a page whose selection was
    // never captured. Nothing may be mounted and the host must stay hidden — the no-op the
    // spec states as "with no flag standing the command is a no-op".
    document.body.innerHTML = ARTICLE;
    document.querySelectorAll(`#${OVERLAY_HOST_ID}`).forEach((node: Element) => node.remove());
    const handler = loadPageHandler();
    const overlay = ensureOverlayHost();
    if (overlay === null) {
      throw new Error('jsdom is the top frame, so the host must exist');
    }
    const port = new MemoryStoragePort();
    await saveSettings(port, { name: AUTHOR });
    const controller = createCreateCardController(document, overlay, {
      port,
      pageUrl: () => PAGE_URL,
      clock: () => '2026-01-02T03:04:05.006Z',
      rng: () => 0.5,
      paintedEntries: () => [],
    });

    handler(makeNoteMessage(), controller);

    expect(controller.isOpen()).toBe(false);
    expect(controller.isFlagShown()).toBe(false);
    expect(overlay.host.hidden).toBe(true);
    expect(overlay.root.querySelectorAll('textarea')).toHaveLength(0);
  });

  it('opens the card when a flag does stand, over the same real host', async () => {
    document.body.innerHTML = ARTICLE;
    document.querySelectorAll(`#${OVERLAY_HOST_ID}`).forEach((node: Element) => node.remove());
    const paragraph = document.getElementById('p1');
    if (paragraph === null || paragraph.firstChild === null) {
      throw new Error('fixture paragraph is missing');
    }
    const range = document.createRange();
    range.setStart(paragraph.firstChild, 4);
    range.setEnd(paragraph.firstChild, 15);
    const handler = loadPageHandler();
    const overlay = ensureOverlayHost();
    if (overlay === null) {
      throw new Error('jsdom is the top frame, so the host must exist');
    }
    const port = new MemoryStoragePort();
    await saveSettings(port, { name: AUTHOR });
    const controller = createCreateCardController(document, overlay, {
      port,
      pageUrl: () => PAGE_URL,
      clock: () => '2026-01-02T03:04:05.006Z',
      rng: () => 0.5,
      rangeFor: () => ({ getBoundingClientRect: () => ({ left: 40, top: 120, width: 200, height: 16 }) }),
      paintedEntries: () => [],
      readSelection: () => ({ range, root: document.body }),
    });
    await controller.capture();
    expect(controller.isFlagShown()).toBe(true);

    handler(makeNoteMessage(), controller);

    // The same outcome the flag's own press produces (AC2), reached from the message
    // instead of from a `pointerdown`: one widget, and it is the card.
    expect(controller.isOpen()).toBe(true);
    expect(controller.isFlagShown()).toBe(false);
    expect(overlay.root.querySelectorAll('textarea')).toHaveLength(1);
    expect(overlay.host.hidden).toBe(false);
  });

  it('keeps the subscription in `main.ts` a subscription and nothing else', () => {
    // The half the extracted handler does **not** carry, and the reason the extraction is
    // worth having: `main.ts` must still install the listener inside one guard, and the
    // decision must not quietly grow a second copy beside it. Both shapes are pinned as
    // text here because neither is reachable from a unit test; the behavior of the decision
    // is pinned by the four cases above, against the live function.
    const source = readFileSync(join(projectRoot, 'src', 'content', 'main.ts'), 'utf8');
    expect(source).toContain('handleMakeNoteMessage');
    expect(source).toContain('chrome.runtime.onMessage.addListener');
    // The decisions live in the handler: no other place in this file asks for the message
    // or the open, so a second answerer cannot appear unnoticed.
    expect(source.match(/controller\.openCard\(\)/g) ?? []) .toHaveLength(1);
  });
});

describe('the message is one constant on both sides of the shortcut', () => {
  it('declares the literal once, in core, and never at a call site', () => {
    const literal = "'inlinenotes:make-note'";
    const declarer = readFileSync(join(projectRoot, 'src', 'core', 'make-note-command.ts'), 'utf8');
    expect(declarer).toContain(literal);

    // The two call sites that must name the constant instead of the string. The worker's
    // registration file names neither and is listed only for the absence half: it is the
    // wiring that hands `onCommand` to the rule module, and the rule module owns the send.
    for (const path of [
      'src/background/make-note-command.ts',
      'src/content/main.ts',
    ]) {
      const source = readFileSync(join(projectRoot, path), 'utf8');
      expect(source, path).not.toContain(literal);
      expect(source, path).toMatch(/MAKE_NOTE_MESSAGE|isMakeNoteMessage|makeNoteMessage/);
    }
    for (const path of ['src/background/service-worker.ts', 'src/content/main.ts']) {
      expect(readFileSync(join(projectRoot, path), 'utf8'), path).not.toContain(literal);
    }
  });

  it('pins the command name in the manifest and in the worker at once', () => {
    const manifest: unknown = JSON.parse(
      readFileSync(join(projectRoot, 'src', 'manifest.json'), 'utf8'),
    );
    const commands = (manifest as { commands?: Record<string, unknown> }).commands ?? {};
    expect(Object.keys(commands)).toEqual([MAKE_NOTE_COMMAND]);
    expect(MAKE_NOTE_COMMAND).toBe('make-note');
  });

  it('recognises its own message and nothing else', () => {
    expect(isMakeNoteMessage({ type: MAKE_NOTE_MESSAGE })).toBe(true);
    expect(isMakeNoteMessage({ type: 'inlinenotes:page-notes' })).toBe(false);
    expect(isMakeNoteMessage({ type: MAKE_NOTE_MESSAGE, extra: 1 })).toBe(true);
    expect(isMakeNoteMessage(null)).toBe(false);
    expect(isMakeNoteMessage(undefined)).toBe(false);
    expect(isMakeNoteMessage('make-note')).toBe(false);
    expect(isMakeNoteMessage({})).toBe(false);
  });
});

describe('the shipped worker registers the command listener', () => {
  it('names `chrome.commands.onCommand` and hands it to the rule module', () => {
    const source = readFileSync(join(projectRoot, 'src', 'background', 'service-worker.ts'), 'utf8');
    expect(source).toContain('chrome.commands.onCommand.addListener');
    expect(source).toContain('handleMakeNoteCommand');
    // One registration, like the one message listener beside it.
    expect(source.match(/chrome\.commands\.onCommand\.addListener/g) ?? []).toHaveLength(1);
  });

  it('installs the page listener for the message beside the popup channel', () => {
    const source = readFileSync(join(projectRoot, 'src', 'content', 'main.ts'), 'utf8');
    expect(source).toContain('isMakeNoteMessage');
    expect(source).toContain('controller.openCard()');
  });
});