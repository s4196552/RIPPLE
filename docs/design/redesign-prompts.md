# Ripple redesign prompts — Open Design and Google Stitch

Paste-ready prompts for exploring a visual redesign of Ripple in two outside
tools. Sample names in the prompts are made up on purpose, so the mockups
don't show real people next to invented trades.

---

## Master prompt (essentials only, visual style left open)

Works in both tools. It says what must be on each screen and what must never
happen, and leaves look, layout, colour, type and navigation to the tool.

```text
Design a mobile app (iOS and Android, phone portrait) called Ripple. I'm giving you only what it must do and what it must never do. The visual style, layout, colours, typography, iconography, motion and navigation pattern are yours to decide. Surprise me, but make it feel like a serious, trustworthy product.

WHAT RIPPLE IS
One feed for public records that move markets: stock trades disclosed by members of Congress, trades by senior executive-branch officials, SEC Form 4 insider trades by company executives, hedge-fund 13F holdings changes, presidential executive orders, and big price moves in tracked stocks. Each record shows what the related stock did afterwards, compared with the S&P 500, and links to the original government filing. Users follow people, companies, funds or tickers and get a personal feed. No account, no sign-up; everything stays on the phone.

WHO USES IT
Someone who follows markets and wants to know, in seconds: What was just disclosed? Who should I follow? What did the stock do after?

SCREENS I NEED
1. Home feed: newest records first, grouped by day, filterable by source, with a way to add something to follow.
2. Trades: every disclosed trade as a dense, comparable list: who, buy or sell, ticker, amount range, trade date, filed date, return since.
3. Timeline: all sources on one time axis so bursts of activity stand out; choose a time range.
4. Watchlist: everything I follow, grouped by source, with pause and unfollow. Includes ready-made groups, e.g. "Cabinet officials".
5. Person or company page: who they are, their trading history over time, their filings, follow/pause.
6. Ticker page: price chart with the disclosures marked on it, who traded it, recent filings.
7. Filing page: one record in full, with a button to open the original document.
8. Add flow: pick a source, then search and follow.
9. Onboarding: 2–4 steps that end on a feed that is already full.
10. Settings: theme (dark, light, system), colour-blind-safe mode, backup and restore, privacy, terms.

MUST HAVE
- Every record shows its source and links to the original filing.
- Six sources (Congress, Officials, Insiders, Policy, Funds, Stocks) are told apart at a glance, at small sizes.
- Congressional trades show the owner (self, spouse, joint, child), the amount as a range, and how many days it took to disclose. Past the 45-day legal deadline, mark it as a late filing.
- Up/down and buy/sell are never shown by colour alone: always a word, sign or arrow as well.
- A colour-blind-safe mode, plus a dark and a light theme.
- Honest states: live data vs sample/offline data, stale data, loading, no price available, errors, empty watchlist.
- Dense information that still scans fast; touch targets at least 44pt; text still works at large accessibility sizes.

MUST NEVER
- Look or sound like a trading app or financial advice: no Buy/Sell buttons, no "hot picks", no rankings that read as recommendations, no hype or celebration. Describe what happened, e.g. "disclosed a purchase", "+6.8% vs S&P since".
- Use generic AI-template visuals: sparkle icons, icons inside tinted circles, gradient hero banners, grids of pastel feature cards.

SAMPLE DATA (fictional; use it so the screens look real)
- Rep. Jordan Hale (D-CA): purchase of NVDA, $15K–$50K, spouse's account. Traded Oct 2, filed Nov 20 (49 days, late). +6.8% vs S&P since.
- Sen. Maria Ortiz (R-TX): sale of MSFT, $1K–$15K, own account. Traded Oct 14, filed Oct 30. −1.2% vs S&P since.
- Commerce Secretary: sale of fund shares, $250K–$500K, filed Nov 3.
- CFO of Acme Robotics (ACMR): Form 4 sale of 12,000 shares at $84.10.
- Executive order "Adjusting Imports of Semiconductors", signed Nov 18. INTC +3.1%, AMD −0.8% the next day.
- Northgate Capital 13F: new position in AAPL, 1.2M shares, Q3.
- TSLA −7.4% on 2.3× its usual volume.

WHAT TO GIVE ME
Two or three clearly different visual directions shown on the Home feed, Trades and Ticker pages. Then all screens in the direction you'd choose, in dark and light. Then a short style sheet (colours, type, spacing, components) so it can be built.
```

