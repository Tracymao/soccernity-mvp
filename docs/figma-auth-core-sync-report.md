# Figma: core auth frames brought in line with the shipped pages

Decision Log #679, register Section 253, branch `figma/auth-core-sync`. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changes.

Source of truth: `apps/web` on `main` (`2184263`) and `docs/screens/auth-core/`. This follows `docs/figma-auth-core-restore-report.md`, "Not matched". Existing frames were restyled in place.

## Where the brief and the code differ (code followed)

- **Forgot/Reset card:** the brief says radius 16 and `--sn-elevation-1`. `Auth.css` `.sn-auth` has radius **12** and shadow **0 12 58 at 6%**, and the screenshots agree. The frames follow the code. The code's shadow colour is a grey (`rgba(101,101,101,.06)`); the frames use navy at 6% so that no new colour is added.
- **Card pane:** in code the radius comes from clipping the card, so only the outer corners are rounded.

## Per point

1. **Background:** root and left-pane fills of the 14 listed frames set to `color/background/surface`.
2. **Forgot, Link Sent, Reset, Success (desktop and mobile):** inset card at 32 page padding. Desktop 1376x760, two 688 halves, frame 1440x914. Mobile 326x640 card, frame 390x794. Link Sent and Success show the green-tint status box. Reset and Success gained the "Return to Login!" footer.
3. **Login:** desktop panel is 696 wide with a 48 gap, the illustration pane has a 24 bottom-left radius, frame 1440x900. Mobile "Forgot Password?" is on the Password label row and the checkbox row is left-aligned.
4. **Heights:** Login, Register, Create Profile, Age Gate, Below Minimum Age and Guardian Details resized to their content. The card pages are sized from the card (previous point). Register desktop is 982 high and Create Profile desktop 1463.
5. **Create Profile:** 120 initials circle, "Choose a picture", cover section and "Choose a cover photo", username hint, one "Full Name*" row on mobile, red asterisks, "Continue". On desktop the Preferred Club group was moved out of the Bio input it was nested in.
6. **Inactive Account and Delete (Confirm):** signed-in navigation and footballs archived; logo-only top bar added.
7. **Age Gate, Below Minimum Age, Guardian Details (desktop):** logo in the pane archived, 90px top bar added, content starts 64 below it, navy panel runs below the bar with its content centred.
8. **"Auth form primitives" `7578:115694`:** it already had the white surface, 48 controls and focus rings. A card sample row was added and the frame moved up to stay clear of the Login frame.

## Archived or hidden (nothing deleted by hand, except as noted)

- Archived: the signed-in navigation and footballs; the pane logos on the three desktop age pages; the Success buttons and desktop button form; the old image-add avatar groups; the mobile Last Name group.
- Hidden: the "Use at least 8 characters." hints and the sample dots in the Reset inputs (not in the app); the "Didn't get the email?" title; the designer note "Options: Parent ... GUARDIAN_RELATIONSHIPS" on both Guardian Details frames.
- While building the new card sample row from a copy of an existing row, the copy's spare children were removed. No original node was deleted.

## Copy changed

Every string is from the `.tsx` files or `usernameReviewCopy.ts`. Counsel tags were kept as they were.

