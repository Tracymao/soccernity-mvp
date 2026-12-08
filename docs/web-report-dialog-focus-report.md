# Report dialog: keyboard focus fix (A12-A)

Branch `sprint-6/web-report-dialog-focus`, cut from `origin/main` `c0112d4`. Decision Log #832, register Section 369. The prompt pre-assigned #824 and Section 361; `main` already held #831 and Section 368, so this took the next free numbers (other pairs may renumber at merge). The pull request is not merged.

## The bug, reproduced before the fix

Chromium (Playwright, the real `ReportAction` rendered in a throwaway Vite page, not committed). Post report, third reason ("Threats or violence") checked, focus on the checked radio:

- Shift+Tab on the checked radio left the dialog: focus went to the page button behind it (`OUTSIDE:BUTTON:after`), then on through the page.
- Tab from the last button (Cancel) went to the first radio ("Harassment or bullying"), which is not in the browser's Tab order while another radio is checked, instead of the checked radio.
- The message dialog (with the context step available) behaved the same way.

Screenshots: `third-reason-shift-tab-before-*.png` shows the page's button holding focus after Shift+Tab.

## Cause (verified in the code)

`onDialogKeyDown` built its list from every `button, input, textarea, ...` in the dialog and used the first and last items as the trap's edges. The list held all nine radios. A browser puts only the checked radio of a group in the Tab order, so with a later radio checked the real first stop is that radio, but the code believed it was the first radio. Shift+Tab on the checked radio was therefore not caught.

## The fix

- New `apps/web/src/pages/community/reportFocus.ts`: pure `getTabStops(root)`. Takes the focusable elements that are not disabled (including inside a disabled fieldset), not `tabindex="-1"`, not `type="hidden"`, and not hidden (`hidden`, `display:none`, `visibility:hidden` on the element or an ancestor within the dialog). For each named radio group it keeps only the checked radio, or the first enabled radio when none is checked.
- `ReportAction.tsx`: the keyboard handler uses `getTabStops`. Tab on the last stop goes to the first; Shift+Tab on the first goes to the last; both `preventDefault`. If focus is on the dialog container or on a non-stop element, Tab goes to the first stop and Shift+Tab to the last. The local `FOCUSABLE` constant moved into `reportFocus.ts`.
- Unchanged: Escape (closes, not while sending), focus back to the trigger, the confirmation taking focus, `startOpen`, the context step, stage names, button order (Submit, then Cancel).
- `lib/useFocusTrap.ts` was not touched or read in depth. Not checked whether it has the same radio problem: if anyone reuses it for a dialog with radios, check there too.

Diff size: `ReportAction.tsx` 10 lines added, 10 removed; `reportFocus.ts` 43 new lines; tests 181 new lines. No class, style, copy, route or API call changed.

## Tests (Report files only, one file at a time)

- `reportFocus.test.ts` (new, 6 tests): later radio checked (first radio is not a stop); none checked (first radio is a stop, others are not); document order with the details field; disabled, `hidden`, `display:none`, `visibility:hidden`, `tabindex=-1`, `type=hidden` and disabled-fieldset elements skipped; a disabled checked radio falls back to the first enabled one; checkboxes are each a stop.
- `ReportAction.test.tsx` (6 new tests, 51 total pass): third reason checked and focused, Shift+Tab wraps to Cancel and is prevented; Tab on Cancel wraps to the checked radio, not the first; no reason chosen yet (Submit disabled, Cancel last); Other with the details field (a middle stop is left to the browser); focus on the dialog container; the message context step (reason step wraps, then checkbox list wraps both ways from the dialog container).
- One existing test changed: "keeps Tab inside the dialog" checked Spam ("Spam or scam", the seventh radio) and expected Tab from Cancel to land on `radios[0]`. That encoded the bug; it now expects the checked radio.
- The six new handler tests fail on the old handler and pass on the new one (run both ways). The Escape tests (closes; does nothing while sending) pass unchanged.
- jsdom does not implement radio-group tabbing, so the handler is driven with `keydown` events; the real-browser run is below.

Lint and typecheck of `apps/web` clean (`tsc --noEmit`, eslint on the four touched files). No full suite, API tests, build or e2e was run.

## Real browser, after the fix (Chromium)

Ten Shift+Tab then ten Tab presses, third reason checked, post report. Focus never left the dialog.

- Shift+Tab: Cancel, Submit report, details field, checked radio (Threats or violence), Cancel, Submit report, details field, checked radio, Cancel, Submit report.
- Tab: Cancel, checked radio, details field, Submit report, Cancel, checked radio, details field, Submit report, Cancel, checked radio.
- First reason checked: the same cycle with "Harassment or bullying" as the radio stop.
- Message dialog, reason step: the same cycle, with Next in place of Submit report.
- Message dialog, context step (12 presses each way, starting from focus on the dialog): the context toggle, the two checkboxes, Submit report, Back, then round again. Focus stayed inside.

Firefox and WebKit were not installed in this sandbox and did not run.

## Screenshots (docs/screens/web-report-dialog-focus/)

Eight files, `third-reason-focused` and `third-reason-shift-tab`, each `before` and `after`, at 1280 and 390, reduced motion on. I opened three at full size (focused-after-1280, shift-tab-before-1280, shift-tab-after-390); the other five were not opened (an earlier set taken on an unstyled harness page was discarded and retaken). The "focused" shots show no ring on the radio: the radio is focused by script, so `:focus-visible` does not match and the app draws no ring for it; this is how it already was and is not changed here.

## Code only
Nothing: no state was added, so there is nothing for the Figma builder to draw.

## Not checked
A real screen reader reading the radio group; Safari on a real device; Firefox and WebKit through Playwright; a real phone; forced colours; real API responses (the harness mocked nothing because it never sent a report); Shift+Tab out of the dialog's first control with a screen-reader virtual cursor.

## Noted but left out
- `lib/useFocusTrap.ts` may have the same radio assumption (see above); not changed here.
- Focus on a non-stop element in the middle of the dialog is moved to the first or last stop, as agreed; a radio that is unchecked cannot hold focus in practice, so this only affects the dialog container and any future non-tabbable focus target.