---

## Open Design (one full brief)

Open Design takes a long brief and works well with an attached design system.
Attach `DESIGN.md` and `docs/OpenDesign User-Flow Brief.md` alongside this
prompt, plus screenshots from the "Current app" page of the Ripple canvas.

```text
Redesign "Ripple", an iOS/Android phone app (React Native, single column, 390×844 frames).

WHAT IT IS
Ripple merges public disclosure records into one reverse-chronological feed: congressional STOCK Act trade filings, executive-branch officials' trades (with a curated "Trump circle" group), SEC Form 4 insider trades, 13F fund holdings, presidential executive orders, and price moves for tracked tickers. Every item shows what the related stock did afterwards versus the S&P 500, and links to the original filing. Users follow "subjects" (a lawmaker, an official, a company, a fund, a ticker) and get a personal feed. No account; everything is on-device.

WHO IT'S FOR
A market-aware reader who wants a fast, factual view of public filings without checking five government sites. They should answer three questions in seconds: What just got disclosed? Who should I follow next? What did the stock do after?

SCREENS TO DESIGN (dark first, then light)
1. Signals (home feed): day-grouped feed with a per-day digest header, source filter chips, "N new" pill, pull-to-refresh, add button. Mixed card types: congressional trade, insider Form 4, executive order, fund 13F change, price move.
2. Trades: dense table/list of disclosed transactions — trader, buy/sell, ticker, amount band, trade date vs. filed date, return since, timing verdict, source — plus "most-traded assets" for the watched group.
3. Timeline: every source on a shared time axis, one lane per source, range switch 30D / 90D / 1Y / All, tappable clusters.
4. Watchlist: followed subjects grouped by source, each with mute/pause and unfollow; curated groups (e.g. "Trump circle") as expandable panels.
5. Profile: user's followed count, theme/tone settings entry, backup.
6. Ticker detail: price chart with disclosure markers on it, who traded it, recent filings.
7. Subject detail: a lawmaker or insider — avatar, role/party/state, their trade history on a time axis, list of filings, follow/pause.
8. Filing detail: one disclosure in full — owner (self/spouse/joint/child), amount band, disclosure lag, LATE FILING badge past 45 days, link to the original PDF.
9. Add flow: source picker (tile per source with description, data-status tag like "LIVE · NO KEY", followed count) → subject search with autocomplete and inline "Added" confirmation.
10. Onboarding: 3–4 short steps ending on a populated starter feed.

NON-NEGOTIABLES
- Provenance on every item: source label plus a way to open the original document.
- Direction is never colour-only: buy/sell and up/down always carry a word, sign or arrow too. Provide a colour-vision-safe tone mode (teal/orange instead of green/red).
- It must not read as a trading app or advice: no "Buy" buttons, no hype, no confetti, no performance leaderboards framed as recommendations. Descriptive language only ("disclosed a purchase", "+4.2% vs S&P since").
- Honest states: live vs sample/offline data, stale cache, loading skeletons, missing price, errors, empty watchlist.
- Dense but scannable: lots of rows per screen, 44px touch targets, Dynamic Type up to ~200% without breaking.
- Six sources need distinct identities that work as small marks (dot, glyph, or edge), not big colour fills. Today they are Congress #C084FC, Officials #2DD4BF, Insiders #F59E0B, Policy #5B8DEF, Funds #6366F1, Stocks #3FD68C. Two clashes to fix: Policy uses the same blue as the accent, and Officials uses the same teal as "up" in the colour-vision-safe mode.

WHAT I WANT FROM THE REDESIGN
The current look is a flat near-black "instrument" UI with hairline dividers and system type. Keep the calm, factual tone, but push it further: a more distinctive typographic voice (consider a characterful grotesk for headings and a tabular mono for numbers), a clearer card hierarchy so the ticker, the action and the return read first, a better way to show "trade date → filed date → reaction" as one visual story, and a tab bar that feels native but owned. Avoid generic AI-template tells: no sparkle icons, no icon-in-a-tinted-circle, no gradient hero, no grid of pastel feature cards.

DELIVERABLES
- 2–3 distinct visual directions, each shown on Signals, Trades and Ticker detail.
- For the direction you'd pick: all 10 screens in dark, plus Signals and Ticker in light.
- A token sheet: colours (dark, light, accessible tones, six source colours), type scale, radii, spacing.
- Component sheet: signal card variants, trade row, filter chips, segmented control, source badge, provenance tag, tab bar, empty state.

SAMPLE DATA (fictional)
Rep. Jordan Hale (D-CA) — Purchase NVDA, $15K–$50K, spouse account, traded Oct 2, filed Nov 20 (49 days, LATE), +6.8% vs S&P since.
Sen. Maria Ortiz (R-TX) — Sale MSFT, $1K–$15K, self, traded Oct 14, filed Oct 30, −1.2% vs S&P since.
Commerce Secretary (official) — Sale of fund shares, $250K–$500K, filed Nov 3.
Insider: CFO of Acme Robotics (ACMR) — Form 4 sale, 12,000 shares at $84.10, filed 2 days after trade.
Executive order: "Adjusting Imports of Semiconductors" — signed Nov 18; related tickers INTC +3.1%, AMD −0.8% next day.
Fund: Northgate Capital 13F — new position AAPL, 1.2M shares, Q3.
Price move: TSLA −7.4% on 2.3× average volume.
```

