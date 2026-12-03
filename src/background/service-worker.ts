/**
 * The MV3 service worker entry point: the background broker's wiring (Stage 23,
 * rulings `A200`-`A202`).
 *
 * Declared as `background.service_worker` in `src/manifest.json`, bundled as an IIFE by
 * `scripts/build-extension.mjs` into `dist/service-worker.js` (so the manifest carries no
 * `"type": "module"`).
 *
 * This file owns exactly three things and no rule:
 *
 * - the registration — `chrome.runtime.onMessage.addListener` with the listener
 *   `src/background/sync-broker.ts` builds;
 * - the one `fetch` the worker runs. It is named literally here, and that is the point:
 *   `tests/toolchain-contract.spec.ts` scans the shipped source for network APIs and pins
 *   the set of modules that name one, so the worker's network surface is this file and
 *   nowhere else in `src/background/`;
 * - the `make-note` command registration (ruling `A208`, task `t29-01`):
 *   `chrome.commands.onCommand` is handed to `handleMakeNoteCommand`, which asks the
 *   active tab's content script to answer as a press on its `note flag`. The rule — which
 *   command, which tab, which message, and the silence on a page that has no content
 *   script — lives in `src/background/make-note-command.ts`; this file names the two
 *   `chrome` calls it is given.
 *
 * The worker keeps no state and starts no timer: it is started on demand by the message or
 * by the command and answers the one event it is handed (`A201`). It builds no URL either
 * — the request arrives complete from the page, whose core built it from `settings:v1`.
 */

import { handleMakeNoteCommand } from './make-note-command';
import { createSyncFetchListener } from './sync-broker';

chrome.runtime.onMessage.addListener(
  createSyncFetchListener(
    async (url, init) =>
      await fetch(url, {
        method: init.method,
        headers: init.headers,
        // The broker already dropped the body for a `GET`/`HEAD` (`A201`), so the key
        // must stay absent here too: `exactOptionalPropertyTypes` forbids an explicit
        // `undefined` reaching `RequestInit`, and `fetch` refuses one on those methods.
        ...(init.body === undefined ? {} : { body: init.body }),
      }),
  ),
);

// The `make-note` command (ruling `A208`, task `t29-01`). The listener answers nothing and
// returns nothing: `onCommand` has no reply channel, and the promise is dropped on purpose
// so the worker keeps no state between events (`A201`). A page with no `note flag` standing
// is a no-op, and a tab that holds no content script (`chrome://`, the Web Store, a PDF
// viewer) is swallowed by the rule module rather than logged.
chrome.commands.onCommand.addListener((command: string) => {
  void handleMakeNoteCommand(command, {
    queryActiveTab: async () => await chrome.tabs.query({ active: true, currentWindow: true }),
    sendToTab: async (tabId, message) => await chrome.tabs.sendMessage(tabId, message),
  });
});
