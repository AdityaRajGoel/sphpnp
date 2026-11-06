# Rajat Finance design system

Set on 2 November 2026 with the `design-taste-frontend` skill (direction "the printed annual",
seed 364623220), checked against Anthropic's `frontend-design` and the `no-ai-slop` writing rules.
The site reads like a well-edited market report: paper, ink, silver, and one blue for actions.

## Logo

The mark is a silver coin. *Rajat* means silver, and the rupee began as a silver coin; the reeded
edge and inner ring are a coin's, the R is EB Garamond SemiBold.

| File | Use |
|---|---|
| `src/assets/brand/mark.svg` | the coin, 40px and up |
| `src/assets/brand/mark-small.svg` | under 40px and favicons: ink disc, silver R |
| `src/assets/brand/wordmark.svg`, `wordmark-inverse.svg` | the name, outlined |
| `src/components/BrandLogo.tsx` | the React lockup; `tone="inverse"` on ink |

All are outlined paths built by `node scripts/build-logo.mjs`; rasters (favicons, app icons,
`logo.png`, splash) by `node scripts/generate-brand-assets.mjs`. Never retype the name in a font
to stand in for the logo.

## Colour

| Token | Hex | Role |
|---|---|---|
| `--background` | #FFFFFF | paper |
| `--foreground`, `--primary` | #14213D | ledger ink: text, ink bands, the footer |
| `--silver` | #C9CDD2 | the second field colour |
| `--silver-light`, `--card`, `--muted` | #EEF0F2 / #F1F2F4 | surfaces, one tone off the paper |
| `--secondary` | #1F4FD8 | biro blue: links and the one primary button, nothing else |
| `--gain` | #1B7A4B | rising prices and positive figures only |
| `--destructive` | red | falling prices, errors |

Body text is set in full ink. Grey (`--muted-foreground`) is for secondary notes only.

## Type

- **EB Garamond** (`font-heading`): headings, the masthead, large figures in prose. Sentence case,
  weights 400 to 600, no all-caps.
- **IBM Plex Sans** (`font-sans`): body, tables, numbers (`tabular-nums`), controls.
- Five steps: display, heading, lead (20 to 24px), body (16 to 18px), small (13 to 14px). Nothing
  meant to be read below 13px.

## Shape and depth

- Corners: 2px on controls, 4px on surfaces (`--radius`, `--radius-surface`). Buttons are square.
- No shadow at rest; `shadow-float` only on menus, popovers, dialogs and toasts.
- No gradients, no glass, no hairline dividers or outlined boxes: separate with space or a tone
  step. Tables and form fields may keep their lines.

## Writing

The `no-ai-slop` rules: no em dashes, no unsourced figures, no intensifiers, no "Whether you're",
no dramatic headings. Headings name what the section holds. Every number on the site comes from
its data or from a published source.

## Pages

The home page (`src/pages/Index.tsx`, `src/components/home/`) is the reference: masthead with the
evening's closing sheet, the IPO board (click a row to open it), an annotated index panel, market
and office hours with a live market-status line, account opening as call and response, one real
Google review, open FAQs, an inverted close and a footer that ends on the full-width wordmark.
Other pages inherit the tokens; their layouts are next.

## Motion

One curve for everything that enters, `EASE_OUT` (0.23, 1, 0.32, 1), from `src/lib/motion.ts`.
Everything plays once, when it first comes into view, and settles inside 1.2s. Reduced motion
(the system setting or the site's own switch) turns all of it into a plain appearance.

| Where | What moves |
|---|---|
| Loading splash (`index.html`, generated) | The coin is struck in 0.65s: blank, milled edge, ring, R. While the app loads, the edge turns slowly. |
| Home masthead | Headline, sentence and buttons rise in, 80ms apart. |
| IPO board | Rows flip down like a departure board, top to bottom; each status block flips after its row. The open row's details unfold. |
| Index panel | The year's line draws itself; the notes either side follow. |
| A year of the Nifty, woven | 250 stitches, woven row by row. Pointing at one reads out that day. |
| Closing call | Each line rises out of its own mask. |
| Footer | The wordmark rises out of the band's lower edge. |
| 404 and About | The coin is struck (`src/components/motion/MintingCoin.tsx`). |

## Brand kit

`npm run brand:logo` rebuilds the logo outlines, the icons and the splash. `npm run brand:og`
draws the link previews in `public/og/`. `npm run brand:kit` draws `brand-kit/`: profile pictures,
cover images for LinkedIn, X, Facebook and YouTube, the coin-strike video (square, vertical,
wide and GIF), the visiting card as a print PDF with bleed, and a two-page brand sheet.

## Skills used

Installed in `.claude/skills/` (not committed). Reinstall from these sources:

| Skill | Source |
|---|---|
| design-taste-frontend, redesign-existing-projects and the rest of the taste set | `Leonxlnx/taste-skill` (listed in `skills-lock.json`) |
| emil-design-eng, pick-ui-library, animation skills | `emilkowalski/skill` (listed in `skills-lock.json`) |
| frontend-design | `anthropics/skills`, `skills/frontend-design` |
| ui-ux-pro-max, design-system, brand, ui-styling, design | `nextlevelbuilder/ui-ux-pro-max-skill`, `.claude/skills/*` |
| web-interface-guidelines | `vercel-labs/web-interface-guidelines`, `command.md` |
| no-ai-slop | `realrossmanngroup/no_ai_slop_writing_rules`, `skills/no-ai-slop` |
| superpowers (brainstorming, writing-plans, verification-before-completion, …) | `obra/superpowers`, `skills/*` |

`brandkit` (taste set) runs only when a person types `/brandkit`.
