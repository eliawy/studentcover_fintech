# StudentCover · Waypoint identity

Selected direction: the blue palette, Manrope, and the Waypoint mark. Applied to
the current portal, planner and adviser. The portal retains the fictional
university identity; StudentCover appears as the partner product rather than
replacing the institution.

## Identity rules
- **Manrope** across headings, forms, conversation and numeric tables. Use 700
  for main headlines, 600–650 for actions and 800 for the wordmark. System
  fallback, local OFL-licensed font, tabular numerals for prices.
- **Ink** #172746 for content, **cobalt** #214EB8 for the primary action and
  mark, **ice** #EAF1FF for explanation and quiet emphasis. Background and
  status roles stay as in the shared design tokens. Status must be readable
  in words, not inferred from color.
- **Waypoint** is the white route-and-check symbol on cobalt. The route is
  about knowing the next step, not claiming that coverage is confirmed. Use
  the vector in the header, favicon and deck, without additional effects.
- The reactive blue orb is a separate call control/indicator. Do not use it
  as the logo or add glass behind comparison and policy text.

## Implementation
Source mark: `frontend/public/shared/studentcover-waypoint.svg` (also copied
into this directory for presentations). `studentcover-waypoint.css` applies
the shared visual identity, without changing workflow logic. Waypoint is the
default for a new session and overrides the old stored theme preference once.
The warm comparison can be opened with `?design=fieldnotes` and switched back
with `?design=waypoint`. For compatibility, `?design=folio` now opens Waypoint.

### Symbols and status

Use consistent outline symbols with visible text. A form and waveform distinguish the two intake paths; home, profile, shield, document and inbox identify the planner steps. Reserve emoji for a greeting, and reserve amber or green for a meaningful request status. The label, not the colour or animation, carries the meaning. Use a subtly tinted canvas and keep the main content surfaces almost opaque.
