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

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import {
  MAKE_NOTE_COMMAND,
  MAKE_NOTE_MESSAGE,
  handleMakeNoteCommand,
  type MakeNoteCommandWiring,
} from '../src/background/make-note-command';
import { isMakeNoteMessage, makeNoteMessage } from '../src/core/make-note-command';

const projectRoot = process.cwd();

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