---

## Google Stitch (style anchor, then one screen per prompt)

Stitch does best with one screen per prompt and short follow-up edits. Start
with prompt 1. Then send each screen prompt in the same project so the style
carries over. Switch Stitch to the mobile (App) setting first.

### 1. Style anchor and home feed

```text
Mobile app called Ripple: a calm, dense reader of public financial disclosures — congressional stock trades, SEC insider filings, presidential executive orders, hedge-fund 13F changes and stock price moves — in one reverse-chronological feed. Dark theme first.

Style: sober and factual, like a financial terminal crossed with a well-set newspaper. Near-black background (#0B0E13), slightly lighter cards (#141922), hairline dividers, muted grey secondary text. One blue accent (#5B8DEF) for primary actions only. Green/red for up/down but always paired with an arrow or +/− sign. Each data source gets a small colour dot, not a filled badge: Congress purple #C084FC, Officials teal #2DD4BF, Insiders amber #F59E0B, Policy blue #5B8DEF, Funds indigo #6366F1, Stocks green #3FD68C. Headings in a characterful grotesk, all numbers in a tabular monospace. No gradients, no illustrations, no sparkle icons, no icons in tinted circles.

Screen: "Signals" home feed. Header with "Ripple" wordmark, search and settings icons. Row of filter chips: All, Congress, Officials, Insiders, Policy, Funds, Stocks. Feed grouped by day with a small digest line ("Today · 12 filings · 3 late"). Cards: (1) Rep. Jordan Hale (D-CA) disclosed a purchase of NVDA, $15K–$50K, spouse account, filed 49 days after trade with a LATE FILING tag, +6.8% vs S&P since; (2) Acme Robotics CFO, Form 4 sale, 12,000 shares at $84.10; (3) Executive order "Adjusting Imports of Semiconductors", INTC +3.1% next day; (4) TSLA −7.4% on 2.3× volume. Each card shows source dot + label and a small "View filing" link. Floating "+" add button. Bottom tab bar: Signals, Trades, Timeline, Watchlist, Profile.
```

### 2. Trades

```text
Same app and style. Screen: "Trades". A dense, scannable list of disclosed stock transactions, one row each: avatar + trader name with party/state, Buy or Sell as a word with an arrow, ticker in mono, amount band ($15K–$50K), trade date → filed date with the gap in days, return since disclosure vs S&P (+6.8% ▲ / −1.2% ▼), a small timing verdict tag ("Before earnings", "After policy"), and source dot. Above the list: segmented control "All / Buys / Sells" and a group selector ("Trump circle", "My watchlist", "All House"). Below the first 8 rows, a "Most traded by this group" strip of ticker chips with trade counts.
```

