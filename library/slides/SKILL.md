---
name: slides
description: Use when making a presentation, slide deck, pitch deck, talk, lecture or one-page overview, turning a document or PowerPoint into slides, or improving a deck that is crowded or dull. Covers choosing the file format, building the story from headlines, text size for a room, HTML decks that work offline, PDF export, and finding cut-off text.
from: ecc/frontend-slides
---

# Slides

Two failures are common: a document cut into rectangles, and text that looks fine on your screen but is unreadable from the third row. Decide first whether the deck is spoken over or read alone.

## Ask first

- **Presented or sent?** Presented: few words, the speaker carries the detail. Sent: full sentences, it must stand alone. If both, make the spoken deck and put the detail in notes or a separate document.
- **Which file?** This decides the build, so never assume.
  - Others will edit it, or a company template exists: PowerPoint or Google Slides, with real text boxes and charts, not pictures of slides.
  - The author presents it, or it is shared as a link: one HTML file.
  - Must open anywhere, or be printed: also a PDF.
- **How long, for whom, and what should they do afterwards?**
- **How many slides?** A stated number is a requirement. "One slide about everything" means one slide. Otherwise start from about one per minute for a talk.

## Story before design

1. Write only the headlines, each a full sentence that makes a claim. "Churn doubled after the price change", not "Churn analysis".
2. Read them in order without the slides. If they do not make the argument alone, fix them now.
3. Give each slide one piece of evidence for its headline: a chart, a picture, a number, a short quote, three lines of code.
4. Get this list approved before you style anything.

Then cut. One idea per slide: when it does not fit, split it, and never shrink the text.

- No agenda slide in a short talk, no "Thank you" or "Questions?" as the last one. Leave the main point or the request on screen, since it stays up longest.
- Detail that the speaker will say belongs in the notes, with a time mark every few slides.

## Design

- If the person has no style in mind, build the same real slide, not the title, in three clearly different styles and let them choose. People cannot answer "modern or classic?" but they can point.
- Two or three layouts, repeated. One accent colour, used only for the thing to look at.
- **Text size.** On a 1920 px wide slide, body text is at least 36 px and better 48 px, headlines 70 px or more. 36 px there equals 18 pt in PowerPoint. The usual web size of 18 px equals 9 pt.
- Six short lines, or ten lines of code, is the ceiling for a spoken slide. Highlight the code line you talk about.
- Charts: write the finding as the headline, label lines directly instead of in a legend, delete the gridlines nobody reads, and grey out everything but the point.
- Projectors wash out colour. Thin grey text on white and dark blue on black disappear. Keep contrast above WCAG AA.
- Animate only to reveal steps of an argument. Decoration that moves takes eyes off the speaker.

## HTML deck

- One self-contained file. Embed fonts and images as data URLs, because venue networks fail. Opened from disk, `fetch` and external module scripts are blocked in Chrome.
- Build on a fixed stage of 1920 x 1080 and scale the whole stage to the window. Every slide then looks the same on every screen, and size rules hold. Fluid `clamp()` type with small upper limits is how decks end up with 18 px text on a large screen.
- A deck that people will read on a phone should be a normal scrolling page. A scaled slide is unreadable at 375 px.
- Keys: arrows, space, `PageUp` and `PageDown`. Presenter remotes send the last two. Keep the slide number in the URL hash so that a reload does not return to the start.
- Use either scroll snapping or your own wheel handler. Together they skip slides.
- Content must be visible without JavaScript and in print. Entrance effects that start at `opacity: 0` leave blank PDF pages.
- Respect `prefers-reduced-motion`. Use a heading on each slide and alternative text on pictures.
- CSS trap: `-clamp(...)` and `-min(...)` are invalid and dropped silently. Write `calc(-1 * clamp(...))`.

PDF from HTML: use print CSS, so that text stays selectable, and not a stack of screenshots.

```css
@page {
  size: 1920px 1080px;
  margin: 0;
}
@media print {
  * {
    animation: none !important;
    transition: none !important;
    print-color-adjust: exact;
  }
  html,
  body,
  .stage {
    height: auto !important;
    margin: 0 !important;
    overflow: visible !important;
    transform: none !important;
  }
  .slide {
    display: flex !important; /* same value as on screen */
    position: relative !important;
    width: 1920px;
    height: 1080px;
    break-after: page;
  }
  .slide:last-child {
    break-after: auto;
  }
  .slide,
  .reveal {
    opacity: 1 !important;
    visibility: visible !important;
    transform: none !important;
  }
}
```

Then print from the browser with background graphics on. The page count must equal the slide count.

## From an existing deck

- Extract text, pictures, notes and order first (for `.pptx`, `python-pptx` reads all four). Keep the notes. They are usually the real content.
- List what will not survive: animations, embedded video, linked charts, special fonts. Tell the person before converting.
- Moving the same words into a new style does not improve a deck. Offer to rewrite the headlines.

## Prove it

- Look at an image of every slide, not a sample.
- Cut-off text, in the browser console of an HTML deck. Hidden slides measure zero, so show them all first. It lists the slide numbers with a problem:

```js
[...document.querySelectorAll('.slide')].flatMap((s, i) =>
  [s, ...s.querySelectorAll('*')].some(
    e =>
      (e === s || getComputedStyle(e).overflow !== 'visible') &&
      (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)
  )
    ? [i + 1]
    : []
);
```

- Shrink the window until the slide is as wide as your hand. Whatever you cannot read, the back row cannot read.
- Go through it with the keyboard only, network off. For PowerPoint, open the file in the program the person uses. Fonts missing there change every line break.
- Speak it with a timer. If it runs over, remove slides.

False pass: clean screenshots. With `overflow: hidden`, text that does not fit is simply cut off and the slide looks tidy. Run the check, and compare the last line on each slide with your source.
