---
name: KisanShakti Farmer App — Living Farm
description: One farm-first mobile look for every screen, coloured only by the tenant's theme tokens.
colors:
  primary: "hsl(var(--primary))"
  primary-foreground: "hsl(var(--primary-foreground))"
  accent: "hsl(var(--accent))"
  background: "hsl(var(--background))"
  foreground: "hsl(var(--foreground))"
  card: "hsl(var(--card))"
  card-foreground: "hsl(var(--card-foreground))"
  muted: "hsl(var(--muted))"
  muted-foreground: "hsl(var(--muted-foreground))"
  border: "hsl(var(--border))"
  success: "hsl(var(--success))"
  warning: "hsl(var(--warning))"
  destructive: "hsl(var(--destructive))"
  info: "hsl(var(--info))"
typography:
  stat:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "clamp(40px, 13vw, 64px)"
    fontWeight: 700
    lineHeight: 1
  brief:
    fontFamily: "Noto Sans Devanagari, Inter, system-ui, sans-serif"
    fontSize: "clamp(19px, 5.6vw, 26px)"
    fontWeight: 600
    lineHeight: 1.42
  head:
    fontFamily: "Noto Sans Devanagari, Inter, system-ui, sans-serif"
    fontSize: "clamp(17px, 4.7vw, 21px)"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "Noto Sans Devanagari, Inter, system-ui, sans-serif"
    fontSize: "clamp(15px, 4.1vw, 18px)"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Noto Sans Devanagari, Inter, system-ui, sans-serif"
    fontSize: "clamp(14px, 3.7vw, 16px)"
    fontWeight: 600
    lineHeight: 1.5
  caption:
    fontFamily: "Noto Sans Devanagari, Inter, system-ui, sans-serif"
    fontSize: "clamp(13px, 3.4vw, 15px)"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  card: "calc(var(--radius-lg, 0.75rem) + 0.5rem)"
  tile: "32%"
  pill: "999px"
spacing:
  gutter: "clamp(12px, 4.2vw, 22px)"
  grid-gap: "clamp(8px, 2.6vw, 12px)"
  tap: "clamp(48px, 13vw, 58px)"
  dock-bar: "clamp(62px, 17vw, 74px)"
components:
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.card}"
  pill:
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "6px 14px"
  round-button:
    rounded: "{rounded.pill}"
    size: "{spacing.tap}"
  dock-bar:
    backgroundColor: "{colors.foreground}"
    textColor: "{colors.background}"
    rounded: "{rounded.pill}"
    height: "{spacing.dock-bar}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.pill}"
---

# DESIGN.md — Living Farm

Source of truth in code: `src/living/living.css` (sizes and `lf-*` classes), `src/index.css` and `tailwind.config.ts` (theme tokens), `src/living/EntryFrame.tsx` (entry screens). When this file and the code disagree, the code wins and this file is corrected. Page-by-page status is in `docs/living-farm/FEATURE_MAP.md`.

## Overview

The app is used outdoors by farmers on small, old and low-RAM Android phones, in many languages. Every screen answers one question about one land: what is happening on my field and what do I do today. The look is calm and flat: outlined cards on a plain background, large readable text, one clear action per screen, the farm scene and real photos carrying the feeling instead of decoration. It is a white-label product, so the identity must survive any tenant colour theme.

Each land has its own context (crop, stage, water, soil, chat, schedule). A screen that shows land data always shows which land it is for.

## Colors

No colour value is ever written in a component. Use only theme tokens, through Tailwind (`bg-card`, `text-muted-foreground`, `border-border`) or `hsl(var(--token))` in CSS. The tenant's white-label theme supplies the values.

- **Surface:** `background` for the page, `card` for content, `muted` for quiet fills.
- **Text:** `foreground` for main text, `muted-foreground` for secondary text.
- **Brand:** `primary` for the main action and the chosen state, `accent` for the active dock item and small highlights.
- **Meaning:** `success`, `warning`, `destructive`, `info` (each with `-soft` and `-foreground`) only for state, never as decoration.
- **Domain sets:** `crop-stage-*`, `land-health-*`, `mode-*`, `weather-*`, `uv-*` only for the data they are named after.

A chosen item is shown with a `primary` border and a soft `primary` tint, plus a check mark, so it does not rely on colour alone.

## Typography

Font stack: `Noto Sans Devanagari, Inter, system-ui, sans-serif`. Numbers shown as a headline figure use Inter with tabular figures (`lf-stat`).

Sizes are fluid and come from the `--lf-fs-*` variables: caption 13–15 px (`lf-cap`), label 14–16 px (`lf-lab`), body 15–18 px, heading 17–21 px (`lf-head`), spoken brief 19–26 px, headline figure 40–64 px. Nothing readable is below 12 px. Line-height is 1.4–1.5 because Indic scripts carry marks above and below the line; never clip a label tightly.

Every visible string comes from i18n (`en`, `hi`, `mr` bundles kept in parity). No word of any language is written in code. Names from the database are shown in the app language when a localised column exists.

## Layout

Mobile first, 320 px to 600 px, one column. Side gutter is `--lf-gut`. Touch targets are at least `--lf-tap` (48–58 px). Three-up grids use `lf-grid3`. Content clears the floating dock with `lf-pb-dock` and respects the safe-area insets.

Navigation is the floating dock: four destinations and the centre orb for asking by voice or typing. A page has one back action and one primary action. Do not add a second floating button, a second microphone or a second role switch.

## Elevation & Depth

Flat. Depth comes from a 1 px `border` and from surface contrast, not from shadows. The only shadows in the app belong to the dock bar and the orb. No blur, no glass effect, no decorative gradient. A gradient is allowed only as a scrim over a photo or map so text stays readable, and in the farm scene sky.

## Shapes

Cards use `--lf-r`. Pills and the dock are fully round. Icon tiles are soft squares (`lf-tile`, radius 32%). Round buttons are circles (`lf-round`).

## Components

- **Card:** `rounded-xl border border-border bg-card`, no shadow (`src/components/ui/card.tsx`).
- **Pill:** `lf-pill`, small form `lf-pill-sm`; used for the land chooser, filters and short actions.
- **Tile:** `lf-tile` holding an icon or a photo, with an `lf-lab` label under it.
- **Entry screen:** always built with `EntryFrame` and its `ENTRY_*` constants.
- **Dock and ask panel:** `LivingDock`, `AskVoice`; the dock tucks away on scroll.
- **Crop picture:** always `CropImage` (photo by crop id with the stored icon as fallback).
- **Loading:** a quiet placeholder in the shape of the content, not a spinner filling the screen.

Motion: only to explain a change (press, open, arrive), 100–250 ms, transform and opacity only. No looping decorative animation. Everything respects `prefers-reduced-motion`.

## Do's and Don'ts

Do
- Use theme tokens and the `lf-*` classes; follow the pattern already used on a finished page.
- Show the land name wherever land data is shown.
- Keep one primary action per screen and say it in plain farmer words.
- Test at 320 px and 393 px width, in Marathi and Hindi as well as English.

Don't
- Write a colour value, a font size in px, or a word of any language in a component.
- Add blur, drop shadows, decorative gradients, endless animation or a heavy library.
- Use an emoji or a generic group icon where a real photo is expected.
- Put a real person's name anywhere in the product.
- Change data calls, business logic, database or edge functions as part of a design change.
