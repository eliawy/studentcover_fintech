# StudentCover design system · 01 / The Student Folio

**Current identity:** [Waypoint + Manrope](StudentCover%20Waypoint.md). The sections below document the foundations shared with the original blue Folio direction.

**Design premise:** An independent semester dossier. Help students see what is known, what is unresolved, and who acts next. Take restraint, hierarchy, material and motion from Apple; take the identity from StudentCover itself. Do not copy Apple icons, layouts or branding.

The app's shared visual tokens live in `frontend/public/shared/studentcover-tokens.css`; `studentcover-folio.css` applies them over the three existing screen styles. The native call behavior still lives in `frontend/public/app/call-orb.js`. Keep styling and decision logic separate.

## Foundations
- **Ink / #172746:** wordmark, headings, main text. **Paper / #F6F5F0:** warm workspace. **Surface / #FFFEFA:** comparison, form, receipt and record surfaces.
- **Cobalt / #214EB8:** primary action and focus; links also carry an underline where not presented as buttons. **Sky / #EAF1FF:** explanatory and active context.
- **Sage / #E8F1EB + #235742:** confirmed. **Amber / #FFF0D4 + #72440D:** open question. **Rose / #FBE9E9 + #8C2F3C:** failed or blocked. Always pair color with words.
- **Type:** system sans, 16px reading text, 13–14px labels, compact semibold headings; title 34–54px responsive. Price columns use tabular figures. No display serif or faux monospaced interface labels.
- **Spacing:** 4 / 8 / 12 / 16 / 24 / 32 / 48. Desktop panels use 22px corners. Controls use 12px; reserve pills for status or grouped call controls. Primary touch controls aim for at least 44px.
- Use the folded folio glyph as a small signature, not as wallpaper. One main action per decision. No decorative gradients outside the voice stage, no gratuitous blur, no floating AI badge, and no card around every line.

## Components and behavior
| Component | Rule |
|---|---|
| Folio row | Field, value, confidence/status word, and source or next action. Use a divider before reaching for another card. |
| Case trust state | **Not collected → Needs confirmation → Confirmed**. A document-sourced fact also needs its source label. State, owner and provenance are independent. Confirm/Edit controls are a design proposal, not implemented verification. |
| Evidence block | Explain what a clause says, where it came from, and what it does *not* prove. Sample/fictional labels stay visible. |
| Comparison | Show total CHF, period, deductible and scope together. Show why a row is ranked first, not an unqualified “Best” badge. |
| Consent receipt | Keep recipient, fields and approval visible. “Draft”, “Requested”, “Quote received”, and “Coverage issued” are separate. Never imply a real submission in the demo. |
| Call orb | Glass lives here. Listening responds to local audio, speaking to remote audio, thinking to request/voice events. Pause/flatten with reduced motion; keep text states. Do not animate the case sheet merely for decoration. |
| Empty/error | State what is missing and give a recoverable next action. Preserve the entered case. |

## Three surfaces
1. **Portal:** institutional name and explicit demo context belong here. Shared layout/typography; university branding does not carry through into the independent planner.
2. **Planner:** step rail, purpose-first headline, evidence first, then comparison and review. On mobile stack the rail and content; keep wide comparisons scrollable without widening the page.
3. **Adviser:** orb and transcript on the left, folio on the right. On mobile stack the interaction before the full case. Avoid glass behind text or numbers.

## Writing examples
- “31 days exceeds the sample policy’s 30-day trip limit. Check dates and destination.” Not “We found your perfect coverage.”
- “Work location to confirm · Do you also work from Zurich?” Not “Profile complete.”
- “Approve reply email for Lake Mutual” rather than “Continue”.
- “Enquiry drafted · not sent” rather than “All set”.

## Review before merging
Check keyboard, visible focus, 390px mobile, reduced motion, text/status contrast, long German labels, and no accidental disclosure or change in pricing/verification logic. Verify Maria's portal → planner → adviser → planner flow. Next functional work: confirm/edit flow, source stamps and clear, fictional status copy. Do not imply that the visual refresh ships any of those functional features.
