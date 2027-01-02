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
| `/app/ai-chat` | Living Farm look (2026-11-29) | same page as chat |
| `/app/chat` | Living Farm look throughout (2026-11-29), see "Chat" below | voice button → Type; All |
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

Fixed with approval (2026-11-29):
- State, District, Taluka and Village now open on the land's stored places. The pickers work by id, the land still stores names (as Add land does), and choosing a place clears the ones below it. A stored name that is not in the list (an old village spelling) is shown as the field's hint and saved back unchanged.
- Water source and irrigation offer the same lowercase values Add land saves. Existing rows are not rewritten; a land's current value stays selected as it is.
- An edit sends every date on the land back as loaded. Before, this form sent an empty cultivation date and last-harvest date on every save.

Seen, not changed:
- `supabase/functions/lands-api` (PUT) sets nine date columns to empty whenever a request does not include them. Any other screen that updates a land without sending them would clear them. This needs an edge-function change, which is not made on this branch.
- 'Dam', 'Other', 'Subsurface', 'Pond', 'Rainwater', 'Surface' are no longer offered on Edit (they were never offered on Add). The ten crops in the crop list are English words in code. Soil type labels come from `src/lib/soilType.ts` in English.

## Chat (2026-11-29)

The chat keeps one conversation per land (its own session, history and context) plus a General conversation. That model is unchanged; the screen now shows it.

- **Header is the land.** Crop picture, land name, and crop · stage from the same land context the welcome panel reads (`useLandChatContext`). Tapping it opens or closes "What I know about this land" at any point in the conversation. On General it shows the assistant name.
- **Land pills.** General and every land as 44 px pills with the full name (was 64×48 tiles with 9 px text cut at 7 letters). The selected pill is brought into view.
- **Opens on the farmer's land.** Without `?landId=` the chat opens on the land chosen on Field / Day / Land, else the first active land (it used to open on General). Picking a land pill also makes it the chosen land elsewhere.
- **Land context panel** (`LandContextCard`): outlined, larger text, units in place of the English words "Temp" and "RH". Three starter questions about the land are now shown; each sends its sentence as the farmer's own message through the normal send path.
- **General welcome** (`GeneralChatWelcomeCard`): the four starter topics and the questions they send were English in code; they now come from `chat.starters.*` in en/hi/mr.
- **Messages** (`ModernChatUI`): farmer bubble solid, reply outlined at full width with the companion mark above it. Removed: random bubble colours, glow, blur, the endless shimmer on every reply, avatars.
- **Thinking line**: companion mark, land name, what it is doing. Removed: blur, endless gradient bar and bouncing dots.
- **Above the composer**: advice style (organic / mixed / chemical) and the suggested next questions in one scrolling row.

Seen, not changed:
- `GeneralChatLandPicker` (asks which land a General question is about) was not rendered in this pass.
- `FarmingModeBadge` keeps its in-code first-paint words for en/hi/mr; it is documented there as deliberate.
- Reply analytics can show a token count line.
- `chat.exampleQuestion1..3` name specific crops.

## Workspace pages (2026-11-29)

Rendered after the provider restyle at 320×568 (Marathi) and 393×852 with a notch (English): business profile form, days off, equipment, requests, workspace profile, customer home, customer profile. None overflowed sideways, none had text under 12 px or a control under 36 px, none used blur. Business profile, days off, equipment and requests needed no change.

Changed (look only): the role card on the workspace home is now the sky band with an outlined picture instead of a solid shadowed block; the profile card, the service-area card and their buttons are outlined pills without shadow (`WorkspaceHome.tsx`, `WorkspaceProfile.tsx`, `ReachCard.tsx`).

Not redesigned: `/app/diagnostics/environment`. It is gated to admin roles from `user_roles`, has no link from any farmer screen, and shows internal weather-engine tables.

## One mic, one role switch (2026-11-29)

Reported from the live app: the ask panel behind the dock's centre mic was still the old row of four round icons; land details and crop schedule showed a second floating mic above the dock and a floating role-switch button.

- **Ask panel** (`LivingDock.tsx`, `living.css`): the panel is the dock's orb grown large. It names the land the question will be about (the chosen land, else the first active one — the chat's own rule), the mic is the one large action, and Photo / Type / Go by voice sit under it as outlined tiles. On open the orb rises and its rings spread once (transform and opacity only, 0.5 s, nothing loops, nothing moves with reduced motion). What each choice does is unchanged.
- **Second mic removed from view** (`AppLayout.tsx`): the voice-navigation button is now out of sight on every page until it is listening or showing its panel. It is still started from "Go by voice" in the ask panel, as on Field before.
- **Floating role switch removed** (`FarmerRoleGate.tsx`): the workspace switch now sits only in the top row of Field, Day, Land and All (`LandBar`, and added to `AllFeatures.tsx`). It no longer floats over land details, crop schedule and the other inner pages.

Measured at 320×568 (Marathi) and 393×852 (English) with the panel open: no sideways overflow, no text under 12 px, no control under 36 px, no endless animation.

## Speak a question (2026-11-29)

Before: "Speak" in the ask panel opened the old voice-command overlay. It matched spoken words to app commands (open weather, show lands); a farming question was not sent to the AI chat.

Now: Speak opens the voice sheet (`src/living/AskVoice.tsx`). The farmer speaks in the app language, the words appear live, and the finished sentence goes to the chat as the farmer's own message on the land named in the sheet.

- **Speech to text**: the chat mic's own hook, `useSpeechRecognition` (the phone's recogniser in the installed app, the browser's on the web), in the app language. No new service, no edge function.
- **Hand-off**: the dock opens `/app/chat?voiceAsk=<text>&landId=<land>`. The chat takes it once, opens that land, waits for its history, and calls its normal `sendMessage`. A spoken question and a typed one take the same path (same session, same `ai-agriculture-chat` request).
- **Answer**: the reply to a spoken question is read aloud with the same reader the speaker button uses; the reply being read shows "Speaking" beside the companion mark.
- **Thinking**: a ring turns round the companion mark and the line names the land. The Hindi and Marathi waiting words that were written in the code are gone; the line uses the language files.
- **No speech heard**: the sheet says so and offers "Try again" and "Type instead".
- **Dock steps aside**: scrolling down a long page leaves only the orb; scrolling up, or reaching the top or the end, brings the dock back.
- Voice commands for moving around the app stay under "Go by voice".

Tested with a stand-in recogniser at 320×568 (Marathi) and 393×852 (English): listening → live words → sent → chat link with the text and the land; no speech → retry; chat sent the question once on the right land. Not tested: a real microphone and the phone's own recogniser.

## Bottom bar: label spacing and names (2026-11-29)

- **Fixed**: the label sat 1 px under its icon with a 1.35 line height, so marks above the Devanagari letters (े, ि, र्) touched the icon. The label now sits 3 px under the icon, has a 1.5 line height and 2 px of head room inside its clip box (`living.css`, `.lf-dock-item`). Measured at 320, 360 and 445 px wide in Marathi, Hindi and English: no label is cut and the stack stays inside the bar.
- **Open, owner's decision**: the names. Marathi शेत and जमीन (Hindi खेत and ज़मीन) mean the same thing to a farmer, yet they are two different buttons. The old app's bar was होम · समुदाय · विश्लेषण · प्रोफाइल. Choices shown to the owner: A आज · कामे · जमीन · सर्व, B होम · कामे · जमीन · सर्व, C शिवार · कामे · जमीन · सर्व. Names are not changed until he picks.

Names decided by the owner (2026-11-30): माझे शेत · कामे · पाहणी · सर्व (Hindi मेरा खेत · काम · जाँच · सभी; English My Farm · Work · Check · All). Only the four `living.dock.*` words changed, in en/hi/mr; routes, icons and screens are the same. All candidates were measured in the bar at 320 and 360 px and none was cut.

## Old-style sweep, services upfront, wiring (2026-11-30)

