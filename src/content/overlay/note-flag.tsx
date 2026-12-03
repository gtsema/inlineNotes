/**
 * The `note flag`: the small control a settled selection shows instead of the card
 * (ruling `A207`, task `t29-01`).
 *
 * Rule owner: `docs/specs/content-overlay-ui.md` -> Terms / Aliases -> `note flag`, Flow
 * / Sequence 1, Rules / Semantics -> "The `note flag`".
 *
 * What it is: one `<button type="button">` holding one inline `<svg>` and no text node,
 * at the `card placement` of the selection it stands for. Its visible hint, its
 * `aria-label` and its `title` are the one Russian string of `src/content/text.ts`,
 * (`src/content/text.ts`), because the control carries no label of its own — the same
 * shape the `action row` took under ruling `A114`.
 *
 * What it is **not**: a widget with a draft. The flag holds no textarea, no counter, no
 * refusal line and no `action row`, it makes no focus call, and the caret arrives only
 * when the reader types into the card this press opens (`A111`, `A112`). The press is
 * the reader's own request, so it is also not the selection gesture that opened the flag:
 * opening the card here cannot end the page selection, because no focus moves.
 *
 * The one thing this module **does** take from the press is the press itself: the handler
 * below consumes the `pointerdown` (see the comment on the call, and the sentence the
 * spec's `note flag` rule carries for it).
 *
 * Why `pointerdown` and not `click`: the page wiring of this overlay treats a
 * `pointerdown` outside the overlay host as "the reader left the widget" (`A32`), and a
 * press inside the host is explicitly not that. Answering the same event makes the two
 * readings one event, so a press on the flag can never also be the press that dismissed
 * it.
 *
 * Why the press is **cancelled** on top of that: the flag's `pointerdown` is the reader's
 * own request, so it is consumed before the page can read it as a press on the page's own
 * text. That is this widget's one stated exception to the overlay's "never cancels a key"
 * posture (`A193`) — it cancels a press, not a keystroke, and no scroll is touched — and
 * `docs/specs/content-overlay-ui.md` -> Rules / Semantics -> "The `note flag`" states the
 * same sentence. Two pins read it back: `defaultPrevented === true` on the dispatched
 * `pointerdown` in `tests/content-create-card-widget.spec.ts` and in
 * `tests/content-card-events.spec.ts`.
 */

import { CONTENT_STRINGS } from '../text';
import { NoteFlagIcon } from './action-icons';
import { FLAG_BUTTON_CLASS } from './card-style';

export interface NoteFlagProps {
  /** The press on the flag: open the card over the selection the flag stands for. */
  onPress: () => void;
}

/** The flag element tree, rendered into its own wrapper in the shadow root. */
export function NoteFlag(props: NoteFlagProps) {
  return (
    <button
      class={FLAG_BUTTON_CLASS}
      type="button"
      aria-label={CONTENT_STRINGS.noteFlag}
      title={CONTENT_STRINGS.noteFlag}
      onPointerDown={(event) => {
        // The press is the flag's whole purpose, so it is consumed here: nothing below
        // this widget in the shadow tree has a reader to serve, and a `pointerdown` that
        // travelled on would be read by the page as a press on its own text. The spec's
        // `note flag` rule states it, and two pins read the flag back as
        // `defaultPrevented === true`.
        event.preventDefault();
        props.onPress();
      }}
    >
      <NoteFlagIcon />
    </button>
  );
}