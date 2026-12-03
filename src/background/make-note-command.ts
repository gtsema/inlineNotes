/**
 * The worker's half of the `make-note shortcut` (ruling `A208`, task `t29-01`).
 *
 * Rule owner: `docs/specs/content-overlay-ui.md` -> Rules / Semantics -> "The
 * `make-note shortcut`".
 *
 * What happens when the reader presses the key: Chrome fires
 * `chrome.commands.onCommand` **in the service worker**, because the key lives in
 * `src/manifest.json`'s `commands` block and not in any page. The worker then hands the
 * command to the active tab's content script, which opens the `selection card` over the
 * `note flag` it already stands (`src/content/overlay/create-card-controller.tsx`), and
 * answers a page with no flag standing as a no-op.
 *
 * What this module owns, and nothing else:
 * - **the choice of tab** — the active tab of the current window, because that is the
 *   page the reader is looking at when the key is pressed;
 * - **the message** — `MAKE_NOTE_MESSAGE`, imported from core
 *   (`src/core/make-note-command.ts`) so the worker and the page cannot spell it twice;
 * - **the silence** — an unknown command is ignored, a tab without an id is ignored, and a
 *   `sendMessage` that rejects (no content script in that tab: a `chrome://` page, the Web
 *   Store, a PDF viewer) is swallowed, because the extension is simply not on that page and
 *   a worker's unhandled rejection is a log line the reader never asked for.
 *
 * What it does **not** own: whether a card may open (the page decides, through the
 * controller and the settings gate) and whether the caret moves (nothing moves it —
 * ruling `A111` stands, the reader types to get in, `A112`).
 *
 * The `chrome` APIs are injected instead of named, so the whole rule runs in a unit test
 * with recorders and no browser: `src/background/service-worker.ts` is the one file that
 * names them, exactly as it is the one file that names `fetch`.
 */

import { MAKE_NOTE_COMMAND, MAKE_NOTE_MESSAGE } from '../core/make-note-command';

/** One browser tab, as far as this rule reads it. */
export interface CommandTab {
  readonly id?: number | undefined;
}

/** The two `chrome` calls this rule needs, structurally declared. */
export interface MakeNoteCommandWiring {
  /** `chrome.tabs.query({ active: true, currentWindow: true })`. */
  readonly queryActiveTab: () => Promise<readonly CommandTab[]>;
  /** `chrome.tabs.sendMessage(tabId, makeNoteMessage())`. */
  readonly sendToTab: (tabId: number, message: unknown) => Promise<unknown>;
}

/**
 * The command name and the message the worker sends, re-exported so the wiring file reads
 * one module and the constant has one owner (`src/core/make-note-command.ts`).
 */
export { MAKE_NOTE_COMMAND, MAKE_NOTE_MESSAGE };

/**
 * Answers one `chrome.commands.onCommand` firing.
 *
 * It returns a promise only so a test can await the work; the listener in the service
 * worker drops it (`void`), because `onCommand` has no answer channel and the worker must
 * stay free to be terminated (`A201` keeps the worker stateless and timer-free).
 */
export async function handleMakeNoteCommand(
  command: string,
  wiring: MakeNoteCommandWiring,
): Promise<void> {
  if (command !== MAKE_NOTE_COMMAND) {
    return;
  }
  const tabs = await wiring.queryActiveTab().catch((): readonly CommandTab[] => []);
  const tabId = tabs[0]?.id;
  if (tabId === undefined) {
    // No active tab, or one Chrome will not name: there is no page to ask.
    return;
  }
  await wiring
    .sendToTab(tabId, { type: MAKE_NOTE_MESSAGE })
    .catch(() => undefined);
}