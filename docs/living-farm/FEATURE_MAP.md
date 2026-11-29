# Living Farm — where every existing screen is in this branch

Farmer-app repo, branch `living-farm-ui`. "Old look" means the page is untouched and still works; it gets the new design in a later milestone.

| Route | Status in this milestone | Reached from |
|---|---|---|
| `/app`, `/app/home` | **New: Field home** | dock: Field |
| `/app/all` | **New: All launcher** | dock: All |
| `/app/land` | **New: Land** (sky, crop, water and soil of the chosen land) | dock: Land |
| `/app/day` | **New: Day** (sun path, week strip, the day's tasks) | dock: Day |
| `/app/weather` | new look; same data calls | temperature on Field home; All |
| `/app/market` | new look for the page and prices tab; same queries | All |
| `/app/services-near-me` | checked and refined 2026-11-28, working | All (services block, when the flag is on) |
| `/app/services-near-me/ask` | checked and refined 2026-11-28, working | from its parent page, as before |
| `/app/services-near-me/requests` | checked and refined 2026-11-28, working | from its parent page, as before |
| `/app/services-near-me/nursery/:accountId` | checked and refined 2026-11-28, working | from its parent page, as before |
| `/app/services-near-me/:family` | checked and refined 2026-11-28, working | from its parent page, as before |
| `/app/advisory` | old look, working — fixed sample text, not database rows (see DATABASE_WIRING) | All |
| `/app/schemes` | old look, working — fixed sample text, not database rows (see DATABASE_WIRING) | All |
| `/app/profile` | checked 2026-11-28: fits 320 and 393 px, no small text, tokens only; left as it is | All |
| `/app/profile/edit` | checked 2026-11-28: fits, readable, tokens only; left as it is | from its parent page, as before |
| `/app/lands` | new look; same data calls | Land: "All my lands"; All |
| `/app/lands/add` | instructions and confirm card refined; map-drawing screen unchanged | + on Field home; Land page |
| `/app/lands/:id/edit` | old look, working | from its parent page, as before |
| `/app/lands/:id` | new look; same data calls, one land per page | land chip on Field home (one land); Land page |
| `/app/lands/:id/soil` | lighter loading only; body unchanged | from its parent page, as before |
| `/app/lands/:id/ndvi` | refined: chosen land, lighter loading, larger tabs; cards unchanged | from its parent page, as before |
| `/app/diagnostics/environment` | old look, working | from its parent page, as before |
| `/app/ai-chat` | old look, working | same page as chat |
| `/app/chat` | reply card, reply actions and composer in the new look; rest old look, working | voice button → Type; All |
| `/app/community` | refined 2026-11-28 (one bottom bar, tabs, action row, translated labels), working | All |
| `/app/analytics` | refined 2026-11-28 (text size, touch targets), working | All |
| `/app/schedule` | land step and schedule view refined; crop input step still as before | Day: "Full schedule" and "Make a schedule"; task pin and chip on Field; All |
| `/app/ai-dashboard` | old look, English only, no link to it found in the app | route only |
| `/app/ndvi` | refined: chosen land, lighter loading, larger tabs; cards unchanged | All |
| `/app/videos` | refined 2026-11-28 (caption and buttons clear of the dock), working | All |
| `/app/reels` | refined 2026-11-28 (caption and buttons clear of the dock), working | video card on All |
| `/app/videos/legacy` | old look, no link to it found in the app | route only |
| `/app/notifications/settings` | checked 2026-11-28 with a service worker present, unchanged, working | All |
| `/app/crop-growth` | refined 2026-11-28 (text size, touch targets), working | All |
| `/app/growth-tracking` | refined 2026-11-28 (tabs 48 px), working | from its parent page, as before |
| `/app/proactive-alerts` | refined 2026-11-28 (text size, touch targets), working | alert pin and chip; All |
| `/app/subscription` | checked 2026-11-28 with the live plan shape; plan limits show ∞ / —; working | All; any locked item |
| `/`, `/language-selection`, `/permissions`, `/auth`, `/mobile-auth`, `/pin`, `/pin-auth`, `/set-pin`, `/forgot-pin`, `/activate`, `/choose-roles`, `/welcome`, `/roles`, `/install`, not-found | old look, working | entry flow, unchanged |
| `/provider` and its 10 children, `/customer` and `/customer/profile` | shell and provider pages in the approved look 2026-11-29 (7 provider pages rendered; customer pages share the shell, not rendered), working | role switcher, unchanged (separate shell) |

## What the old home showed, and where it is now

| Old home block | Now |
|---|---|
| Weather card with land carousel | Field home: temperature, rain chance, sun and clouds over the selected land; land picker |
| Weather schedule alerts, alerts summary | Field home: alert pin, the sentence, alert chip (same `proactive_alerts` rows) |
| Main and secondary feature tiles | All launcher, from the same feature registry and plan locks. The invented statistics on the tiles (price, trends, member and scheme counts) are not carried over. |
| Services near me block | All launcher, unchanged component |
| Video help card | All launcher, unchanged component |
| Recent activity (auto-rotating) | Not carried over: it rotated land names and static lines, no activity data. |

## Changed behaviour to check

- The floating voice-navigation button is hidden on the Field home only (it would cover the sentence card). It is on every other page as before, moved to sit just above the new dock.
- The round role-switch button (people with several roles) is in the top row on Field, Day and Land. On other farmer pages it floats just above the dock, at the left.
- The old bottom bar (Home, Community, Scan menu, Analytics, Profile) is replaced by the dock. Community, Analytics and Profile are on All.
- `HindenburgMenu` is still mounted but nothing opens it now; every working destination it listed is on All. Its links to `/app/finance`, `/app/irrigation`, `/app/solar`, `/app/help` and `/app/contact` had no routes.
- `src/pages/Home.tsx` and `src/components/BottomNavigation.tsx` are left in the repo, unused, until you confirm nothing is missing.

## Entry screens (2026-11-29)

All screens shown before the app opens now share one frame, `src/living/EntryFrame.tsx`: plain ground, a sky band behind the heading, outlined shapes, pill buttons, padding for the notch and the home bar. No logic, service call, route or stored key was changed.

| Screen | Route | What changed (look only) | What was removed |
|---|---|---|---|
| Splash | `/` | Still sky band with the tenant mark, button and version at the foot | Looping farm animation, glow, blur, grid background. `FarmingSplashAnimation.tsx` stays in the repo, unused. |
| Language | `/language-selection` | Frame, large language rows, location chip under the heading | Glass header and footer, pulsing sparkle, per-row entrance animation |
| Permissions | `/permissions` | Frame, one outlined card per permission with On/Off/Blocked under its name, 44 px Listen and Open Settings buttons | 11 px text, 28 px buttons |
| Phone number | `/auth`, `/mobile-auth` | Frame, 56 px input and button | Three drifting circles, pulsing icon, spinning sparkle (all endless), glass card, blur |
| PIN | `/pin`, `/pin-auth`, `/set-pin`, `/forgot-pin` | Frame, four separate 56 px PIN boxes; the six reset-code boxes now fit a 320 px phone | Floating card, shadow |
| Activation | `/activate` | Frame; sign-out at the foot | Floating card |
| Roles | `/choose-roles`, `/welcome`, `/roles` | Frame | Floating card, glass header |
| Install | `/install` | Frame, icon rows | Emoji pictures, gradient button |
| Not found | `*` | Frame | — |

Text moved from code into the language files (en, hi, mr): the three permission names, descriptions and spoken lines (`perm.location|mic|camera.title|body|say`) and the language screen words (`languageSelect.*`). The Hindi and Marathi spoken lines are the ones that were in the code; the Marathi lines now end with a full stop in place of a danda.

Seen, not changed:
- `LanguageConfirmDialog.tsx` keeps its in-code table of "You selected …" in 14 languages. It is deliberate (the sentence must appear in the language just picked, before that language's files exist).
- Forgot PIN shows the resend countdown with a Latin "s" for seconds.
- `PermissionOnboarding`, `MobileAuth`, `PinAuth`, `SetPin`, `InstallPWA` have older lint errors (`any`) in logic lines that this work did not touch.

## Edit land (2026-11-29)

`/app/lands/:id/edit` — the four-step form after the map (`src/components/land/EditLandWizard.tsx`) is in the Living Farm look: sky-band header clear of the notch with close and listen buttons, one column of 56 px fields, review as label–value rows, Previous/Next fixed above the home bar. The save call and the values it sends are unchanged.

- Footer buttons, the fallback land name and the listen button's spoken lines were English in code; they now use the existing `lands.wizard.buttons.*` and `lands.wizard.voice_guides.*` keys.
- Water source and irrigation choices show translated labels where a key exists. The stored value is kept exactly; if it is not one of the listed choices (or differs only in letter case) it is still shown as selected instead of a blank field.

Seen, not changed (logic):
- The location step lists states by id, but `lands.state` holds names (33 of 33 live lands, read 2026-11-29), so State and District open blank, and choosing a state would save its id into `lands.state`. Add land keeps a separate `state_id` and saves the name.
- Edit offers 'Well', 'Drip' … in capital letters, Add saves 'well', 'drip'. Live rows hold both spellings.
- 'Dam', 'Other', 'Subsurface' have no translation key. The ten crops in the crop list are English words in code. Soil type labels come from `src/lib/soilType.ts` in English.
