# DM-2: dark mode in the web app

2026-12-31. Decision Log #1048, register Section 576.

## What was decided (founder)

- Dark mode ships before launch. It follows the device setting, and Settings offers Light, Dark or System (System is the default).
- Colours: the existing dark tokens in `packages/shared/src/tokens/index.ts`. No new hue or hex.
- Main buttons: navy with white text in light; green with navy text in dark.

## What was built

- Tokens `buttonPrimaryBg` and `buttonPrimaryText` (`--sn-button-primary-bg`, `--sn-button-primary-text`), used by every button that was navy-filled as the main action.
- A Light, Dark or System control on Settings, Accessibility. It is kept in the browser (`soccernity.theme.v1`); System follows the device and updates live. No API change.
- `public/theme-init.js` sets the theme before the first paint. There is no inline script. `color-scheme` is set on the root, the loading screen has a dark version with a light mark.
- Stylesheets: navy used as text, icon or line colour now uses the text colour; literal colours that did not work in dark now come from tokens; "Increase contrast" works in both themes.
- Icons and the logo with navy drawn in have dark copies in `assets/icons/dark/`; one-colour icons are turned white in dark.
- Fixed in dark only, found in the screenshots: the sticky draft banner on Terms and Privacy showed the text behind it, and the home-team square on the lineup pitch did not match the shirts.

## Screens

`docs/screens/dark-web/dark/` and `light/`: one state per web route at 1280 wide, a few at 390, and in `dark/` some extra states (loading, menus, dialogs). All data is made up. Taken with the existing mocked-API runner (`pagesSweepStatesFull*`), one worker; it now accepts `SWEEP_THEME`, `SWEEP_OUT`, `SWEEP_WIDTHS`, `SWEEP_CONTRAST` and `SWEEP_LIST`. The pictures were saved at reduced size.

## Light mode compared with main

133 light pictures were compared pixel by pixel with the same states on main (at `6958e49`): 121 identical. Of the other 12, one is the Accessibility page (the new Theme row); the other 11 are feed, rooms, search and conversation pages, where the four crops inspected differ only in clock times.

## Text contrast under 4.5:1 in dark

Measured on the visible text of each dark shot against the flat colour behind it. Apart from disabled controls, nothing is under 4.5:1 in dark that is not also under it in light.

| Where | Dark | Light | Note |
| --- | --- | --- | --- |
| Leaderboard, first-place medal "1" (white on green) | 2.38 | 2.38 | Same in both |
| A comment hidden by the post author (time, note, Report) | 3.30 | 2.37 | Faded on purpose |
| Entry switcher arrow at the end of its range | 1.52 | 1.32 | Inactive control |
| Disabled buttons (green primary; score stepper) | 2.69; 1.57 | | Disabled controls are exempt |

Left out after looking: the "Lineups" sub-tab and the lineup shirt numbers (their real background is a separate layer or a drawing), and the like-button heart layer (same result on main).

Not measured: text over pictures or gradients, placeholder text, icons and borders. Token pairs, for reference: white on page 18.96, secondary text on page 7.20 and on cards 6.83, navy on green (dark main button) 5.28.

## Choices to check

- **Buttons that were already green in light stay green** (sign-up, guardian pages, email check, club picker, groups, competitions, home). "Light mode must look exactly as before" and "navy main buttons in light" disagree for these, and the first was followed.
- Signed-out visitors can use the control, but nothing links them to it: they need the address `/settings/display/accessibility`.
- The Display, Language & Region row for Accessibility still reads "Adjust contrast, motion and text size". No wording was changed there.
- One existing test held a hash of a stylesheet; it was re-taken, and other tests had token names updated.

## Not done, or could not be checked

- Admin Console and emails (a later prompt). Admin only gained the two token names so that it still type-checks.
- Figma: this work edited nothing. The first build had no dark designs to follow; see the second pass below.
- No real phone, Safari or Firefox, and no screen reader.
- The pictures do not cover every state of every page.
- No full test suite, end-to-end or integration run, or release build.
- The Terms and Privacy sticky banner also shows the text behind it in light; light was left as it was.

## Second pass: compared with the Figma dark designs (2026-12-31)

DM-1 (Decision Logs #1049 and #1050) added the dark designs after the first build. About 40 screens and dialogs were put side by side with them, and the page and header colour was read from every desktop web frame. The other frames, including most phone ones, were not looked at one by one.

Changed to match (dark only; light is unchanged):

- Signed in, the header is the page colour. Signed out, it stays the card colour.
- Register, Create your profile, Forgot password, Reset password, Sports Hub, the match page and the invitation opt-out page sit on the card colour.
- The selected item of the Light / Dark / System control is navy, like other selected tabs.

Still different, left as they are:

- Messages, the Grassroots list, register, team and fixture pages, the match page and Change guardian email draw a card-coloured header while signed in. The report page and verify email draw a page-coloured header while signed out. The web keeps one header colour for signed in and one for signed out.
- Switches that are off or disabled: the designs draw a navy knob on a dim track, which Figma's own report lists at 1.6:1. The web keeps the white knob.
- The "Scheduled" label on tournament fixtures is grey in the design and green-tinted on the web.

Dark screenshots were taken again. The low-contrast list above did not change.

## Third pass: menus and dialogs (2026-12-31)

DM-1 run 3 (Decision Log #1051) added the dark menus and dialogs. 43 of the 44 web ones were put side by side with the web. The leaderboard filter list was not: there is no screenshot state for it.

Changed to match (dark only; light is unchanged):

- The crop cover photo box takes the card colour, and its frame, grid, handles and "Drag to move" label stay light over the picture.
- Club rows in the profile's club picker take the page colour.

Also fixed, found while checking: the play triangle on the final week carousel had turned dark on its navy circle. It is white again.

Still different, left as they are:

- The dialog designs for withdrawing and cancelling a fixture draw the match day page on the card colour. The match day page design itself uses the page colour, and the web follows that one.
- The zoom slider in the crop box is the browser's own, with a green handle; the design draws a white ring.