### 3. Ticker detail

```text
Same app and style. Screen: ticker detail for NVDA. Header with ticker, company name, last price and day change with arrow. Large line chart with range switch 1M / 3M / 1Y / All, with small markers on the line where disclosures happened (purple dot = Congress trade, amber = insider, blue = policy). Tapping a marker shows a tooltip card. Below: "Who traded it" list (name, Buy/Sell, amount band, date), then "Recent filings" list with "View filing" links. A follow button in the header (outline style, not "Buy").
```

### 4. Timeline

```text
Same app and style. Screen: "Timeline". Every data source on one shared horizontal time axis, one lane per source (Congress, Officials, Insiders, Policy, Funds, Stocks), each lane labelled with its source dot. Events are small ticks or clustered bubbles with a count. Range switch 30D / 90D / 1Y / All at the top. Tapping a cluster opens a bottom sheet listing those filings. Show a "today" line at the right edge.
```

### 5. Watchlist

```text
Same app and style. Screen: "Watchlist". Followed subjects grouped by source with section headers and counts. Each row: avatar (round for people, rounded square for companies and funds), name, one-line role ("House · D-CA", "CFO · Acme Robotics", "13F · Northgate Capital"), last activity date, and a trailing overflow menu with Pause and Unfollow. Paused rows are dimmed with a "Paused" tag. A curated group "Trump circle" appears as an expandable panel listing cabinet officials. Top-right "Add" button. Include an empty-state variant: short headline, one line of copy, one "Follow someone" button, no illustration.
```

### 6. Subject detail

```text
Same app and style. Screen: subject detail for Rep. Jordan Hale (D-CA). Header: large round avatar, name, "House · California 12th", follow state button (Following / Pause). Stat row: trades this year, late filings, median disclosure lag in days. A compact activity strip on a time axis showing each trade as a tick (buys above the line, sells below). Then a list of their filings, newest first, each with ticker, Buy/Sell, amount band, dates and return since.
```

### 7. Filing detail

```text
Same app and style. Screen: one disclosure in full. Title "Periodic Transaction Report". Rows: filer, owner (Spouse), asset (NVIDIA Corp · NVDA), transaction (Purchase), amount ($15,001–$50,000), trade date, filed date, disclosure lag "49 days" with a LATE FILING tag explaining the 45-day STOCK Act deadline. A small "Reaction since" chart: stock vs S&P 500 from trade date to today. Primary button "Open original PDF". Footer note: "Public record from the House Clerk. Not investment advice."
```

### 8. Add flow

```text
Same app and style. Two screens side by side. (A) "Follow a source": a list of six tiles (Congress, Officials, Insiders, Policy, Funds, Stocks), each with its source glyph and dot colour, one-line description, a data-status tag like "LIVE · NO KEY", and "3 followed" count. Note at the bottom: "Public data. No account needed." (B) Search for Congress: search field with autocomplete results (name, party-state, recent trade count) and an inline "Added ✓" state on one row, with a Done button.
```

### 9. Onboarding

```text
Same app and style. Three onboarding screens: (1) Welcome — wordmark, one sentence "Every public disclosure that moves markets, in one feed.", Continue; (2) Pick sources — six toggleable rows with source dots; (3) Follow a few — suggested people and tickers with Follow toggles, then "Show my feed". Minimal, typographic, no illustrations.
```

### Follow-up edits worth trying in Stitch

```text
Make a light-theme version of this screen: background #F6F8FC, white cards, accent #2457D6, up #067647, down #C4262E.
```

```text
Switch up/down colours to a colour-vision-safe pair: up teal #2DD4BF, down orange #FF6B47. Keep arrows and signs.
```

```text
Increase density: tighter rows, smaller avatars (32px), so 9–10 items fit above the tab bar.
```