**Farm services brought to the first screen.** Before, "Services near me" was only a block at the bottom of the All screen. Now, when the tenant's farm-services switch is on:
- My Farm shows a pill beside the advice ("Services near me", with a count when a provider's answer waits);
- the full card (four kinds of work with the most providers nearby, and "My requests") sits directly under the first screen of My Farm;
- the same card is first on the All screen, above the feature tiles.
The card itself is restyled (outlined, no blur, no text under 12 px). `FarmServicesHomeBlock.tsx`, `FieldHome.tsx`, `AllFeatures.tsx`. What the card loads and where it links are unchanged.

**Sweep of pages still carrying the old look.** In the parts used by Schedule, Add land, Soil report, Satellite, Crop growth, Community, Profile, Alerts, Land details, Weather, Market, Analytics, My lands, Subscription and the All screen (62 files): blur removed, decorative gradients replaced by their flat colour, drop shadows removed (a border is added where the element had none), 9–11 px text raised to 12 px. Fades over photos (to black / transparent) are left as they are. The base card and the main buttons (`ui/card.tsx`, `ui/button.tsx`) no longer carry a drop shadow or grow on hover; the tenant's button gradient token is kept.

Rendered after the sweep at 360×740 in Marathi with empty data: My Farm, All, Schedule, Add land, Soil report, Satellite, Crop growth, Community, Profile, Alerts, Weather, Market, Analytics, My lands, Subscription, Land details. None crashed, none overflowed sideways, none had text under 12 px or blur.

**Wiring audit (how a farmer reaches each screen).**
- From the bottom bar: My Farm, Work, Check, All, and Ask (centre).
- From All: every feature in the registry that the tenant has on, plus Videos, Advisory, Notification settings, Subscription, and farm services.
- Routes with no link from any screen: `/app/ai-dashboard`, `/app/videos/legacy`, `/app/growth-tracking` (a second address for Crop growth), `/app/diagnostics/environment` (admin only).
- Reached only from inside another screen: Soil report and Satellite (from a land), My service requests (from the services card), Profile edit (from Profile).

Two links corrected (2026-11-30):
- Check screen, "Water in the root zone" band: opened the weather page; now opens that land's satellite page (`/app/lands/:id/ndvi`). The sky band above it still opens weather.
- Work screen, "Full schedule": opened the list of all lands' schedules; now opens the chosen land's schedule directly (`/app/schedule?landId=<land>`; `Schedule.tsx` reads the land once and shows its schedule). "Make a schedule", shown when the land has none, still opens the schedule page as before.
- Work screen, "Make a schedule" (shown when the chosen land has none): now opens that land's crop form directly (`/app/schedule?landId=<land>&new=1`), the same step as picking the land from the list.

**Crop photos and crop picker (2026-11-30).**
- Photos: 112 crop photos (256 px WebP, 1.3 MB in all) are shipped with the app in `public/crop-icons/v1/{crop id}.webp`, one per row of `crops`, named by the crop's id. `CropImage` shows the shipped photo first, then the same path in the `crop-icons` storage bucket (for crops added after a release; the bucket does not exist yet), then the stored emoji.
- Crop picker (`CentralizedCropSelector`, used by Schedule crop step, Add-land confirm card, and both intercrop pickers): rebuilt in the Living Farm look. Group tiles show a four-photo tile made from that group's own crops and the number of crops. Crop tiles are a large photo with the name in the app language and the English name under it. The chosen crop has a primary border, tint and tick.
- Search now looks across all groups and matches the English, Hindi and Marathi names.
- Groups and active crops are read once when the picker opens (same tables and filters as before; one crops query instead of one per group).
- Groups with no active crop are not shown (14 of 20 groups on 2026-11-30); they appear on their own when a crop is added to them.
- A "Back to all groups" pill is always shown inside a group (the Schedule and intercrop screens had no way back before).
- Removed from the picker: the "Hot" badge, which was set from four crop names written in code, and the raw season word under two crops.
- `onSelect(cropId, cropName, localizedName, englishName)` is unchanged.
- Space on the crop step (2026-11-30, after a phone check): while the crop is being chosen on the Schedule screen, the form covers the app header and the bottom bar and uses the whole screen; the land strip with its back button stays. After a crop is chosen the header and bottom bar are back as before. Inside the picker the back button and the search share one row, and the group name scrolls away with the list.

**Second flat-look pass over every reachable file (2026-12-01).**
- Scope: all 302 component and page files that the app can actually reach from `main.tsx` (found by following imports), except `components/ui`, `living`, and the video and reels viewers. The first sweep had skipped chat, voice, identity and service folders.
- 69 files: blur removed, decorative gradients made flat, drop shadows removed (a border added where there was none), 9–11 px text raised to 12 px. Fades over photos and maps were left.
- Decorative endless animation removed: menu badge, suggestion dot, recent-activity dot, climate alert icons, empty-schedule calendar, two dots on the old Home page, the online status dot, and the three spinning rings on the schedule loading screen (now one still icon tile, the step text, step dots and the small spinner).
- Kept on purpose: loading placeholders and spinners, listening and speaking indicators, the walkthrough highlight, and the crop-stage figures that already stop for reduced motion.
- Fixed palette colours (yellow, green, amber, emerald) and 8 px text in 9 files changed to theme tokens.
- Old-style files that nothing imports any more were not touched: `BottomNavigation`, `FloatingActionButton`, `WeatherWidget`, `WeatherHeroCard`, `ModernScheduleCard`, `ModernTaskCard`, `NDVIMapView`, `NDVITrendChart`, `NDVIAlertBanner`, `LandSpecificChatTab`, `VarietyDetailCard`, `LandFormDialog`, `WeatherMap`, `SyncButton`, `AppLoadingProgress`, `ConnectionStatusIcon`, `SatelliteWaterLayerPanel`.

**Schedule, crop details step (2026-12-01).** `CropDateInput` restyled in the Living Farm look, logic untouched: the chosen crop is shown with its photo and a two-step bar (variety, planting); every section uses outlined cards, pill inputs and `lf-*` text sizes; the footer is one pill action per step. Two English fragments written in code ("d ago", "% area") now come from translations, and 13 strings that had no entry in any bundle (they showed English in every language) were added to en, hi and mr. Not changed here: `VarietySelector`, `MultiIntercropSelector`, the consent dialogs.

**Schedule: variety list, intercrop picker, past-date consent (2026-12-01).**
- Variety data checked first (read-only, 694 active seed varieties across 66 crops): name in Marathi and Hindi 90%, releasing institute 100%, yield potential 82%, duration 60%, state suitability 64%, recommended flag 11%, season 43%; seed rate and spacing 0%; sellers 0 rows.
- `VarietySelector` rebuilt: one row per variety with name, institute, duration, yield potential (rounded), "suits my area" and "recommended". The crop's own name at the start of every variety name is dropped (it is already in the header). Pills: for my area / all varieties (same `state_suitability` rule as before) and a display-only sort (suggested, short duration, high yield). Tap a row for the detail sheet, as before.
- `VarietyDetailSheet`: outlined cards, larger text, pill action; yield uses the translated unit.
- `MultiIntercropSelector`: its three-language word table written in code moved to `schedule.intercrop.*`; crop photo on the chosen and added intercrops; picker is full screen like the crop step.
- `BackdatedConsentDialog`: outlined, larger text, pill actions. The variety-method consent prompt inside `CropDateInput` was not changed.
- `VarietyMethodConsentDialog` (2026-12-01): outlined, larger text; "Change method" is now the filled main button and "I understand the risk" the outlined one; its seven strings, which were in no bundle, added to en, hi and mr. Which button does what is unchanged.
- Nothing runs off the side (2026-12-01): the land strip on the Schedule form no longer has a sideways-scrolling chip row (its scrollbar showed on some phones and the last chip was cut). Land name and area sit on the first line; place, soil and water wrap on the second. The variety area and sort pills wrap instead of scrolling. Land name and institute wrap instead of being cut with dots.

**Variety step: full screen, one small header, filters (2026-12-01).**
- `CropDateInput` is now mounted on `<body>` at the same level as sheets and dialogs, for every step. It covers the app header and bottom bar, and its own sheets, dialogs and calendars still open above it. After a crop is chosen, the land strip is replaced by one row: back, crop photo, crop name with the land name under it, Change, and the two-step bar.
- Data check for filters (694 active seed varieties): seed type 76% (417 open-pollinated, 78 hybrid, 20 clonal, 5 landrace, 4 GM), season 43%, 294 varieties have at least one positive resistance row (R, HR or MR), water demand 16%, soil and climate suitability 5% (not offered).
- `VarietySelector`: "Filter and sort" button opens one sheet with sort, season, seed type, resists disease / pests / stress and recommended only. Each option is shown only if this crop's list has it. Rows also show seed type and a resistance mark.
- New read: `useVarietyResistanceSummary` reads `variety_resistance` once for the crop's list (variety id, threat type, level; positive levels only). `variety_class` added to the variety select.
- Variety step tightened (2026-12-01, after a phone check): the label row is gone; search and a round filter button share one row; the area pills are the only second row. On a 393 x 852 screen the first variety now starts 179 px from the top. `CropImage` no longer resets its loaded flag in an effect: a photo already in the cache could finish loading before that reset ran and the emoji then stayed for good (seen in the step header).

**Crop photos show at once (2026-12-01).** Cause of the delay seen on a phone: every crop tile made its own request (36 at once when the Fruits group opened) and showed the emoji until its photo arrived. Now one sheet, `public/crop-icons/v1-sheet.webp` (112 tiles of 96 px, 182 KB, about 4 MB once decoded), is fetched when the first crop screen loads and every tile is painted from it. Large crop tiles then swap in the full 256 px photo; small icons, group tiles and headers use the sheet only. On data-saver or 2G the full photos are not fetched. The emoji now shows only for a crop with no photo. Rebuild the sheet after adding photos: `python3 scripts/build-crop-photo-sheet.py` (also rewrites `src/components/crops/cropPhotoSheet.json`).

**Schedule: one planting method picked for the farmer, land picker, dates (2026-12-01).**
- Planting step: when the crop (and crop cycle, if the crop has more than one) has exactly one planting method with a full stage calendar, `CropDateInput` now selects it the same way a tap does (`applyMethod`). Before this the sowing-date question showed the wrong wording until that single option was tapped. It does not pick a method when: a saved draft is being resumed, there are two or more methods, the cycle is not chosen yet, the method list is loading or failed, or the variety marks that method "not recommended" (the farmer still sees the warning and taps). Real data checked first (read-only): 22 crops have exactly one method with a full calendar; rice has 6; sugarcane plant cycle has 2 (waits for a tap), ratoon cycle has 1 (picked); 87 crops have no method (nothing changes for them). No crop-specific code.
- Step header: the land, variety and date line under the crop name stays on one line and ends with dots when long.
- Dates: `formatFarmerDate` asks for Latin digits (`numberingSystem: 'latn'`) so a date no longer mixes digit styles. This changes the digits only for Marathi, Bengali, Assamese and Urdu dates; month names stay in the farmer's language.
- `LandSelector` rebuilt in the Living Farm look: one card per land with the photo of the land's current crop (`current_crop_id`; tree tile when none), land name, crop and area, then place, soil, water, irrigation and survey number. A land with a schedule shows "AI schedule ready · crop" on its own line, then View (filled), Edit and Delete (round, 44 px). A land without one shows one "Create schedule" button (the duplicate is gone). Add land is a dashed pill. Removed: animation library use, crop-name-based emoji icons. Tapping, delete confirmation and the schedule read are unchanged.

**Schedule result screen rebuilt (2026-12-01).** Living Farm look for `CropScheduleView` and everything it shows: `ScheduleSummaryBar`, `CurrentStageHeader`, `ClimateAlertBanner`, `TaskStatisticsWidget`, the task cards in `FarmerTaskTimeline`, `TaskCompletionSection`, `StagePhaseBadge`, `ProductRecommendationCard`, `VideoHelpButton`, and the stage view (`CropStageTimeline`, `StageGrowthTree`). Outlined cards, soft icon tiles, pill buttons of 44 px or more, `lf-*` text sizes, theme tokens only. Task reading, completion, photo, edit, read-aloud, video and the stage view work as before.
- Top bar: crop photo, crop name in the farmer's language, land and variety, farming type, sowing and harvest dates. The crop is found from the schedule's crop name in the crops master, else from the land (`current_crop_id`, else the crop of its resolved stage).
- The crop stage word stored on the land (`germination`, `grand_growth`) is shown translated through `schedule.graphical.stages.*` (new helper `src/lib/stageLabel.ts`, also used by the stage view).
- Weather card: values as small tiles with their names (rain, temperature, humidity, water loss, dry air); risk levels translated (`schedule.climate.levels.*`). The "AI Active" badge was removed.
- Counts above the tabs: a task due today now counts as upcoming, not overdue (it was counted overdue because its date is midnight; the task cards already used past-and-not-today).
- Dates in the task list use Latin digits. Task priority `critical` now has a translation (it showed the English word).
- Product and labour card: its Hindi/Marathi/English words written in code moved to `schedule.products.*`; icon tiles now draw (the old gradient classes had no background, so the white icons did not show); "₹" was printed twice. Not changed: the product-name, product-type and method word tables and the rule that changes a spray method for solid fertilisers — that rule is agronomy, for review.
- "See Video" was English in every language; now `schedule.task_card.watch_video`.
- Removed looping animation: the current-stage pulse and the leaf sway in the stage view. One duplicated "completed" badge removed from a done task.
- Land picker: lands are now passed with `current_crop_id` and `stage_uuid` (they were dropped when Schedule mapped the lands, so the photo added earlier never showed in the app). The photo comes from the crop id, else the stage's crop, else the stored crop text matched in the crops master.

**Schedule screen: tasks get the height (2026-12-02).** The schedule's own header is now one row and the rest scrolls away with the page.
- Header (sticky): back button, crop photo, crop name, land and variety, and one view button that opens the other view (calendar or growth β). Measured on a 393 × 852 preview: 61 px, was 169 px; on 320 × 640: 61 px, was 190 px. The app's own top bar is unchanged.
- `ScheduleFieldCard` (new) replaces the stage card, weather card and progress card: stage, temperature, rain and any alert as wrapping chips, then "done/total" with a bar (tap for details), crop photo and refresh. Details: farming type, sowing and harvest dates, full variety, every weather value, and the streak (`TaskStatisticsWidget embedded`). The stage-mismatch note stays visible, not in the details.
- Alert rules moved unchanged into `src/lib/climateAlerts.tsx`; `ClimateAlertBanner.tsx` now holds the climate type and the value tiles.
- Counts for the chosen tab are one row of chips under the tabs; the list's own heading was removed; the date rail is narrower.
- Stage view: the same field card on top; the stage card is shorter and shows photo/refresh only when no field card offers them.
- Marathi: "variety" was translated as "विविधता" (diversity) in `schedule.schedule_card.variety*`; now "वाण".
- `CurrentStageHeader.tsx` is no longer used (kept, not deleted).

**Schedule: one scroll only (2026-12-02).** An open task card had its own scroll box (height capped to the screen), so the screen had two scrolls and the inner scrollbar took width. Now the card grows inside the page's one scroll; opening it brings its top just under the headers. The bar measuring (`measureObstructions`) now counts the app top bar and the schedule's sticky header together, and looks a few points up for the floating bottom bar, so an opened card or the "date you did this work" section is not hidden under a bar. The date line on the left is 4 px narrower and step rows a little tighter, for more text width.

**Crop growth page rebuilt (2026-12-03).** `/app/crop-growth` (`CropGrowthTracking`, `CropGrowthAnalysisCard`, `CropGrowthAlerts`, `CropGrowthHistory`) in the Living Farm look: one-row header, land pills that wrap (no sideways scroll), outlined cards with icon tiles, 44 px buttons, `lf-*` text sizes. Data reads, photo capture, mark read / done and "Analyze" are unchanged.
- The plain advice to the farmer now comes first in the result, before status, issues, forecast and actions.
- Stored codes are translated instead of shown raw in English: risk and priority levels (`cropGrowth.levels.*`), issue severity, on-time / late (`cropGrowth.deviation.*`), alert kind (`cropGrowth.alertType.*`), "Processed / Pending", "Unknown" stage.
- Dates use `formatFarmerDate` (they were English: "Dec 2, 2026", "2 hours ago").
- Removed: the eye button on a history row (it only wrote to the console) and the bulb emoji.
- Live data on 2026-12-03 (read-only): 6 uploads, 0 analyses, 0 alerts — so the result and alert cards were checked with sample data only.

**Alerts page and analytics page rebuilt (2026-12-03).**
- `/app/proactive-alerts` (`ProactiveAlerts`, `AlertEvidenceSection`): one-row header; summary line with a chip per urgency; land filter as wrapping pills with the crop photo (was a sideways row of cards with a crop emoji); alert cards with icon tile, a land block (crop photo, land, crop, area, satellite reading), 44 px buttons. Fixed: the priority chip text was white on a pale chip (unreadable); numbers and "3 hours ago" used Devanagari digits while the rest of the app uses Latin; watering urgency `MONITOR` had no translation; "✅" removed from the Done label. Removed framer-motion from both files (entry animation, pulsing rail, growing wash and meter). Not changed: which alerts load, sorting, mark seen / done / dismiss, germination, harvest and "I watered" answers, share text, the NDVI tint rule. The land pills no longer show the NDVI value (it stays on each alert card).
- `/app/analytics` (`Analytics`, `AnalyticsSections`, `LandSelectorRail`): one-row header; land chooser as wrapping pills with crop photo (the satellite thumbnail on each land card is gone); expected harvest and income first as wide tiles; land cards with crop photo; section cards with bigger text and tiles; dates as "1 Dec 2026" and numbers in Latin digits (`latnLocale` in `lib/analytics/formulas.ts`). No figure is computed differently. `ForecastChart.tsx` is not used by any screen (left as is).

**All features page regrouped (2026-12-03).** `/app/all` now shows the features in four blocks instead of one long grid: farm and work, field information, market and learning (each a card of tiles), then nearby services, three video covers with a "see all" button (no sideways scroll), and account as rows. Blocks come from each feature's `category` in `featureConfig.ts`; tenant switches and plan locks apply as before. Fixed: the crop growth tile showed the raw key `fab.cropGrowth` (key added in en/hi/mr); the video block's words now come from `living.all.*`. `VideoHelpCard` is no longer used by this page. Audit of every route: `docs/living-farm/UI_AUDIT.md`.

## Provider workspace: home, requests, nursery shop (compact)
- `pages/provider/ProviderRequests.tsx`: four counters at the top (new, booked, waiting, earlier) choose which kind shows; cards are shorter; earlier requests are one line each, 10 at a time, and open for stars and words. Answers, cancel, done and rating calls are unchanged.
- `pages/provider/ProviderNursery.tsx`: each plant is one short card with its stock bar; tapping opens photos, stock and buttons (one plant open at a time; a single plant shows open).
- `pages/provider/ProviderHome.tsx`, `components/identity/ReachCard.tsx`: smaller availability card, listing row, two tiles and area card.
- `components/provider/ProviderUi.tsx`: shared header, `Panel`, `NavRow`, `StatusBadge` made compact (used by every provider page and the farmer's services pages).
- `lib/providerText.ts` (`numberLocale`), `lib/farmServicesText.ts`: money, dates and amounts show Latin digits in every language.
- New keys: `provider.requests.tabs.*`, `provider.requests.showMore` (en, hi, mr).

## Farmer side: my service requests and services near me (compact)
- `pages/services/MyServiceRequests.tsx`: three counters (sent, booked, earlier) choose which kind shows; the four steps are one thin bar with the step's name; call and cancel share a row; earlier requests are one line each, 10 at a time, opening to the stars. The farmer's own stars card sits on the earlier tab. Server calls unchanged.
- `pages/services/ServicesNearMe.tsx`: every kind of work is a small tile, three in a row, all visible; providers near show as a number on the picture. The "see all" step is gone.
- New keys: `farmServices.requests.tabs.*`, `farmServices.requests.showMore` (en, hi, mr).

## Alerts page: one alert open at a time; error screens write to the health log
- `pages/ProactiveAlerts.tsx`: every alert is a short card (what, urgency, when, land, two lines of the message); tapping opens it. The most urgent is open at first. "Read aloud" moved into the row of actions. Alert actions and data calls are unchanged.
- `components/ErrorBoundary.tsx`, `components/RouteErrorBoundary.tsx`: the error screen is reported to `system_health_events` (sources `error-screen`, `route-error-screen`) through the existing `lib/observability`.
- `components/crop-growth/CropStage3D.tsx`: the bed radius is never below zero (canvas crash logged on 2026-12-04 when the box had no width).

## Brand bar on the first screens only; inner pages have one top row
- `components/AppLayout.tsx`: the brand bar (logo, name, plan badge) shows on Field, Day and Land. Every other page has no brand bar: its own row is the only top row, and the listen and language buttons float at its end (`.lf-util`), leave on a downward scroll and return on an upward one.
- `living/living.css`: `.lf-inner` (sets `--app-header-h` to the phone's top inset), `.lf-pagebar` (a top row keeps the buttons' corner free; sticky rows do it by themselves), `.lf-pagetop` (a page with no top row starts below the buttons).
- `components/header/BrandLoader.tsx`: the loading state between pages is a small pill with the tenant's logo and name (`PageLoader` in `App.tsx`).
- Not changed: the provider and customer workspaces (`WorkspaceLayout`), chat and the land-map screens.

## Sign-out no longer leaves the app without a sync record
- `services/localDB.ts` `clearAll()`: after clearing the stores it writes the default sync record again (before, the record came back only on the next app start).
- `components/sync/SyncStatus.tsx`, `components/ConnectionStatusIcon.tsx`, `components/sync/SyncButton.tsx`: keep their defaults when there is no record. Test: `components/sync/__tests__/SyncStatus.test.tsx`.

## Refused browser reads moved to lands-api (batch 1)
- `hooks/useWeather.ts` (farm location for weather) and `hooks/useLandStage.ts` (the land's resolved crop stage) read the land through `landsApi.fetchLands()` instead of a direct read of `lands`, which the database refuses for the farmer app.
- Still direct (see the session report of 2026-12-04): sync service, subscription page, crop-growth history, satellite chips, analytics tasks and soil, land dialogs, chat context.

## Provider forms: compact choice tiles, footer button flush on the navigation, readable badges
- `components/provider/ProviderUi.tsx`: `TileGrid` (three across = icon over name, two across = icon beside name), the page footer (sticks at the end of the scroll area with the strip under it filled; the page drops its own bottom padding when it has a footer), `PrimaryAction` (48 px; grey when it cannot be pressed), `StatusBadge` busy tone (words in the page text colour), `Question`.
- `pages/provider/ProviderServiceForm.tsx`: kinds of work three across, nine before "see all".
- Used by every provider form and by the farmer's ask-for-work and provider-list screens.

## Every popup and card; the land screens (2026-12-06)
- `components/ui/dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `drawer.tsx`: one modern base for every popup. A dialog is a rounded card with a margin, never taller than the screen; buttons stack on a phone at 48 px; bottom sheets and drawers have rounded tops and respect the phone's bottom inset; the close label follows the language.
- `components/ui/card.tsx`, `badge.tsx`: flatter, rounder cards with tighter padding; badges at 13 px with no shadow.
- `components/farm-intelligence/*`: the land page's farm-intelligence block is a heading with flat panels (water bar with trigger mark, spray hours that fit the width, risk chips at 44 px, rain timeline). The irrigation urgency is shown in the farmer's language.
- `pages/LandDetails.tsx` (tabs wrap; delete dialog), `pages/LandManagement.tsx` (filters wrap), `components/land/AnchorClarificationCard.tsx`, `ReviewCard.tsx`, `AreaDisplay.tsx`, `SmartLandConfirmCard.tsx`, `LocationPickerSection.tsx`, `SeasonMonthPicker.tsx`, `CropSelectionCard.tsx`: text sizes, tap sizes, corners, no sideways rows.
- Not rendered anywhere (left untouched): `LandCard.tsx`, `CropManagementDialog.tsx`, `LandFormDialog.tsx`, `NDVIAlertBanner.tsx`, `SeasonPicker.tsx`.

## 2026-12-06 — Satellite page, soil report, top-row reserve
- `pages/NDVIAnalysis.tsx`: land chooser wraps (44px pills, first 4 lands with the chosen one, the rest behind one button — `common.showMore` / `common.showLess`); area unit from `alerts.acres_short`.
- `components/land/sky/*`: satellite visits and map layer chips wrap; small text to `lf-cap`; corners to `rounded-2xl`. The map's day strip stays a sideways timeline.
- `pages/SoilHealthReport.tsx`, `components/soil/*`: depth chips wrap at 44px; text/corner tokens; all numbers and dates in Latin digits (`numberingSystem: 'latn'`).
- `living.css`: the floating-buttons reserve is now only on rows that carry `.lf-pagebar` (was every sticky header, which narrowed the rows under the title). `.lf-pagebar` added to the top row of Analytics, NDVI, Crop growth, Lands list, Land details, Market, Alerts, Community, Soil report header and PageShell sticky header.
- Not rendered anywhere, left as is: `soil/SoilReportBanner.tsx`, `soil/NutrientCard.tsx`.

## 2026-12-06 — Add-land fallback wizard
- `pages/AddLand.tsx` shows `SmartLandConfirmCard` to farmers; `ModernLandWizard` is only the rollback screen (`localStorage smartLandConfirm = off`).
- `components/land/ModernLandWizard.tsx`: animation library removed; short step bars + step name; ownership tiles are buttons with theme icons (no emoji); 48px pill buttons; review rows wrap.
- `components/land/CropSelectionCard.tsx` (used only by the wizard): animation library removed; compact one-row chooser.
- `MapControls.tsx`, `FieldChip.tsx`, `GoogleMapBoundaryDrawer.tsx`: small text and corner tokens only.

## 2026-12-06 — Community page, schedule small cards
- `components/community/CommunityTabs.tsx`: five equal tabs, each with icon and name (was name only on the open tab); real tab roles; no animation library.
- `pages/CommunityPage.tsx`: tab change is instant (slide animation removed).
- `components/community/CommunityGroups.tsx`: compact — pill search and create button, crop groups as two-column rows, group rows smaller; no animation library.
- `PostCard`, `QuickPostCreator`, `CommunityHeader`: 44px tap sizes. `lib/relativeTime.ts`: Latin digits. `CommentsSheet`, `GroupChatSheet`: time via `relativeTime` in the app language (was English from date-fns).
- NOT changed: `TrendingTopics.tsx` shows a fixed sample list (MOCK_TRENDING), not real data — waiting for the owner's decision.
- Schedule small cards/dialogs (VideoCard, VideoHelpDialog, FarmingTypeDialog, RescheduledNotice, TaskActionDialog, WeatherScheduleAlerts, BackdatedConsentDialog, ScheduleLoadingOverlay, ScheduleSummaryBar, ScheduleReviewDrafts): text/corner tokens, typed colours to theme tokens. Not rendered: ModernTaskCard, ModernScheduleCard, TaskCard, IntercropSelector (unused).

## 2026-12-06 — Market: shop, orders, sell
- `components/marketplace/ProductGrid.tsx`: two products per row on phones (was one), compact card; every word from i18n.
- `OrderManagement.tsx`, `ProductList.tsx`: compact outlined rows; date via `formatFarmerDate`; status via `market.order.status.*`.
- `ProductDetails.tsx`: popup scrolls on phones (the add-to-cart button was cut off), smaller picture, 44px tabs and quantity buttons; i18n.
- `ShoppingCart.tsx`, `AddProductDialog.tsx`, `CategoryFilter.tsx` (wraps), `SellerDashboard.tsx` tabs 44px.
- `market-intelligence/MarketPriceIntelligence.tsx`: 44px segment buttons. `hi`/`mr` `market.json`: Devanagari digits in six strings changed to Latin digits; 18 new `market.ui.*` keys in en/hi/mr.
- Known, not changed: add-product popup has no form yet; Edit/Delete on a seller's product and "View details" on an order have no action.

## 2026-12-06 — Subscription page
- `pages/SubscriptionPage.tsx`: plan cards collapse (name + price always visible; one open at a time, the farmer's own plan first); 44px cycle buttons; no shadows.
- `components/subscription/UsageMeter.tsx`: bar track is `bg-muted` (was the secondary colour, which read as a full bar at zero use).
- `components/subscription/UpgradePrompt.tsx` (not rendered anywhere today): flat card, all words from `profile.subscription.locked_*` / `view_plans`; the fixed "Plans starting at ₹99/month" line removed.
- Small subscription chips/banners: text and corner tokens.
- Not changed: plan names 'Kisan' / 'Shakti' / 'AI PRO' are typed in code for icons and tones; payment status and method show the stored text.

## 2026-12-06 — Weather page: data as pictures
- New `components/weather/WeatherCharts.tsx` (plain SVG, no chart library): `HourlyCurve` (temperature curve + rain-chance bars, tap an hour), `SunArc` (sun's position between sunrise and sunset), `LevelMeter` (three steps), `MmBars` (millimetre values on one scale).
- `components/weather/SevenDayForecast.tsx`: the week as one chart (seven columns: icon, high–low bar on a shared scale, rain bar, rain chance; tap a day for details). Day de-duplication and date labels unchanged. The separate rainfall card is merged into it.
- `components/weather/LandAgronomyPanel.tsx`: watering verdict with water loss / useful rain / rain bars; disease risk and crop stress as level meters. Same stored values and the same tone rules as before.
- `components/weather/FarmingRecommendations.tsx`: three tiles in one row (was a sideways row). No animation library in these files.
- `pages/Weather.tsx`: uses the pieces above; no data or location logic touched (`useWeather`, `useLandWeatherState` calls unchanged).
- `weather.farming.unavailable` added to en/hi/mr (the key was missing, so English showed in every language).

## 2026-12-06 — Shared trend chart; market price trend
- New `components/charts/TrendChart.tsx`: one value over time as plain SVG (line, soft fill, optional low–high band, highest/lowest dots, slide or tap to read a point, arrow keys). No chart library.
- `components/market-intelligence/PriceComparisonChart.tsx`: uses TrendChart (was recharts with 10px axis text); days sorted oldest to newest; the day's min–max rate shown as a band when stored; a typed state name removed from the non-embedded header; 44px buttons.

## 2026-12-06 — Analytics cards as pictures
- New `components/charts/Ring.tsx` (share of a whole as a ring).
- `components/analytics/AnalyticsSections.tsx`: money card draws cost (spent + still to spend) against the expected income range on one rupee scale, and the harvest estimate as a low–high bar with the estimate marked; water card draws crop use and rain today as bars (soil shortage stays a number, it is not a per-day value); tasks card shows completion as a ring. Same stored values; no calculation added beyond spent + remaining for the bar length.

## 2026-12-06 — Crop price sheet on the shared chart; profile tokens
- `components/market-intelligence/MarketCropDetailSheet.tsx`: price trend drawn by `TrendChart` (tap to read a day); market comparison as plain bars with the name and rate above each bar; dates in the app language with Latin digits. Chart library no longer imported in this folder.
- `components/market-intelligence/PriceComparisonChart.tsx`: now plots one point per day through the existing `aggregateDaily` (average rate, min–max band), the same summary the sheet draws.
- `pages/Profile.tsx`, `pages/ProfileEdit.tsx`, `components/profile/*`: text and corner tokens only.
- Video reels left as is: white text on the dark video is intended.

## 2026-12-06 — Market prices tab: crop pictures, compact rate rows, faster start (app side)
- `market-intelligence/MarketPriceCard.tsx`: compact row with the crop's own picture and name from the app's crop table (`resolveCrop`, `CropImage`, `useCropNames`); the Marathi-category emoji map removed.
- `CropChips.tsx`, `MarketCropDetailSheet.tsx`: crop names in the app language (value sent to the server unchanged).
- `MarketPriceIntelligence.tsx`: crop lists start loading at once instead of waiting for the lands call; no animation library on the stats strip; dates in the app language.
- Audit evidence (2026-12-06): `market-price-intelligence` edge function, last 24 h: 28 calls, median 4.95 s, p95 15.7 s. `market_prices`: 188,647 rows, 2025-12-08 → 2026-12-06, months with data: Dec, Jan, Feb, May, Jun, Jul, Nov, Dec (Mar, Apr, Aug, Sep, Oct missing). Only 44 of 186 feed crop names match the crop table. Units mixed (quintal 174,689 rows, pieces 13,958). History call caps at 1000 newest rows per period. Server-side fixes NOT applied — waiting for approval.

## 2026-12-06 — Market: crop price record analysis (app side; server part STAGED, not applied)
- `market-intelligence/AISellingAdvisor.tsx`: rebuilt. Shows the selected crop's month-wise usual rate as bars (highest and lowest month marked, months without data shown), latest 7-day direction, best markets now, and how much record stands behind it. All numbers come from the server; the AI text is only the explanation. An answer in the old shape shows "not available right now".
- `hooks/useMarketPriceIntelligence.ts`: `AIAnalysis` is the new calculated shape; `getAIAnalysis` sends the app language. Raw history is no longer sent to the server.
- `market.analysis.*` keys in en/hi/mr.
- STAGED, waiting for approval: `supabase/migrations/STAGED_20261206153000_market_crop_price_profile.sql` (read-only function, service role only) and the matching `market-price-intelligence/index.ts` change (NOT in this branch yet; handed to the owner as a file).

## 2026-12-07 — Market prices tab: compact top bar
- `market-intelligence/MarketPriceIntelligence.tsx`: the top is two short rows — produce/livestock switch + search + refresh, then the crop chooser + one Filters button. Crop type and market distance moved into a bottom sheet; what is switched on shows as removable chips. The three-number strip is gone (total stays on the list header, each distance group shows its own count). Same handlers and server calls as before.
- `CropGroupButtons.tsx`: `variant="pills"` for the sheet.

## 2026-12-07 — First-run tour rebuilt; audit of what is still old
- `components/onboarding/FeatureWalkthrough.tsx`: rebuilt for the Living Farm home. Six steps (welcome, weather chip, Day, Land, Ask, All), every word from `tour.*` in `en.json` / `hi.json` / `mr.json`, read aloud in the app language. Was ten steps written for the old Home page with the text of three languages typed in the code, English titles, and a Next button whose label was not visible. No animation library.
- `mr` bundles: the letter in "ॲप" was stored as two code points that drew a dotted circle on screen; 18 strings corrected.
- `subscription.gate.quota_exceeded` / `feature_unknown` added to en/hi/mr (the toast showed English).
- Audit by import reachability (664 files reachable from `main.tsx`): `pages/Home.tsx` and its home cards are not routed (FieldHome is the home). Still old and live: chat cards (other session), `HindenburgMenu`, `PWAInstallBanner`, voice hint/mic overlays, `ReelsPage`/`VideoReelsViewer`, `AIScheduleDashboard` + `MarketingInsightsDashboard`, `ErrorBoundary` English strings, `VarietySubmitDialog`. `CropPhotoCapture` renders clean already (small text sizes only).

## 2026-12-07 — Helper robot ("Farm Friend") and page guides for the Living Farm UI
- New `src/living/helper/`: `RobotFace` (original SVG, theme colours, mouth opens while talking), `guides.ts` (page → parts to point at, by `data-guide` words), `helperStore` (voice on/off, pages already offered, home tour done; persisted as `ks_helper_v1`), `GuideOverlay` (dim + spotlight + robot card, spoken aloud), `HelperButton` (corner button, one-time offer bubble, help sheet).
- The robot replaces the speaker button in the floating corner (inner pages) and in the home header. Help sheet: explain this page (when it has a guide), read this page aloud (same reader as the old speaker, now `hooks/usePageReader.ts`), ask a farming question (opens the dock's Ask panel via the `living:ask` event; chat page where there is no dock), show the whole app again, voice on/off. Greets aloud with the page name on open.
- Home tour = the home page guide (robot, land picker, field picture, weather, today's advice, Ask, bottom bar, language), started by itself on a farmer's first home visit. Other pages with a guide: the robot offers once per page in a bubble.
- Guides: home, day, land, all, market, weather. `data-guide` words added to FieldHome, LandBar, LivingDock, DayView, LandCore, AllFeatures, Market, MarketPriceIntelligence, Weather, SevenDayForecast, LandAgronomyPanel.
- Removed: `components/onboarding/FeatureWalkthrough.tsx`, `hooks/useFeatureWalkthrough.ts` (old tour). Text: `helper.*` in en/hi/mr root bundles; `tour.steps` removed.
- WorkspaceLayout (provider/customer workspaces) keeps the speaker button.

## 2026-12-07 — The sun in its natural colour, with cloud
- New `src/living/sunLook.ts`: the sun's colour from its height in the sky (progress between sunrise and sunset): deep orange at sunrise, golden in the morning, pale yellow-white at midday, red-orange near sunset. Fixed natural colours, not theme tokens, so every tenant theme shows the same real sun; a darker rim keeps the pale midday sun visible on white cards. `cloudCover(clouds%, raining)` turns the weather's own cloud reading into 0..1 (rain counts as at least 85%). Display only; no weather value or rule changed.
- New `src/living/SunDisc.tsx`: the sun as a static SVG group (radial-gradient glow and disc, no blur, no animation). Cloud 40–84%: a cloud across the lower part of the sun and a weaker glow. Cloud 85% and over or rain: the sun mostly behind a grey cloud.
- Used in: `FieldScene` (home field picture; its other clouds now take the same natural cloud colour by day), `DayView` day arc, `LandCore` sky band (sun as it is now; moon after dark; plain sun icon when the sun times are unknown), `WeatherCharts.SunArc` on the Weather page. Was the theme accent colour (cyan, purple, etc. depending on theme) or the warning colour.

## 2026-12-07 — Schedule: season line, work ring, compact land list
- `components/schedule/ScheduleFieldCard.tsx`: the top card of a schedule is now a picture. A ring shows the share of tasks done; a season line runs from the sowing day to the harvest day (first to last task where one is not stored) with every task as a tick (green done, red overdue, theme colour to do, grey unconfirmed old work) and a dot for today. Calendar positions only; no crop rule. Tapping the row opens the same details as before. Stage, weather and alert chips sit beside the photo and refresh buttons; when there are none, the farming type takes their place.
- `components/schedule/CropScheduleView.tsx`: passes the task ticks to the card (same done / overdue / unconfirmed rules as the list); the three counts under the tabs are a dot legend in the tick colours instead of three boxed chips.
- `components/schedule/LandSelector.tsx`: a land with no schedule is one short row with a round plus and "Create schedule" under its details (was a full-width button under each land). Tapping does the same as before.
- No new text keys. Not changed: task cards, the crop form, the growth (β) view with its sideways stage chips, popups.

## 2026-12-07 — Shared menus, select lists, date picker and form fields in the Living Farm look
- `components/ui/dropdown-menu.tsx`, `popover.tsx`, `select.tsx`, `tooltip.tsx`: the boxes are card colour with the Living Farm corner radius (rounded-2xl), border token, never wider than the screen less 1.5 rem. Menu and list rows are at least 44 px tall with 16 px text; the highlighted row is the theme's primary colour at 10% (was the accent colour, which some tenant themes make unreadable). Tick and radio marks in the primary colour. Select box 48 px tall.
- `components/ui/calendar.tsx`: 40 px round day buttons (fits a 320 px phone inside a popover), 40 px month arrows, today marked by a primary ring instead of the accent fill, ranges in primary at 15%.
- `components/ui/input.tsx`, `textarea.tsx`: 48 px fields, rounded-2xl, 16 px text on every screen size.
- Dialog, sheet, drawer, confirm box and toast were already in this look. Callers' own class names still win (same `cn` merge as before).

## 2026-12-08 — Date fields in the Living Farm pattern
- New `src/living/DateField.tsx`: the date is shown in a round pill like the land picker (`lf-landsel`), in the farmer's language with Latin digits (`formatFarmerDate`). Tapping opens a bottom sheet like the land picker sheet with the calendar; month and weekday names follow the app language (Intl). Choosing a day closes the sheet. Each caller keeps its own rule for which days can be picked.
- Used in: Schedule crop date step (`CropDateInput`, was a floating popover), task edit popup (`TaskEditDialog`, was a floating popover showing the date in English through date-fns 'PPP'), harvest confirm popup (`HarvestConfirmDialog`, was a calendar always open inside the popup), Add land wizard planting and last harvest dates (`ModernLandWizard`, were the phone's plain date boxes; still stored as yyyy-MM-dd).
- `CropManagementDialog` was not changed: no screen opens it (its only parent `LandCard` is not used).
- Test `HarvestConfirmPopup.test.tsx`: taps the date field before choosing the day.

## 2026-12-10 — Chat answer card: "Show products" button and product sheet
- `components/chat/AdvisorCard.tsx`: the collapsed "Products available in the market" list is now a "Show products" pill with the count; tapping opens a bottom sheet (land-picker pattern) with one card per product: photo (80 px, placeholder when none), name, company, pack sizes as chips, and the licensed-dealer note. No prices. Same data as before (`advisor_card.products` from the server); nothing is fetched or filtered differently yet.
- New key `chatCards.cards.showProducts` in en/hi/mr `chat-cards.json`.
- Not done yet (server): fetch on tap, tenant catalogue mode, "how much you need".

## 2026-12-10 — Chat answer card: product catalogue inside the chat (replaces the bottom sheet)
- `components/chat/AdvisorCard.tsx`: "Show products" now opens the catalogue in the chat itself: a two-column grid of tiles (photo, name, company, pack-size chips). No sheet, no sideways scroll.
- Buying is built but not live: a tile shows the price, "Add to cart" and a − n + stepper, and a "View cart" bar appears, only when the product carries `tenant_product_id` and the chat screen passes a `cart`. The server sends neither yet, so live answers show the catalogue view-only.
- New keys `chatCards.cards.addToCart`, `viewCart` in en/hi/mr.

## 2026-12-10 — Chat: plain-text answers laid out cleanly
- `components/chat/ModernChatUI.tsx` (`formatAIResponse` and the user bubble): the text formatter no longer breaks a line after every colon (a ratio like 120:60:40 was shown as three lines), no longer colours lines by Marathi/English keywords (whole paragraphs turned green or grey), and no longer boxes a sentence that starts with a number. List items written mid-line start their own line with a dot; numbered items get a number chip; text uses the Living Farm size; digits of Indian scripts show as 0-9. The user bubble lost its doubled padding.
- Display only. The words of the answer come from the chat function and are unchanged.

## 2026-12-10 — Shop (marketplace) in the Living Farm design, and the chat's Add to cart
- New `src/living/shop/`: `shopCart.ts` (the cart, kept on the phone; one cart for the chat and the Shop), `useShopProducts.ts` (reads the tenant's active `products`, with photo and pack sizes from the linked master product; reads the farmer's `sales_orders`; places an order through the database route `farmer_place_order`), `ShopBrowse.tsx` (search, category chips, two-column product grid, product page, cart, cash-on-delivery order step, order-placed screen, floating cart bar), `ShopOrders.tsx` (orders with a four-step progress line).
- `pages/Market.tsx`: the Shop and Orders tabs use the new screens; the header cart opens the Shop's cart; `?tab=browse&view=cart` opens it from outside. The old popup cart, popup product details and the farmer-listing grid are no longer used by this page (files kept).
- `components/chat/ModernChatUI.tsx`: the answer card's product tiles add to the same cart; "View cart" opens the Shop cart.
- Needs from the backend: `farmer_place_order` in the database (until then the order step says ordering is not open yet); tenant product id and price on chat products; farmers allowed to read their tenant's `products` and their own `sales_orders`.
- New keys `market.shop.*` in en/hi/mr.

## 2026-12-11 — Shop: reads through farmer routes, and says so when the read is refused
- Live finding (2026-12-10 18:40 UTC): the farmer app's read of `products` and `sales_orders` is refused with 401, because the `anon` role may not execute `has_tenant_access()` used by those tables' read rules. The Shop then showed "coming soon".
- `living/shop/useShopProducts.ts`: products come from the database route `farmer_shop_products` and orders from `farmer_my_orders` when they exist; the direct table read is the fallback.
- `living/shop/ShopBrowse.tsx`, `ShopOrders.tsx`: a refused or failed read shows "Could not load" with Try again, not "coming soon".
- The two routes are NOT in the database yet (SQL handed over for review: shop_read_routes.sql).

## 2026-12-11 — Shop: own products first, other companies' products in their own section
- `living/shop/useShopProducts.ts`: a Shop item now carries `own` and `seller`, read from the optional route fields `is_own` and `seller_name`; when the route does not send them every product counts as the tenant's own, so today's screen is unchanged.
- `living/shop/ShopBrowse.tsx`: when the route sends other companies' products the list shows "From your seller" first and "From other companies" below, and the tile, product page and cart line say who sells it. The no-photo tile uses the theme tint.
- The database does not send these fields yet: `farmer_shop_products` returns only the tenant's own products, no tenant has a catalogue mode, and no `master_companies` row is linked to a tenant.
- New keys `market.shop.your_seller`, `other_sellers`, `sold_by` in en/hi/mr.

## 2026-12-11 — Shop: crops a product is used on
- `living/shop/useShopProducts.ts`: a Shop item carries `crops`, read from `suitable_crops` (route field when the route sends it; the table fallback now selects it).
- `living/shop/ShopBrowse.tsx`: the tile shows the first two crops and how many more; the product page has a "Used on" row with the full list. Names go through `useCropNames`, so they show in the farmer's language.
- The live route `farmer_shop_products` does not return `suitable_crops` yet, so the line stays hidden until it does.
- New key `market.shop.used_on` in en/hi/mr.

## 2026-12-11 — Shop: what a buyer needs, in the farmer's language
- Database route `farmer_shop_products` (migration `farmer_shop_products_buyer_fields_20261211`) now also returns crops, product type, organic mark, pest / disease / weed targets, waiting period before harvest and stored translations; the linked master product fills what the tenant row lacks.
- `living/shop/useShopProducts.ts`: the Shop item carries those fields.
- `living/shop/useShopTranslation.ts` (new): product text is stored in English; the product page asks the existing `translate-text` service (`farm_advice`, numbers kept) for the farmer's language, once per text per session.
- `living/shop/ShopBrowse.tsx`: chips by product type and "For my crops" (crops on the farmer's lands, matched through the crop table); search also matches crops, pests and the translated name; the product page is one card of icon rows (used on, works against, contains, how to use, wait before harvest, safety, description) with a switch between the farmer's language and English.
- New keys under `market.shop` in en/hi/mr.

## 2026-12-11 — Market header and Shop filter made compact
- `pages/Market.tsx`: the four tabs are one line (icon beside the word; word only under 360 px).
- `living/shop/ShopBrowse.tsx`: search and a round filter button share one row; the choices (For my crops, product types) open in place only when the button is tapped, with the result count and Done. With the panel closed, each active filter shows as a small chip with a cross.
- New keys `market.shop.filter`, `clear`, `show_results`, `results` in en/hi/mr.

## 2026-12-11 — One back button on every inner page
- `living/BackButton.tsx` (new): the round arrow button; goes to the previous page, or to All when the page was opened directly.
- Added to the pages that had none: Market, Weather (page and its error card), Advisory, Schemes, Profile, Lands list, Environment diagnostics, AI schedule dashboard.
- Already had one (unchanged): Services pages, Chat, Community, Analytics, Schedule, Land details, Soil report, Satellite, Crop growth, Alerts, Subscription, Notification settings, Profile edit, Reels, Add / Edit land.
- The four bottom-bar pages (My farm, Work, Check, All) are roots and have none.

## 2026-12-11 — Lands list: compact header and land card
- `pages/LandManagement.tsx`: the three number tiles are replaced by one header row (back, "My lands", lands · acres · active in one line), which also keeps the top corner free for the helper and language buttons. The search row gains a round Add land button.
- `components/land/ModernLandCard.tsx`: shorter field picture with the size on it and the current crop as a pill; name with place and survey number on one line; last crop, water, soil and ownership as one row of small facts; four equal actions (soil, satellite, edit, delete) as icon over word. Same data, same actions, same delete confirmation.
- New key `lands.page_title` in en/hi/mr.

## 2026-12-11 — Land card: taller field picture, whole picture visible
- `components/land/ModernLandCard.tsx`: the picture frame is 16:9 (about 200 px tall on a 393 px phone, was about 118 px).
- `components/land/LandThumbnail.tsx`: the satellite picture is requested in the same 16:9 shape (400x225, 640x360 on wide screens, scale 2) so nothing is cut off; the margin round the parcel is 12% (was 25%) so the parcel fills the picture; the outline shown while loading or offline keeps the parcel's real shape and stays fully inside.

## 2026-12-12 — Schedule land list: full title, labelled facts, current crop from the schedule
- `pages/Schedule.tsx`: on the land list the three step marks are no longer shown (they stay on the later steps), and the title may use two lines instead of being cut.
- `components/schedule/LandSelector.tsx`: the current crop (name and photo) is the crop of the land's active schedule; a land without a schedule shows no current crop. Soil type, water source, irrigation method and survey number each show under their own name (existing `lands.smartConfirm.*` and `lands.wizard.review_labels.survey_number` keys).

## 2026-12-12 — Lands list card: every value under its own name
- `components/land/ModernLandCard.tsx`: current crop (from the land's active schedule, as the page already supplies it; none without a schedule), previous crop, soil type, water source, irrigation method and ownership each show under their own name, using existing `lands.smartConfirm.*` and `lands.wizard.review_labels.ownership` keys. The crop pill on the picture is replaced by the named current-crop row.

## 2026-12-13 — Chat answer: reading size, question labels, cost and trust in view
- `living/living.css`: new `.lf-read` (body size, weight 400, line height 1.65) for sentences a farmer reads in full.
- `components/chat/AdvisorCard.tsx`: answer text uses `.lf-read`; the three parts are labelled as questions (`cards.whatAsk`, `whyAsk`, `howAsk`: what is happening, why, what to do); crop (in the farmer's language), stage and crop age are chips; the cost range and expected yield gain the answer carries are shown as two tiles; the confidence figure shows on the source row without opening it.
- `components/chat/ModernChatUI.tsx`: plain-text answers and the farmer's own message use `.lf-read`.

## 2026-12-13 — Farm Analytics as charts
- `components/analytics/FarmCharts.tsx` (new, Recharts): `FarmMixCard` (area by crop as a ring, fallow last), `GreennessCard` (satellite greenness per land over the chosen period, one line per land, rising / falling / steady from the last two readings, the server's normal band shaded on a single land), `GreennessSpark`, `WorkBar` (done / late / to do), `WorkCard` (all tasks as one bar, one bar per land, tasks due in each of the next four weeks), `EstimateNotReady`.
- `pages/Analytics.tsx`: farm view order is farm picture, estimate (figures only when the yield engine has one, else one line), greenness, work, each field (sparkline, work bar, watch count), recorded money, disclaimer. Single land: estimate, crop condition, greenness with normal band, work, water, watch, soil.
- `components/analytics/AnalyticsSections.tsx`: the small Chart.js greenness line is removed from the crop condition card (now its own chart).
- New keys `analytics.charts.*` in en/hi/mr.

## 2026-12-13 — Home: ask about this field
- `pages/FieldHome.tsx`: inside the advice card, a bar shaped like the chat box ("Ask about {{land}}…") opens the chat on the chosen land (`/app/chat?landId=`). When the field is short of water, the chat's own ready question (`chat.landStarters.water`) shows above it and is sent on arrival (`voiceAsk`). It is hidden on short screens. When the chat is locked or off for the plan, the bar opens the subscription page, as the dock does.
- New key `living.brief.ask` in en/hi/mr.

## 2026-12-14 — Home: ask chip instead of the ask bar, field picture keeps its size
- `pages/FieldHome.tsx`: the ask bar and the separate question row took about 120 px from the field picture. The way into the chat is now a small "Ask" chip on the companion line (opens the chat on the chosen land), and the static "soil is dry" pill, which repeated the scene's own label, became the tap that asks the chat the water question. The advice card is 14 px taller than before the feature instead of 124 px.
- New key `living.brief.ask_short` in en/hi/mr.

## 2026-12-14 — All page redesign, toned icons, matching inner pages
- `living/featureLook.ts` (new): one icon and one theme-token tone per feature path (lands, crop growth, alerts, schedule, chat, weather, NDVI, analytics, market, community, schemes, videos, advisory, account pages). `featureConfig.ts` is unchanged, so other menus keep their icons.
- `living/living.css`: `.lf-ico` (icon on a soft wash of its tone, closed shapes lightly filled for a two-tone look; icon colour mixed toward the text colour for contrast), `.lf-ftiles` / `.lf-ftile` (two-column feature tiles; an odd last tile takes the full row; smaller icon below 380 px; `.lf-ftiles-narrow1` makes one column there), `.lf-lockdot`, `.lf-gtitle` (group heading with a hairline), `.lf-aihero` (AI chat card). No blur, no looping motion.
- `pages/AllFeatures.tsx`: the AI chat opens the page as its own card (locked plans go to subscription) and is not repeated as a tile; feature groups are two-column tiles with toned icons; videos use a bottom shade and a small play mark; account rows use the muted tone.
- `components/home/FarmServicesHomeBlock.tsx` (All page and home): toned icons, two-column tiles with the provider count on the icon, one column below 380 px so names are not cut.
- `components/profile/InnerPageHeader.tsx` (subscription, notification settings, profile edit): the same round back button as `BackButton` and the page-title size.
- `pages/Advisory.tsx`, `pages/Schemes.tsx`: shadcn cards replaced by living cards with toned icons; Schemes shows eligibility and benefit as two boxes and a full-width button. Content and the button's behaviour are unchanged.
- `components/community/CommunityHeader.tsx`: `BackButton` (fallback `/app`, as before) and the page-title size; the English screen-reader labels now come from `common.language`, `common.search`, `notification.title`.
- New key `living.all.aiHint` in en/hi/mr.

## 2026-12-14 — Add land: animated guide, cleaner details form
- `components/land/LandInstructionDialog.tsx` (same export, used by `pages/AddLand.tsx`): now a full-screen guide instead of a dialog. Five steps (find the field, tap the corners, or walk the bund, check the area and save, check the details), each with a small SVG demonstration that plays once (about 4 s) and stops on its last frame, a "Watch again" button, the text read aloud, and a tip. The step texts quote the map's own button labels (`lands.map.*`), so the guide and the map always use the same words. Styles in `components/land/landGuide.css` (transform, opacity and stroke offset only; reduced motion shows the last frame).
- `components/land/SmartLandConfirmCard.tsx`: round back button, page-title size, area line from `lands.map.area.*` units (was "ac · guntha" in English), default land name from `lands.smartConfirm.defaultName` (was "<village> field" in English), location shown as four labelled boxes (village, taluka, district, state) with the line "found from your field's place on the map" and one Yes / Change row; the pickers open on Change. The hold-to-talk mic moved from floating over the form into the save bar (`LandVoiceCapture` `compact`); its hint shows for 6 s after opening. Ownership emojis replaced by icons. Survey example from `lands.smartConfirm.surveyExample`.
- `components/land/ReviewCard.tsx`: `detail` slot shown while closed; AI state in the primary tint instead of orange; title at label size. `FieldChip.tsx`: an empty required field is a dashed primary box, not red. `SeasonMonthPicker.tsx`: chosen year in primary.
- New keys `lands.add_land.guide.*`, `lands.smartConfirm.{defaultName, fromMap, finding, surveyExample, areaLine}`; `lands.smartConfirm.aiPrompt` simplified; Hindi `lands.map.mode.walk_boundary` = "मेड़ पर चलें". en/hi/mr only (the other languages have no lands bundle yet and fall back to English, as before).
- (later, same day) Guide and form texts rewritten in en/hi/mr so the step title, text and tip no longer repeat each other; button names are said as "the “…” button / option" so read-aloud does not run a label into the verb. Read-aloud now reads title, text and tip as whole sentences with the quote marks left out (`LandInstructionDialog.say`). New key `lands.smartConfirm.chooseVillage` (location summary when empty); "माती, पाणी, पाणी देण्याची पद्धत" style repeats fixed in the card summaries.
- (later) Guide step 4 now teaches fine-tuning, as the map allows it: in the tap-corners mode a dot can be pressed and dragged onto the bund, the undo button removes the last dot, and dragging the small dot in the middle of a side adds a corner (Google editable polygon). The step 4 drawing shows a corner off the bund being dragged onto it before save. Step 2's tip changed to zooming in for small fields so the two steps do not repeat. The guide body scrolls back to the top on each step.
- (later) `hooks/useLandFormData.ts`: soil type, water source and irrigation labels now come from the reference tables' `label_<lang>` columns (all app languages are filled in the DB), with the English label as fallback; `value` is unchanged. Affects the add-land form and `LandFormDialog`. `SmartLandConfirmCard`: "About the land" is three tappable rows (soil, water source, irrigation) with a "suggested from fields near yours" line when the values came from neighbouring lands; ownership shows its three choices and the survey number directly. `ReviewCard`: the separate "Edit" link under a closed card is removed (the header opens it). `FieldChip`: screen-reader text no longer ends in English. New keys `lands.smartConfirm.{choose, fromNeighbours}`.

## 2026-12-14 — Land location from the village master (lands-api, approved for deploy)
- `supabase/functions/lands-api/adminArea.ts` (new): for a point, the nearest active village centre within about 13 km (villages.center_lat/center_lon), then its taluka, district and state by id. Google's locality name only chooses between villages within 5 km whose names match (spelling key: w=v, h dropped, doubled letters merged). Returns null when the nearest centre is over 10 km away (area not in the master).
- `supabase/functions/lands-api/index.ts` (infer-context): reverse geocode now asks Google for English names; the village master is used first; Google names are the fallback only, and a "… Division" component can no longer be taken as a district. When Google gives nothing, the village master is still tried by point alone. `location_context.village_master` records how the village was chosen and its distance.
- Cause of the old error: Google puts the revenue division ("Pune Division") at administrative_area_level_2 and the district at level_3; the old matcher stripped "Division", matched Pune as district and put Kolhapur in the taluka slot.
- (later) Crop picker in the add-land form: the "suggested" strip showed the first 8 crops of the national list (lands-api returns `crops` ordered by is_popular, display_order — nothing regional). It now shows only `regional_crops` from the server (crops most grown in the land's district) as up to 6 photo chips with the farmer-language name and a source line; when the server sends none, no suggestion is shown. Chosen crops display in the farmer's language (`label_<lang>`, or the selector's localized name); the stored value is unchanged. New keys `lands.smartConfirm.{regionalCrops, regionalSource}`. Server side pending: district crop-area data (DES APY) and `regional_crops` in infer-context.
- (later, approved for deploy) `supabase/functions/lands-api/nearbyCrops.ts` (new) + infer-context returns `regional_crops`: interim area evidence until DES district statistics are loaded — crops on the same tenant's lands whose map point is within 25 km (current crop and every crop schedule), ranked by number of lands then nearest distance, top 6, each with `source: 'nearby_lands'`. Uses land coordinates, not stored district text (older lands carry wrong names). The form labels this "crops grown in your area — from fields of farmers near you" (`lands.smartConfirm.{regionalCropsNearby, regionalSourceNearby}`); the district-statistics wording stays for the later DES source.

## 2026-12-20 — Home field: crop-shaped plants, satellite colour per quarter
- `living/fieldLook.ts` (new, with `fieldLook.test.ts`): turns the field reading from `useFieldSky` into a look for the home picture. Each quarter (NE/NW/SE/SW from `ndvi_data.metadata.zones`) is compared with the lowest NDVI the crop's own stage row expects (`crop_stage_master`): at or above it is green, under it moves to yellow, far under to straw-brown. After the crop's greenest stage the whole field turns golden by the amount the stage table itself expects less green, so a ripening crop does not look ill. Returns null (plain field, as before) without a crop, without a clear reading, or on cloudy/old readings. The shading steps are a drawing scale only; alerts are still decided by the pipeline and the alert rules.
- `living/fieldGeometry.ts`: `buildSlab` also returns the four quarters of the block (area and pin anchor, split at the ring centroid) and the quarter of each plant.
- `living/FieldScene.tsx`: plants are drawn in seven shapes from `crops.metadata.plant_form` (tree, bushy broadleaf, trailing vine, upright single, rosette, clump grass, tall cane; a crop without a form keeps the old sprout); quarter colours clipped to the field top; pins can stand on a quarter (`FieldPin.at`); the block is a button (`onFieldSelect`). No blur, no looping motion.
- `hooks/useFieldSky.ts`: `zone.quarters` (ndvi and ndmi per quarter) passed through from the pipeline metadata. No change to the stage or weather logic.
- `pages/FieldHome.tsx`: a "look here" pin on the quarter the pipeline flags (`level` watch/check, `weakest`) and a "drier here" pin on the quarter it marks for water; tapping the field or these pins opens `/app/lands/:id/ndvi`.
- New keys `living.scene.{check_here, dry_here, open_satellite}` in en/hi/mr.
- (later, same day) `living/FieldScene.tsx`: the cane shape is one jointed stalk with a crown of long leaves and the single-stem shape has drooping leaves and a head, because the first drawings could not be told from the old sprout on a phone; the tree crown is smaller. `living/fieldLook.ts`: a quarter gets its own colour only when the pipeline's zone verdict is watch or check; when it reports none (small field, or the gap is within noise) the block has one colour.
- (later, same day) Small fields on the home, following the pipeline's evidence grade (`v_ndvi_decision_grade.evidence_confidence`): an "insufficient" field keeps no colour and carries a grey satellite pin "field too small" (`living.scene.too_small`); a "low" field keeps its whole-field colour and carries a grey "approximate" pin (`living.scene.approx`). Both open the land's satellite page. `FieldPin.tone` gained `note` (muted, not a warning). No accuracy percentage is shown: none has been measured.
- (later, same day) Where inside the field: on a fresh reading graded medium or high, the home lays the pipeline's own area picture of the newest pass (`ndvi_data.metadata.image.zones`, classes lower / normal / higher against the field's median) on the block and draws only the "lower" areas, in a theme colour (`FieldScene.WEAK_AREA_COLOUR`), with a pin of the same colour (`living.scene.less_green`) that opens the satellite page. `fieldGeometry.ringFrame` and `pictureOnBlock` place the north-up picture on the tilted block (test in `pictureOnBlock.test.ts`); the picture is signed by `useSignedSatelliteImage`, as on the satellite page. "Less green" is relative to the same field and names no cause.

## 2026-12-21 — Home field: strip fields and the satellite's own NDVI picture
- `living/fieldGeometry.ts`: `ringFrame` / `normaliseRing` / `pictureOnBlock` take `minShort`; the home passes `BLOCK_MIN_DEPTH` (0.7), so a strip field's short side is widened and its top face can show plants, pins and the picture. A drawing choice only; `LandDetails` keeps the true shape.
- `hooks/useFieldSky.ts`: each crop-growth frame also carries `ndviPicture` (the pass's `ndvi_data.image_url` and its bounds), the picture the pipeline paints in its own NDVI colours.
- `pages/FieldHome.tsx` + `living/FieldScene.tsx`: on a fresh reading graded medium or high, that picture is laid on the block's top (prop `picture`) for the same pass the verdict was read from, replacing the earlier "less green areas" mask. Plants over it are pale and see-through. A grey pin with a small colour-scale bar (`FieldPin.swatch`, `NDVI_GRADIENT_CSS`, key `living.scene.ndvi_scale`) explains the colours and opens the satellite page. The colours are the pipeline's picture colours (`ndviScience.NDVI_COLOR_STOPS`), not theme colours, exactly as on the satellite page. Low readings keep the single colour from `fieldLook` with the "approximate" pin; insufficient readings keep no colour.
- (same day) `living/FieldScene.tsx`: under the satellite picture the block's ground is a neutral tone (`UNREAD_GROUND`), so the edge cells the pipeline leaves out of the picture on larger fields show no colour; plants over the picture are lighter (0.42). The day and soil-water labels are held at least 26 px above the scene's bottom edge, so they no longer touch the card below on short screens.
- (same day) `living/fieldLook.ts` rewritten: the block's single colour is now the pipeline's NDVI colour of the newest reading (`ndviScience.ndviToColor`), drawn for any fresh reading graded low, medium or high. The earlier stage-relative shading (ripeness / shortfall on theme colours) is removed: it showed plain green whenever a crop's stage row had no expected NDVI band, which disagreed with the satellite page. `pages/FieldHome.tsx`: the satellite picture is laid on the block for low-grade readings too (with the "approximate" pin); insufficient readings still get no colour and no picture.
- (same day, later) Home pins, colour key and advice card:
  - `living/pinPlacement.ts` (new) + `living/FieldScene.tsx`: `placePins` (test `placePins.test.ts`) places every pin so that no label covers another pin's label or icon: a label may slide half or wholly beside its icon, its stem may rise one label height at a time (never above the picture or past its sides), and the reverse order is tried when a pin finds no clear place. Checked against all 35 active field boundaries in the database with the longest Marathi and English labels: no overlap for the count pins or for one marked quarter; 2 of 840 two-marked-quarter cases touch by a 2-unit sliver. Under the satellite picture the block keeps the field's own average NDVI colour (the picture leaves out edge cells); plants over the picture are faint dark marks so the picture's colours are not washed out. Day and water labels stand at the scene's edges (`.lf-lab-l/.lf-lab-r`), so they keep their full text when the drawing is narrower than the screen.
  - `pages/FieldHome.tsx`: the colour key, "approximate" and "field too small" notes are no longer pins: they sit in a strip under the field (`.lf-scene-key`, scene class `lf-scene-keyed`) that opens the satellite page. When the satellite marks a quarter ("look here", "drier here"), only those marked places stand on the field and the task count moves to the card; otherwise the task and alert pins stand on the field as before. The advice card's read-aloud button moved into the companion row (40 px), and the task chip is not repeated when its pin is on the field. The home scene stands the field just above the card when there is spare height (`.lf-home > .lf-scene`).

## 2026-12-22 — Weather page: sky dial, wind compass, meters
- `components/weather/SkyDial.tsx` (new): `SkyDial` draws the next 24 hours of the hourly forecast as one round day (noon on top, midnight below): a ring of hour blocks coloured from the day's coolest to its hottest hour, rain chance as a band inside the ring, a thin outer ring for day and night, the sun marking now. Tapping a part of the day (dial or button) lights it and the middle tells that part (average temperature, highest rain chance and wind of its hours). `WindCompass` shows where the wind is going and from where; `ArcGauge` shows humidity, UV and visibility as half-round meters (full length: 100 %, UV 11, 10 km; drawing scales only). No library, no looping motion, theme tokens only.
- `components/weather/weatherDraw.ts` (new): `smoothPath` (moved from WeatherCharts), `conditionText` (the provider's sky condition in the farmer's language, keys `weather.condition.*`), `compassKey`, `dayPartKey`, `dayParts`, `arcPath`.
- `pages/Weather.tsx`: the six number tiles are replaced by the dial card (`data-guide="weather-day"`) and the readings card (compass, meters, dew and pressure as a text line). The hourly curve, 7-day chart, land panel, advice cards and all data calls are unchanged. The sky text is no longer the provider's English.
- `components/weather/SevenDayForecast.tsx`: the picked day's condition through `conditionText`. `components/weather/LandAgronomyPanel.tsx`: the soil type through the add-land form's names (`lands.wizard.soil_types.*`).
- `i18n/locales/{en,hi,mr}/weather.json`: `condition`, `daypart`, `dial`, `dir`, `dir_short`, `readings.{title,wind_from}`, `field.level.stress`.
- (same day) `SkyDial`: the dial now holds the 24 hours from now whatever the forecast's step is (the live provider sends three-hourly slots); each block is as wide as the time it stands for. Before, blocks were always one hour wide, so a three-hourly forecast drew eight small blocks with gaps.

## 2026-12-23 — AI chat: working steps while waiting, and "what this answer is based on"

- `src/hooks/useChatWorkingSteps.ts` (new): one live channel per question (`chat-steps:<id>`), the id goes out as `progressChannel` in the request body; merges `step` events; helpers to clean a stored list.
- `src/components/chat/ChatWorkingSteps.tsx` (new): `ChatWorkingCard` (ticks for finished steps, the step in hand on the existing thinking ring) and `ChatWorkingList` (opened under an answer).
- `EnhancedAIChatInterface.tsx`: the thinking line is now `ChatWorkingCard`; with no steps it shows the same one line as before. The answer keeps its steps in `workingSteps` / `metadata.working_steps`.
- `ModernChatUI.tsx`: a sixth button in the answer's button row, only when the answer has steps; it opens the list in place. The row may wrap on a 320 px screen.
- `chat.json` (en, hi, mr): `chat.working.{title,show,doing.*,done.*}`.
- Server side is NOT built: see `docs/living-farm/CHAT_WORKING_STEPS_CONTRACT.md`. Until it is, nothing changes on screen.
- (2026-12-23) Server side for the land chat: `supabase/functions/ai-agriculture-chat/utils/working-steps.ts` (new) broadcasts the steps; `agents/orchestrator.ts` calls it where the land context is read and where layers 2, 3 and 4 begin; `index.ts` passes `progressChannel`. Not yet done: `ai-general-chat`, and `metadata.working_steps` in the stored answer.
- (2026-12-23) Working steps: a finished step that arrives late no longer closes the step in hand (`mergeWorkingStep`); `ChatWorkingCard` turns a burst of finished steps into ticks one by one (700 ms each), then stays on the running step.
- (2026-12-23) Working steps: on a follow-up question for the same land (for example after picking an observation), reads already shown in this chat visit (field, crop, soil, satellite, weather) are not shown again while waiting; they stay in the list kept with the answer. A different land tab shows them afresh.
- (2026-12-24) AI chat: jump-to-latest button. When the farmer has scrolled more than about one message above the newest one, a round down-arrow button shows above the composer; a tap scrolls to the newest message and resumes following new ones. `EnhancedAIChatInterface.tsx`, `chat.scrollToLatest` in en, hi and mr.

## 2026-12-24 — Forensic UI audit, batch 1: missing texts and photo tips

- `src/i18n/config.ts`: the loader now also takes the `reels` section of `video.json` (it was in the file but dropped on load), so the videos page, its comment and report sheets and the home video card show en, hi and mr text.
- Added texts that no language file had: `chat.tts.{installVoice,speakingIn,voiceUnavailable,preview,stopPreview}`, `common.{read_more,read_less}`, `schedule.main.agronomy_input_required`, `ndvi.refresh.button` (en, hi, mr).
- `CropPhotoGuidelines.tsx`: its own en/hi/mr text table moved, same wording, to `cropGrowth.photoTips.*`.
- `src/i18n/__tests__/liveKeys.test.ts` (new): checks these texts through the real loader in en, hi and mr.
- Still to do (hardcoded text inside parts): schedule product card, voice hints and quick actions, six chat cards, schedule weather alerts, mic button, community trending topics.

## 2026-12-24 — Crop variety step: comparison list and detail view

- `src/components/crops/varietyCompare.ts` (new): arithmetic on the catalogue values of the crop on screen — the crop's own duration and yield range, bar positions, lower/middle/upper third, shortest and highest-yield pick, numbers-first grouping, resistance grade. No agronomic value is added.
- `VarietySelector.tsx`: two quick picks (shortest duration, highest yield); each card shows duration and yield as bars against the same crop's other varieties; tags for "suits my area", resistance and season; the round mark on the card selects, the card body opens details; in the suggested order, varieties without a duration or yield follow under their own heading.
- `VarietyDetailSheet.tsx`: two large figures with where the variety stands in this crop; type, season and area tags in the farmer's language; resistance as one line per threat with its grade in words ("unknown" rows hidden, section hidden when empty); the farmer's own state marked and listed first. Removed: the data-completeness percentage, and the seed rate and water tiles (5% and 17% of varieties have them; they showed a fixed "kg/ac" and a raw English value).
- `schedule.json` (en, hi, mr): `schedule.variety.{pick_shortest,pick_highest,without_numbers,duration_label,yield_label,yield_unit,stands_days_*,stands_yield_*,numbers_not_available,grade_*,your_area}`.
- Not changed: search, "my area / all varieties", the filter sheet, the add-my-variety dialog, the data.

## 2026-12-24 — Forensic UI audit, batch 2: two chat cards

- `CropRecommendationCard.tsx` and `DiagnosticEscalationUI.tsx`: their own en/hi/mr text tables moved, same wording, to `chatCards.cropRec.*` and `chatCards.escalation.*` in `chat-cards.json`. The "no crops this season" sentence moved too.
- Still to do: schedule product card, voice hints and quick actions, four chat parts (recommendation cards, suggestion type selector, vision analysis card, clarification options), schedule weather alerts, mic button, community trending topics.

## 2026-12-25 — My Profile and Crop Growth: simpler layout

- **My Profile** (`src/pages/Profile.tsx`): identity on the card surface; the incomplete-profile card names the empty fields (the Edit Profile labels) and opens Edit Profile; land and experience as two large numbers; irrigation, tractor and storage as three have / not-have tiles; farm type as one line. The app-usage block (opens, AI questions, last active) is removed; "member since" stays as one line. Voice settings, sync status and the plan card are unchanged. New text: `profile.completion.to_fill`.
- **Crop Growth** (`src/pages/CropGrowthTracking.tsx`): order is land pills, stage line, photo button, expected-and-seen card, alerts, photo journey, newest analysis, 3D plant. The Overview / History tabs are gone; nothing they held is removed.
  - `src/components/crop-growth/CropStageLine.tsx` (new): one dot per stage of the crop's own lane (`useFieldSky().stage.ladder` and `.index`), any lane length; draws nothing without a lane or a resolved stage.
  - `src/components/crop-growth/CropGrowthHistory.tsx`: the same rows on one rail with a dot per check (high risk, canopy under 70, analysed, not analysed).
  - New texts: `cropGrowth.stageLine.title`, `cropGrowth.stageLine.count`, `cropGrowth.journey`.

## 2026-12-25 — My Profile: top row and spacing

- `src/pages/Profile.tsx`: the back button and the page name (`nav.profile`) are one top row level with the floating buttons (the Schemes pattern), in place of the empty band above the back button; the page adds no padding of its own under the last row (the shell's bottom-bar clearance stays). The "still to fill" card names three fields and then "+N". Land and experience show a dash when not saved, and the location row is hidden when no place is saved.

## 2026-12-25 — Land page (पाहणी): today line and a meter per band

- `src/pages/LandCore.tsx`. Same column and the same data paths as before; nothing new is fetched.
  - **Today line** above the column: the one thing this field needs, in this order — water (`sky.water.irrigationNeeded`), the crop verdict when it is "slower" or "something wrong", a nutrient the soil report rates low — otherwise "nothing due" or "no crop". It opens the page that holds the detail. New text: `living.land.today`.
  - **Sky**: wind (km/h) and humidity from the weather row, with the Weather page's own labels.
  - **Crop**: a bar for the day's place in the crop's own lane of stages (day ÷ the lane's last day; by stage order when the lane has no days).
  - **Water**: one reading, and the shortfall in mm (`weather.farming.deficit_mm`) when the weather function gives one. The column draws roots, the level the crop needs (dashed) and the level now. No proportion bar: the page has no total to draw one against.
  - **Soil**: head is "pH value"; pH on a 4–10 axis; N, P, K each as a bar in the band its report gives (no bar fill when a value has no band). The "open soil report" pill is gone (the whole row opens the report); "add soil test" stays when there is no soil data.
  - On screens up to 640 px tall the secondary lines hide (`lf-hide-short`) so the page still fits without scrolling.

## 2026-12-25 — Satellite page ("My field from the sky"): one page, live map with a cost rule, pass-day comparison

- `src/pages/NDVIAnalysis.tsx` is one page, no tabs. Order: land button; the field from above; greenness / moisture / before · now; the verdict; water; neighbours and the four sides; the season road; the satellite's visits; photo and listen; the numbers (closed, with refresh inside). When the farmer has to go and look, the photo button comes right after the reason.
- **Picture** (`components/land/sky/FieldHero.tsx`): the field's shape and satellite colours show at once from our own data; the Google photo comes in under them on the same spot (`fieldView.ts` uses Google's own arithmetic; once the map is on screen the drawing follows the map's centre and zoom). If the map never comes, the first picture stays. A tap opens full screen; on the page the map does not take the finger, so scrolling works.
- **Map cost** (`config/fieldMap.ts`, `LiveFieldMap.tsx`): one map per app session, made one second after the page opens. `FIELD_MAP_START = 'on_tap'` (or `VITE_FIELD_MAP_START=on_tap` at build) shows a still photo first and makes the live map only on a tap.
- **Colours** (`lib/greenPicture.ts`, `GREEN_PICTURE_STOPS`): the pipeline's NDVI picture repainted on the phone in shades of one green, one fixed scale for every day and field. If the pixels cannot be read, the pipeline's own colours and their key are shown.
- **Before · now**: a sliding line between an older picture of the same crop and the newest. "More / less / same" uses the pipeline's 95% intervals of the two days.
- **Pass-day comparison** (`hooks/useFieldSky.ts`, `lib/stageLane.ts`): a picture is compared with the stage the crop was in on the day it was taken (`stage.compared`), counted from transplanting for a transplanted crop. A picture from before sowing gives no verdict. Windows and bands of `crop_stage_master` are used as they are. This changes the crop message on every page that reads `useFieldSky`: home, land page, land details, crop growth.
- **Lane**: rows that end by day 0 (land preparation) are left out and rows without an order number stand where their days are. `CropStageLine` counts rows with the same order number as one stage.
- **Water**: `irrigation_needed = null` reads "not worked out yet" and marks no step on the scale; before, it read as no shortage.
- **Season road** (`lib/seasonRoad.ts`, `SeasonRoad.tsx`): the bands from the table as a road, the field's readings since sowing as a line. A crop without bands shows only its own line.
- No longer used by any page: `FieldSkyMap`, `FieldGoogleMap`, `FieldStateCard`, `SkyCard`, `AttentionCard`, `NeighbourCard`, `WaterCard`, `AskCard`, `SeasonCard`, `CropStageFigure` (all in `components/land/sky/`).
- 2026-12-25, later: a small field shows its picture clear, without a hatch, with one message ("This is a small field. Take the colours as approximate."). "Small" is the pipeline's own reason (`field_too_small`); an old picture without a grade no longer counts as small.

## 2026-12-26 — Land details page: the field's year and its diary

- `src/pages/LandDetails.tsx` is one page, no tabs. Order: land button; year circle; the two crops; today's job; water, soil and satellite tiles; weather risks and spray hours (only when there are any); photo and listen; diary; facts of the field; irrigation system; change / remove.
- **Rules** (`src/lib/fieldYear.ts`, tested): the circle starts far enough back to show the crop before; the crop before fades out at its start because only its harvest date is stored on the land; a harvest date dated after the present sowing is not used. The job is today's task, else the newest unfinished one of the last seven days. When the harvest date has passed the page says so and does not say that no work is left.
- **Data**: the land row, `useFieldSky`, `useTodayTasks`, `crop_photo_diagnosis` dates, `useLandEnvState`. No new endpoint, no write except "work done" (`schedulesApi.setTaskCompletion`, as on the Work page).
- **Tiles**: soil from the free soil map is labelled an estimate and is not called good or bad. The four parts of the satellite tile follow its words (`PARTS` in `FieldTiles.tsx`): dashes without a crop or a judgement, all four marked when the whole field is behind.
- **Removed**: the five tabs with their empty states, the soil health score written in the code, reads of `land_activities` and `crop_history` (no rows for any farmer), the "+" buttons to pages that do not exist, the Google map and the 3D block. `FarmIntelligenceCard` is no longer used by any page.
- The rule for how a crop was started (sown, planted, transplanted, ratoon) moved from `SeasonRoad.tsx` to `startedBy` in `skyVerdict.ts`; the diary and the season road share it.
- `SidesTile` in `SkyCards.tsx` is split into `SidesDrawing` and `SidesTile`; `plantGlyph` in `FieldScene.tsx` is exported. Neither changes what the satellite page or the home page shows.
- Translations: irrigation names in `lands.wizard.irrigation_types` corrected (mr: flood, furrow, manual, surface; hi: flood, manual). They also show on add land and edit land.

## 2026-12-26 — Crop form, planting step: one picture question, one date, and a path for nursery crops

- **One question for cycle and method.** `getPlantingChoices` (`src/lib/schedule/cultivationMethod.ts`) lists every method that has a full calendar, for every crop, from `crop_cultivation_methods`, `cultivation_method_master` and `crop_stage_master`. No crop is named in code. One choice: told, not asked. Up to three: pictures. More, with both kinds: first seedlings or seed, then the method. The picture comes from `propagation_material`. A management system (`method_class`) is not a way to plant and is not asked.
- **The date question follows the method** (`field_clock_reference`): sowing, planting, transplanting, last harvest. Nothing is chosen for the farmer. A regrowth offers the land's `last_harvest_date` when the crop before was the same crop. Dates may lie back to the method's own last calendar day (at least 180 days).
- **Nursery crops**: where the seedlings are, one date, seedling age. The age starts at the end of the crop's nursery stage; a method that borrows its parent's calendar starts empty. The inputs question is on its own page.
- **Footer button** names the first open question and brings the farmer to it. **Back** goes one step at a time.
- **Land with an active schedule** (`LandBusyGate.tsx`): said before the form opens; read fresh each time.
- **Crop list**: crops without a method that has a full calendar are marked "schedule soon" and stand last (`useCropsWithCalendar`). The intercrop list is not marked.
- **Fixed**: raw cycle codes on screen; "sown today" under a future date; the past-date note's cancel left two dates that contradict; the variety of the land's crop before was taken for the new crop; `record_transplant` was called with a role that may not run it (the schedule function already saves that day).

## 2026-12-30 — Services, both logins: help for the farmer's own field, and the provider's day and card

- **One rule: follow the land, not only the schedule** (`src/lib/landPlan.ts`, `src/hooks/useLandNeed.ts`, tested). While a crop stands, the page shows the next unfinished schedule task that `task_type_service_map` links to a service. A task whose day has passed is not shown, except the harvest of a crop that still stands. On a free land the farmer is asked one question (new crop, let it grow again, empty, not decided) and the work follows his answer. "Let it grow again" shows only when the crop tables have a method counted from `ratoon_initiation`. No day counts and no crop names are in the code.
- **The answer is on the phone only** (`localStorage`, per farmer and land). It ends when the land gets a new schedule, or after 180 days. Providers do not see it. Saving it on the server needs its own approval.
- **Farmer pages**: `ServicesNearMe` (need card, picture tiles), new `LandWorkPlan` (`/app/services-near-me/land/:landId`), `ServiceProviders` (`?work=` chooses one service; with nobody near: invite, or note down the need as an open request), `AskForWork` (big days, one land list, cost with the minimum charge), `MyServiceRequests` (booked card: day, phone, wet field, nobody came, tell a neighbour).
- **After the harvest card is saved** (`HarvestConfirmDialog`) the farmer goes to that question, only where services are switched on.
- **Provider pages**: `ProviderHome` (this week from the inbox, who waits, next job), `ProviderRequests` (money, day, distance and amount first), new `ProviderCard` (`/provider/card`: visiting card with a QR code, WhatsApp, photo to print), `ProviderServices` (buttons are no longer cut on narrow phones).
- **The week's money** (`src/lib/providerWeek.ts`) is agreed rate x amount, called "about". It is not shown when the inbox (last 15 earlier requests) does not reach back to Monday.
- **Pictures**: `public/service-pictures/*.webp`, ready-made images. Nothing is drawn in 3D on the phone. See the next section.
- **Link on the card** (`src/lib/publicLink.ts`): the page's own https address; inside an app shell set `VITE_PUBLIC_APP_URL` at build, else the card has no QR code.
- `formatMoney` shows no paise for whole rupees. `BigNumber` shows its number large again (the global 16 px input rule had made it small). The number mark on the provider's bottom bar is no longer cut.
- **Not built, because the server does not give it yet**: coming work near a provider, offers to fields, a provider's free days and travel cost for the farmer, voice message, card views, an alert to the provider for a new request.

## 2026-12-30 — A picture for every service

- **Every service in the catalogue has its own picture** (`public/service-pictures/<code in small letters>.webp`), and so do the nursery kinds; machines use the picture of the work they do. `src/lib/servicePictures.ts` is the only place that names them. The scene and family pictures made before stay in use.
- **A service added to the catalogue later** shows its family's picture until its file is added and its code is put in `SERVICES_WITH_PICTURE`. A new family keeps its line icon. `src/lib/__tests__/servicePictures.test.ts` reads the codes from the migrations and fails when a file is missing or heavier than 40 KB.
- **Where they show now**: choice of work in `AskForWork` (six first, the rest behind "see all"), work filter and provider cards in `ServiceProviders`, work list in `LandWorkPlan` (the tick sits on the picture), `MyServiceRequests`, `ProviderRequests`, `ProviderServiceForm`, `ProviderEquipment`, `ProviderNursery` and `NurseryStorePage`. A provider's or nursery's own photo always comes first.
- **Light on the phone** (`vite.config.ts`): the folder is left out of the first install. A picture is fetched when it is shown and then kept on the phone for 30 days.

## 2026-12-31 — Provider and customer pages, and a job is done only when both say so

- **Both sides** (`src/components/services/BothSides.tsx`): farmer and provider as two faces, each with yes, waiting or not yet. Used in `MyServiceRequests` and `ProviderRequests`, for the booking and for the end of the work.
- **The end of a job** (migration `20261231090000`): the provider's "work done" and the farmer's own yes make it DONE. "Not yet" from the farmer clears the provider's word. A side that said yes may close the job alone when the other has not answered for `done_no_answer_days`. New function `farm_service_work_confirm`. The limits are in `system_config.farm_services_policy`; `done_needs_both: false` brings the old rule back.
- **The screens work on a server without the migration**: the new fields are then absent (`undefined`), the farmer sees no question, and the provider's word finishes the job as before.
- **Privacy in the same migration**: the map point leaves the provider's card when the job is done, and the phone number after `contact_days_after_done`. A suspended provider can no longer accept. A person's own booking of himself no longer counts for jobs or stars. New requests per day are limited (`max_requests_per_day`).
- **Provider pages**: `ProviderBusiness` and `ProviderEquipment` (picture tiles), `ProviderServices` (picture cards, on/off switch), `ProviderHours` (large minus and plus, a day bar), `ProviderDaysOff` with `BusyCalendar` and `src/lib/busyDays.ts` (tap the first and the last day; booked work, busy days and days off have their own colour), `ProviderProfileForm` (live card of how a farmer sees it), `ProviderHome` (setup steps as pictures; a line when a farmer has said "done" or "not yet"), `ProviderRequests` (booked job as a ticket; requests that went to someone else are listed under Earlier).
- **Customer pages**: `CustomerHome` and `WorkspaceProfile` (shared with the provider). Selling of produce has no server part yet, so the page says that it has not started and shows how it will work. No sample produce is shown.
- **Pictures**: `face_*`, `obj_*`, `customer_*` in `public/service-pictures`, named only in `src/lib/servicePictures.ts`.

## 2026-12-31 — Provider: add and remove work easily, and a credit book

- **Adding work** (`ProviderServiceAdd`, `/provider/business/services/new`): all kinds of work on one page with search. A tap asks only how he charges and how much. The page stays open for the next work. A work he already offers has a tick; a tap on it changes or removes it. `ProviderServiceForm` is now only for editing and opens at the rate.
- **Work that is not in the list**: `service_categories.is_other` marks one "other work" row per family (`OTHER_<family>`, migration `20261231150000`). The provider writes the name himself. Those rows are not offered when a farmer asks everyone. Without the migration the choice is not shown.
- **Credit book** (`ProviderCredit`, `ProviderCreditPerson`, `ProviderCreditEntry`, `src/services/creditService.ts`): people, work given on credit, money received, promised day, WhatsApp reminder. A finished job asks for its money (all, some, on credit). A line is cancelled, never erased. No interest, no payment through the app.
- **Farmer's side** (`MyCredit`, `/app/services-near-me/credit`): his own dues, "right" or "wrong" to each line, and "I paid", which counts after the provider's yes. He sees a provider's lines only after a job booked between the two in the app.
- **Shown only where the server has it**: `creditStore.available` is false when the function is missing (PGRST202) or `provider_credit_policy.enabled` is false; then no tile, card or banner shows.

## 2026-12-31 — The farmer sells his own goods, the customer buys and rates, and the farmer has an account book

- **Server part** (migration `20261231160000`): `produce_units`, `produce_sale_rules`, `produce_items`, `produce_orders`. The tables are closed; the app reaches them only through the `produce_*` and `farm_account_*` functions. Limits and days are in `system_config` (`produce_market_policy`, `farm_account_policy`).
- **Measures**: a crate, sack or box has no fixed weight, so the farmer says how many kilos it holds. Stock is kept in kilos or pieces. Which measures a crop gets, and which crops cannot be sold here, are rows of `produce_sale_rules`.
- **Farmer** (`SaleTab` in Market, `SellGoods` in four steps, `SaleOrder`): one question on a page. The nearby market rates show only when exactly one name in the feed is the crop, and only rates per quintal are used.
- **Customer** (`NearbyGoods`, `GoodsPage`, `CustomerOrders`): goods inside his own area, nearest first. He sees the crop, price, village and whole kilometres. Name and number of both sides show only after the farmer's yes, and for `contact_days` after the end.
- **An order is complete** when both sides have said yes to the goods and to the money. Stars for the goods and for the farmer are asked after that, and are hidden until both have rated or 7 days have passed.
- **Account book** (`AccountBook`, `/app/account-book`): the same `financial_transactions` that Analytics reads. Sales, finished services and delivered shop orders are written by the server, once each. A finished service without a known price is listed, never guessed. A line is taken out, not erased.
- **On a server without the migration** the Sale tab and the account say that they start soon, and the customer home keeps its earlier page.
- `src/components/marketplace/*` (the earlier trial of a market) is not used by any page now.

## What exactly is sold: 177 goods (1 January 2027)
- One crop can be several goods (chickpea: leaves, green plant with pods, dry grain, dal). `SellGoods` asks one picture question only when a crop has more than one.
- Goods that are no crop of the crops table (ginger, dill, flowers, milk, fodder) are sold too; `crop_id` is then null.
- Everything about goods is data in `produce_goods` (migration 20270101090000): names by language, picture, measures, days until "still there?", mandi feed names, and `basis` (where it is shown that farmers sell it). A new one needs a row only; its picture may be a full https address.
- `GoodsImage` and `useGoodsNames` are the only places that turn goods into a picture and a name. Pictures: `public/goods-pictures/`, not precached.
- A customer who is the farmer himself gets his own goods in `near.mine`: shown with a label, never with an order button.
- Goods put on sale before this get `goods_choices`; the farmer is asked once.

## Sale with a place and a time, booking at once, rules and safety (1 January 2027)
- **The farmer's sale is open or closed** (`produce_stalls`, one row per farmer). `SalePlace` (`/app/market/place`) asks where, on which days and at what time; saving opens the sale. Customers see goods only while it is open. A map point is taken only from the phone's own GPS (200 m or better).
- **A booking is fixed at once**: the stock goes down, the customer gets a token number for that day, and both see name and number. Customers choose only from days on which the farmer sells (`bookingDays`), and the server checks the same. Orders from before this still wait for the farmer's yes.
- **Rules and permission** (`MarketRules`, `market_terms`, `account_agreements`): two questions, once per version. The texts and versions are rows in the database; an agreement is never changed or erased, and keeps the hash of the text that was shown. Taking the permission back closes the sale.
- **Safety** (`SaleSafety`): the first `first_deals` deals of two people show "meet, no money before"; before "money received" the farmer is told to look in his own account. `OrderProblem` sends a report (`produce_reports`) and can stop a person (`account_blocks`). A report never stops an account by itself; a person has to check it.
- **Not coming**: "customer did not come" and "farmer cannot give" are counted; more than the limit in the window gives a rest. All numbers are in `system_config.produce_market_policy`.
- **On a server without migration 20270102090000** there is no door, no rules page and no token; the sale works as before.

## One token for every booking, and its record (2 January 2027)
- **Token** (migration `20270102150000`): `KIS000012-57` is the farmer's code and the count of all his bookings. The count never starts again, so no two bookings have the same full token. People say only the count. A trigger gives it and keeps it; a farmer without a farmer code gets a seller code (`S000001`).
- **Record** (`BookingRecord`, `produce_order_events`): who did what and when, also what is easily lost (an old sale time, "I did not get it"). Written by triggers, never changed or erased. A problem is shown only to the one who reported it.
- **Farmer** (`Bookings`): bookings day by day with their token; the token typed in shows that one booking with "goods given".
- **Office**: admin panel, page Farm Sale Bookings (`/super-admin/farm-sales`), functions `produce_admin_*`. Each opening of a booking is written to `admin_audit_logs`.
- **On a server without the migration** the token is shown as before, without the full number and without the record.
