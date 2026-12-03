/**
 * The one message the `make-note shortcut` sends (ruling `A208`, task `t29-01`).
 *
 * Rule owner: `docs/specs/content-overlay-ui.md` -> Rules / Semantics -> "The
 * `make-note shortcut`".
 *
 * The command itself is Chrome's: `src/manifest.json` declares a `commands` entry named
 * `make-note`, Chrome fires `chrome.commands.onCommand` in the service worker, and the
 * worker asks the active tab's content script to do what a press on the `note flag`
 * does. Two documents again — a worker and a page — and two bundles, so the name of that
 * message lives here and nowhere else: the worker's send and the page's listener both
 * import it, which is the same rule the `A167` channel already follows
 * (`src/core/page-notes-query.ts`).
 *
 * What this module is **not**: it is not the shortcut's key. The key is the manifest's
 * `suggested_key` (ruling `A208`), it is rebindable by the reader in
 * `chrome://extensions/shortcuts`, and no shipped module reads or compares it.
 *
 * Purity: no `chrome.*`, no DOM, no clock, no network, no Russian string. Just the
 * command name and the message name, which are the whole contract.
 */

/**
 * The `commands` entry `src/manifest.json` declares, and the name Chrome reports to
 * `chrome.commands.onCommand` (ruling `A208`).
 *
 * Pinned against the manifest by `tests/toolchain-contract.spec.ts`, so the key the
 * worker listens for and the key the manifest declares cannot drift apart.
 */
export const MAKE_NOTE_COMMAND = 'make-note';

/**
 * The `chrome.runtime` message the worker sends to the active tab's content script when
 * the `make-note` command fires.
 *
 * It carries nothing else: the page acts on the `note flag` it already stands, so there
 * is no selection, no span and no address in the message — a page with no flag standing
 * answers it as a no-op, which is exactly what the spec asks of the shortcut.
 */
export const MAKE_NOTE_MESSAGE = 'inlinenotes:make-note';

/** The shape of that message, so both halves declare the same one. */
export interface MakeNoteMessage {
  readonly type: typeof MAKE_NOTE_MESSAGE;
}

/** The one message value the worker sends and the page listens for. */
export function makeNoteMessage(): MakeNoteMessage {
  return { type: MAKE_NOTE_MESSAGE };
}

/**
 * `true` for exactly the message above, and `false` for anything else.
 *
 * The page's listener is the second `chrome.runtime.onMessage` listener of the document
 * beside the `A167` channel, so it has to leave every message it does not own to the
 * listener that does — the same "not ours" answer `createSyncFetchListener` gives.
 */
export function isMakeNoteMessage(message: unknown): boolean {
  if (typeof message !== 'object' || message === null) {
    return false;
  }
  return (message as { type?: unknown }).type === MAKE_NOTE_MESSAGE;
}