| Frames | Old | New |
|---|---|---|
| 407:1051 1625:2333 | By creating an account, you agree to our Terms of Service and acknowledge our Privacy Policy. | By creating an account, you agree to our Terms and have read and acknowledge the Privacy Policy. |
| 407:1051 1625:2333 | Already have an account? Log in | Already have an account? Log in. |
| 409:1264 1625:2375 | Forgot your password? | Forgot Password |
| 409:1264 1625:2375 | Enter the email address for your account and we'll send you a link to reset your password. | Enter the email you registered with. We will send you instructions to recover your password. |
| 409:1264 1625:2375 | Send reset link | Verify! |
| 5474:7077 5474:8375 | Check your email | Forgot Password |
| 5474:7077 5474:8375 | If an account exists for that email, we've sent a link to reset your password. The link expires in 60 minutes. | Enter the email you registered with. We will send you instructions to recover your password. |
| 5474:7077 | Check your spam or junk folder. Still nothing after a few minutes? Go back and request a new link — make sure the address is spelled correctly. | If an account exists for that email, we've sent instructions to reset your password. |
| 5474:8375 | Check your spam or junk folder. Still nothing after a few minutes? Go back and request a new link. | If an account exists for that email, we've sent instructions to reset your password. |
| 409:1264 1625:2375 5474:7077 5474:8375 | Back to log in | Return to Login! |
| 409:1463 1625:2404 5776:8405 5777:8479 | (none) | Return to Login! (footer added) |
| 409:1463 1625:2404 | Reset your password | Reset Password |
| 409:1463 1625:2404 | Choose a new password for your account. | Choose a new secure password. |
| 409:1463 1625:2404 | Save new password | Reset |
| 5776:8405 5777:8479 | Password updated | Reset Password |
| 5776:8405 | Your password has been changed and every other active session has been signed out. Log in again with your new password to continue. | Choose a new secure password. |
| 5777:8479 | Your password has been changed and all other active sessions have been signed out. Log in again with your new password to continue. | Choose a new secure password. |
| 5776:8405 5777:8479 | Continue to log in (button, archived) | Your password has been reset. You can now log in with your new password. |
| 5108:6626 | Under-18 accounts ... by default — and a parent ... | Under-18 accounts ... by default, and a parent ... |
| 5464:7077 | Come back when you're older. | Come back when you’re older. |
| 5464:7077 | Soccernity accounts start at age 5. When you're old enough, a parent or guardian can help you sign up and approve your account. | Soccernity accounts start at age 5. When you’re old enough, a parent or guardian can help you sign up and approve your account. |
| 5464:7077 5539:7314 | Soccernity isn't for you just yet | Soccernity isn’t for you just yet |
| 5464:7077 5539:7314 | Why there's an age limit | Why there’s an age limit |
| 5464:7077 5539:7314 | ... starts at around age 5–6. Below that, a profile wouldn't reflect anything about you as a player yet — so we keep ... | ... starts at around age 5 to 6. Below that, a profile wouldn’t reflect anything about you as a player yet, so we keep ... |
| 5108:6627 5539:7354 | Guardian's full name | Guardian’s full name |
| 5108:6627 5539:7354 | Guardian's email address | Guardian’s email address |
| 1498:2303 1629:2449 and the twenty Username Review frames | Complete your profile | Create your profile |
| 1498:2303 1629:2449 | Create profile | Continue |
| 1629:2449 | Enter First Name | First Name |
| 1629:2449 | Enter Last Name | Last Name |
| 1629:2449 | First Name (label) | Full Name* |
| 1629:2449 | Username (label) | Username* |
| 1498:2303 1629:2449 | (none) | Add a Cover Photo (Optional); Choose a picture; Choose a cover photo; AO |
| 1498:2303 1629:2449 | (none) | 3-30 letters, numbers or underscores. It is the name other people see on Soccernity, instead of your full name. |
| 1662:2782 | Your Soccernity account is currently Inactive. You can choose to activate it instantly or permanently delete the account. | Your Soccernity account is currently inactive. You can activate it instantly, or permanently delete the account. |
| 5780:8679 | Your Soccernity account is currently inactive. You can reactivate it instantly, or permanently delete it. | Your Soccernity account is currently inactive. You can activate it instantly, or permanently delete the account. |
| 1662:2782 | Activate Account | Activate account |
| 1662:2782 | Delete Account | Delete account |
| 6956:44130 6956:44591 | Your username @adab was removed by Soccernity. | Your username was removed by Soccernity. |
| Username Review frames with a username field | Choose a username | Choose a Username |
| 6956:44245 6956:45402 | You asked for a review on 2 Nov 2026. Our team is looking at it. | You asked for a review. Our team is looking at it. |
| 6956:44324 6956:46003 | Your username @adab was removed on 28 Oct 2026. The time to ask for a review has passed. | The time to ask for a review has passed. |

Age Gate eyebrow and footer already matched.

## Counsel tags

The app shows no tag; the frames keep them. Frames with a visible "[COPY PENDING LEGAL REVIEW]":

- Register `407:1051`, `1625:2333` (date of birth hint).
- Create Profile `1498:2303`, `1629:2449` (picture hint and date of birth hint).
- Age Gate `5108:6626`, `5539:7264` (tag chip).
- Guardian Details `5108:6627`, `5539:7354` (small print).
- All twenty Username Review frames.

## Checks

- Standing hash 1857274486; Queue content `5794:8710` 1100x620; top-level count 2536 before and after. No top-level frame added.
- 47 frames: no visible text under 12px (logo lockup excepted), no overlapping text, no text outside its frame, no top-level frame overlapping them.
- Colours: existing variables only, plus the navy 6% card shadow noted above.

## Not matched or not compared

- **Username Review (twenty frames):** copy only. They still have the off-white background and do not show the picture, cover and other form sections of `username-review-1280.png` (not in the points). Only the desktop Entry frame `6956:44591` was looked at.
- **Username reinstated** (`6956:44271`, `6956:45602`): the "Your username is back" card has no matching string in `usernameReviewCopy.ts`, so it was left.
- **Age pages, navy panel:** headline and body keep their width and left position (the app's column is narrower and centred), and the rings keep their own arrangement.
- **Inactive and Delete (Confirm):** frame heights kept (the app centres in the viewport); button widths and spacing kept.
- **Sample values** left as drawn: dates of birth, the age sentence on Guardian Details, the password dots on Register. Figma shows empty name fields where the Create Profile screenshot shows "Ada Okafor".
- **Mobile spacing:** the footer link on Login and Register mobile sits further below the button than in the app.
- **Login desktop:** drawn at 1440, so the column positions are computed from the CSS, not copied from the 1280 screenshot. The subtitle wraps differently.
- **Illustrations:** crop and tint differ slightly from `object-fit: cover` in the browser.
- Not screenshot-compared after editing: `1625:2333` against `register-390.png`, Age Gate and Below Minimum Age mobile (only copy changed, or nothing), Flagged `6672:29235`, `6672:29251` (not changed).
- `continue-error-*.png` has no frame in this brief.
