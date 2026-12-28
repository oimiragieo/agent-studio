---
name: visual-design
description: Use when designing or restyling a website, landing page, dashboard or component, or when someone says it looks generic, flat, templated or AI-made, or "make it look good". Covers finding a direction in the subject, the tell-tale defaults to avoid, type, colour, spacing and finish details, design tokens, and checking the rendered page.
from: ecc/frontend-design-direction, ecc/make-interfaces-feel-better, ecc/design-system, ecc/taste, ecc/taste-distillation, agent-studio/frontend-design, agent-studio/shadcn-ui
---

# Visual design

A generic page is a decision that was never made. The usual cure, swapping one stock look for another, produces the next cliche. Take the look from the subject, then remove what does not serve it.

## Before any code

- Look for an existing system first: tokens, theme file, component folder, brand guide. If there is one, work inside it. Your taste does not outrank a house style.
- Ask for what you cannot invent: who uses this and how often, the one thing they must do, logo and brand colours, real copy and photos, two sites they like and one they dislike, with the reason. If nobody can answer, state your assumptions in three lines and go on.
- Decide which kind of surface it is. A tool used daily: dense, quiet, first screen is the working screen. A page visited once: one idea, more expression. Do not put a marketing hero on a tool.
- List five to ten concrete things from the subject's world: materials, instruments, documents, signage, units, jargon, how its people already present information. Take the palette, type and one memorable device from that list.
- Write the direction in one sentence that names the subject. "Clean and modern" is not a direction. Swap test: put a business from another trade on the page. If it still fits, start again.
- Fix the direction before generating images or sections. One look carried everywhere beats several good ones.

## Tell-tale defaults

Each can be right when the subject asks for it. Two or more together, with no reason you can state, read as machine-made.

- Colour: purple-to-blue gradients, gradient text, glowing blobs, near-black with one neon accent. Also the newer reflex: cream background, serif headline, terracotta accent.
- Type: Inter or the system stack by default, or the standard escapes from it (Space Grotesk, Playfair Display, one italic word in the headline). Monospace used only to look technical.
- Layout: pill badge, centred headline, two buttons, then three equal cards with an icon each, then a row of big numbers, then a final call to action. Every section with the same padding and the same centred heading.
- Decoration: small uppercase label above every heading, 01/02/03 on things that have no order, coloured left border on cards, icons in tinted rounded squares, emoji as icons, status dots that report nothing, glass blur over nothing, cards inside cards.
- Surface: the same radius and shadow on everything, untouched component-library defaults, hover lift on things that are not clickable, fade-in on every section.
- Words: slogans that fit any company, text that describes the interface, invented metrics, invented testimonials, a "trusted by" row. Never ship made-up facts. Mark the gap and ask.

## Make the choices

- Type: at most two families, each with a job. Contrast comes from size and weight, not from a third font. Body 16px or more, 45 to 75 characters a line, line height about 1.5. Large headings about 1.0 to 1.15 with slightly negative letter spacing. Check that the font has the languages, weights and figures you need, and a licence.
- Scale: adjacent sizes must look clearly different. Use a ratio near 1.2 for tools and 1.333 or more for pages.
- Colour: neutrals tinted toward the subject, one accent with one meaning. If the accent marks what is clickable, it marks nothing else. Error, warning and success colours stay separate from the brand.
- Dark mode only when the use calls for it or the person asks. Design it: lift surfaces by lightness instead of shadow, lower the saturation, recheck contrast.
- Space shows grouping: less inside a group than between groups. Even spacing everywhere hides the structure.
- Hierarchy: on each screen one thing is loudest. If three compete, make two quieter instead of making one bigger.
- Structure follows content. Compare in a table, order in a list, explain in prose. Cards are for separate objects that people open or move.
- Images: show the real product, place or data. With no real asset, a strong type-only layout beats stock mood pictures.

## Tokens

- Name tokens by role (surface, text, muted, accent, danger), not by hue. Components use roles only, so a rebrand or dark mode is one file.
- Tailwind: a class built from a variable, such as `bg-${tone}-500`, is never generated. It works only if the full name appears elsewhere. Map to complete class names.
- Check the Tailwind major version before editing the theme. Version 4 is configured in CSS with `@theme`, and older advice about `tailwind.config` and `@tailwind` lines does not fit it. shadcn themes changed from bare HSL channels to full colour values, and mixing both gives invalid, transparent colours.

## Finish

- Nested corners: outer radius = inner radius + the padding between them.
- `font-variant-numeric: tabular-nums` on prices, timers and table columns. `text-wrap: balance` on headings.
- Centre icons by eye. Play triangles and arrows usually need a nudge of 1 to 2px.
- Photos that melt into the surface: inset 1px outline of black or white at about 10% alpha, never the brand colour.
- Visible icons may be small. The hit area should be 40 to 44px, without overlapping its neighbour.
- Give each control hover, focus, active and disabled states, and list `transition` properties by name. `transition: all` also animates layout and theme changes.
- Design empty, loading, error, partial and no-permission states with the same care. Fixed sizes for toolbars and counters stop the layout jumping when content changes.

## Prove it

- Render it and look at screenshots at 390, 768 and 1440px wide, in each theme. Reading the CSS proves nothing about how it looks.
- Fill it with the longest real name, a missing image, zero items and 200 items. At 320px there must be no sideways scroll.
- Blur the screenshot or view it in grey. The primary action and the reading order must survive.
- Confirm the intended font really rendered: browser dev tools, Computed, Rendered Fonts. A fallback often looks close enough to miss.
- Go through the tell-tale list against the picture and remove or justify each hit. Then remove one more decoration.
- False passes: screenshots with perfect sample content only, a full-page capture where scroll-revealed sections are blank, and "matches the design system" when the values were pasted instead of using the tokens.
