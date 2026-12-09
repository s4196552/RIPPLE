# Making Ripple a better app: features, data sources and user flows

Researched December 2026. This doc builds on three earlier ones:

- [API Provider Research Report](API%20Provider%20Research%20Report.md) covers paid data vendors.
- [Social Content API And Store Feasibility](Social%20Content%20API%20And%20Store%20Feasibility.md) covers news and social sources.
- [Ripple Technical Architecture](Ripple%20Technical%20Architecture.md) covers the backend.

This doc does not repeat them. It looks at the consumer app: what to build next, which free government data to add, and where the user flows lose people.

---

## The short version

Ripple's strengths are real, and the rival apps mostly lack them:

- It is one feed across Congress, executive officials, SEC insiders and presidential actions.
- It measures how the price moved after each filing.
- It keeps everything on the device, with no account.
- Every record links to its official source.

Its biggest weaknesses:

1. **Nothing brings a user back.** There are no alerts. Every rival app leads with "instant alerts for new trades" ([Capitol Gains](https://apps.apple.com/us/app/id6760779864), [Wolf of Washington](https://apps.apple.com/app/id6744653240), the Pelosi trackers). Ripple only updates when it is opened.
2. **Coverage is only half of Congress.** The keyless path reads House filings only. The Senate is missing unless someone pays for a data vendor.
3. **There is no context on *why a trade might matter*.** Ripple doesn't show:
   - which committees a member sits on
   - whether the company lobbies Congress
   - whether the company holds federal contracts

   These are free, official datasets.
4. **Discovery is narrow.** You can only find someone by going through Follow, one source at a time. There is no search from the top of the app.
5. **The price history is short.** It covers three months (`RANGE = '3mo'` in `StocksProvider.ts`). Any filing older than that gets no measured price move, and the 12-month charts on subject pages have no price data to compare against.

### Top five, in order

| # | Change | Why | Needs a server? |
|---|---|---|---|
| 1 | **Committee context on members and trades** | The most-asked question about a congressional trade is "does this person oversee this industry?" The data is free and comes from the same project Ripple already uses for portraits. | No |
| 2 | **Global search** for people, tickers and companies from the header | It fixes the biggest navigation gap and makes the ticker pages reachable. | No |
| 3 | **Best-effort alerts**: check in the background, then send a local notification | It is the only habit loop available without a backend. Rival apps all lead with alerts. | No for the first version. Yes for reliable alerts. |
| 4 | **Longer price history** (1–5 years) | It makes the "measured move" work for every filing, not only recent ones. | No (Yahoo `range=5y`), but see the licensing note |
| 5 | **Company context**: lobbying, federal contracts, planned insider sales | It turns a ticker page into a reason to come back. | No |

---

## 1. Features

### Can be built now, with no backend

**Committee context (high impact, low effort).**
- **Data:** [`committee-membership-current.json`](https://unitedstates.github.io/congress-legislators/committee-membership-current.json) and [`committees-current.json`](https://unitedstates.github.io/congress-legislators/committees-current.json), from the @unitedstates project that Ripple already loads for the roster. Both files answer today. They are keyless and add no new party to the privacy policy.
- **Member profile:** show the member's committees and subcommittees, with chair and ranking roles.
- **Trades:** add a neutral tag such as *"Sits on Financial Services"* when the member is on a committee whose jurisdiction covers the company's sector. That needs a hand-written mapping from committee to sector. Keep it short and visible to users, for example Energy & Commerce → energy, health and telecoms.
- **Wording:** state the fact and never imply wrongdoing. The Terms (§5) already promise this, and app-store reviewers read it.

**Global search (high impact, medium effort).**
- One search field in the header. It searches members, officials, insiders and companies, tickers, and curated groups, all at once.
- The search code already exists per source (`src/lib/search.ts` and each provider's `search`). It needs one combined results screen with sections.
- Selecting a ticker opens the ticker page, which today is reachable only from a trade card.

**Best-effort alerts (high impact, medium effort).**
- **How:** `expo-background-task` runs a check that loads only followed subjects and compares them with the last-seen IDs. `expo-notifications` then posts a local notification ("3 new filings from people you follow"). See the [Expo background task docs](https://docs.expo.dev/versions/v58.0.0/sdk/background-task.md).
- **Limits:**
  - iOS decides when, and whether, the task runs, typically a few times a day at most.
  - It does not run on the simulator.
  - Android's Doze mode delays it.

  Say this plainly in the app: "Checks a few times a day. Not instant."
- **Data needed:** none new. The watchlist and the signal cache already hold everything.
- **Store:** the notification-permission prompt needs a clear reason, and should appear when the user turns alerts on, not at first launch.
- **The real fix** is server push. A server polls the sources once and sends push notifications. That is the backend in the Architecture doc. See section 4.

**Longer price history (high impact, low effort, licensing caveat).**
- Change the Yahoo range to `1y` or `5y` for the ticker chart and for measuring older filings. Cache the result per ticker per day.
- The API report already flags Yahoo as a prototype dependency with unclear redistribution rights. A longer window makes that question more pressing, not less. For a public launch, budget for the Tiingo option in that report.

**"New since your last visit" (medium impact, low effort).** Put a divider in the feed at the last-seen item, with a count on the tab. It costs nothing and makes opening the app feel worth it.

**Starter packs at onboarding (medium impact, low effort).** Curated groups already exist (the Trump circle). Add a few more and offer them on the last onboarding page:
- "Most active traders in Congress", computed from filings
- "Committee chairs"
- "Your state's delegation", from a state picker. Don't ask for location.
- "Mega-cap insiders"

Following one pack fills the feed on day one. Today a new user sees an empty feed until they work through Follow.

**Share cards and deep links (medium impact, medium effort).**
- Share a filing as an image card: who, what, when, how late, and the measured move. The card should carry the "not advice" line and a source link.
- Use the existing `ripple://` scheme, and add universal links / app links so a shared link opens the same filing.
- Rival apps grow through screenshots of trades. A clean card with the source on it is Ripple's honest version of that.

**Home screen widget (medium impact; much easier in the Swift version).**
- "Latest filing from people you follow", or "today's digest".
- The native iOS port can add a WidgetKit extension directly. In Expo, it needs a native target through a config plugin, plus shared storage between the app and the widget.
- If widgets and Live Activities matter, they are the strongest reason to ship the Swift version on iOS.

### Free official data sources to add

| Source | What it adds | Access | Notes |
|---|---|---|---|
| **Congress committees** (@unitedstates JSON) | Committee roles on member pages and trade tags | Keyless, same host as the roster | See above. |
| **[Congress.gov API](https://github.com/LibraryOfCongress/api.congress.gov)** | Bills a member sponsored or cosponsored, committee activity, and recent actions on bills that mention a company's industry | Free [api.data.gov](https://api.data.gov) key, 5,000 requests/hour | A key in the app is visible to anyone. Expo `EXPO_PUBLIC_` variables are plaintext, as the API report notes. This is fine for a free key with a rate limit. Better behind a server later. |
| **[Lobbying Disclosure Act API](https://lda.gov/api/v1/filings/)** (lda.gov) | On a company page: how much it spends lobbying each quarter, on which issues, and through which firms | Anonymous at about 15 requests/minute, or 120/minute with a free key | The old lda.senate.gov address was retired on 30 June 2026; use lda.gov. Matching registrant names to tickers needs a small mapping table. |
| **[USAspending API](https://api.usaspending.gov/docs/endpoints)** | On a company page: federal contracts and awards | Keyless | Already shortlisted in the Social Content doc. The amount awarded is not the amount spent. Label it carefully. |
| **SEC Form 144** (EDGAR) | Insiders' *planned* sales, filed before the sale happens. This leads Form 4 rather than following it. | Keyless, same EDGAR rate rules as now | Form 144 has been filed electronically since 2023, so it can be parsed like Form 4. It fits the existing Insider source. |
| **SEC 13D / 13G** (EDGAR) | Activist and 5%-plus stakes in a company | Keyless | It fits a company page, or the parked Funds source. |
| **SEC 8-K** (EDGAR) | Material company events (earnings, executive changes, deals) shown on the ticker timeline next to insider trades | Keyless | It gives the "measured move" context: the stock fell, and here is the 8-K from that day. |
| **[OpenFEC](https://api.open.fec.gov/developers/)** | A member's campaign money **by industry or committee, in aggregate** | Free key | FEC rules restrict using individual contributor names. Never show or build lists of individual donors. |

**Senate trades.**
- The Senate's eFD system has **no API**. Searching it requires accepting its terms first, and automated access has been reported as blocked.
- Third-party scrapers exist (several on Apify), but they don't make scraping permitted.
- Keep the plan from the API report: license parsed Senate data (Quiver Commercial or FMP), fetch it on a server, and keep the key off the device.

---

## 2. User flows: where people get stuck

Walking the current flows in the app and the port:

| Flow | What happens now | Friction | Fix |
|---|---|---|---|
| **First launch** | Four onboarding pages, then an empty feed until the user follows someone | The empty first feed is the most likely point to lose a new user | Starter packs on the last onboarding page. Pre-select one, such as "Most active traders". |
| **Finding someone** | Follow → choose a source → search inside that source | The user has to know which source a person belongs to, and an official ≠ a member of Congress | Global search across all sources (section 1). |
| **Finding a ticker** | Only by tapping a trade card | There is no way to ask "who traded NVDA?" directly | Global search, and a "Tickers" section in it. |
| **Reading a filing** | Filing screen with the lag bar, badges, measured move and a link to the original | Strong already. The only gap is context. | Committee tag, plus the 8-K from that day if one exists. |
| **Coming back** | Nothing prompts it | No reason to reopen tomorrow | Alerts, the "new since last visit" divider, and the widget. |
| **Sharing** | Plain text share | Text shares don't spread | Share cards and deep links. |
| **Changing who you follow** | Watchlist, with mute and unfollow | Fine | None needed. |
| **Trusting the data** | Provider modes are shown in Settings | A user in the feed can't tell sample data from live data | A small "sample" chip on any card from fallback data. |

---

## 3. What not to build

The App Store review risks are covered in [store-compliance.md](store-compliance.md). Under Apple guideline 3.2.1(viii), these would turn Ripple from a records reader into an investing tool:

- **Copy trading, "trade like Congress", or links to brokers.** It invites a licensing review, and both stores' financial-services rules apply.
- **"Best performing politician" leaderboards framed as returns to copy.** A leaderboard of *activity* (most filings, latest filers) is fine. A ranking by portfolio return reads as investment advice and needs data Ripple doesn't have: positions, sizes and dates are all ranges.
- **Scores or labels that imply intent,** such as "suspicious trade" or "insider edge". State the facts (committee, timing, lateness) and let the user judge. The Terms already promise this.
- **Scraping Senate eFD,** or any source whose terms forbid it.

---

## 4. When a backend becomes worth it

Everything in section 1 runs on the device. These need the server described in the Architecture doc:

- **Reliable push alerts.** Poll each source once, then push to everyone who follows that subject. Instant, battery-friendly, and the feature every rival app leads with.
- **Senate coverage and paid data,** with the keys kept off the device.
- **Shared caching.** One SEC fetch serves every user instead of each phone fetching it. That also keeps Ripple well under the SEC's 10 requests/second limit as it grows.
- **Longer histories and corrections** that a phone cache can't hold.

Adding a server changes the privacy story ("no server of its own"). Push needs a device token on the server, and probably the list of who the user follows. Update the privacy policy, App Privacy answers and Data safety form in the same release.

---

## Suggested order

1. **Next release, no new parties:** committee context, global search, "new since last visit", starter packs, the "sample" chip.
2. **Following release:** best-effort alerts, longer price history, and Form 144 and 8-K on ticker pages.
3. **Then:** lobbying and contracts on company pages, share cards and deep links, and the widget (Swift version first).
4. **With a backend:** push alerts, Senate data, shared caching.

Each new host added in steps 2–3 must also go into `PRIVACY_RECIPIENTS` in `src/legal/privacy.ts`, and into `Legal.recipients` in the iOS port. The privacy test fails if the Expo app contacts a host the policy doesn't list.

---

## Sources

- [Unusual Whales: best congressional trading trackers](https://unusualwhales.com/guides/best-congressional-trading-trackers)
- [Pineify: congress trades tracker comparison](https://pineify.app/congress-trades/congress-stock-trades-tracker)
- [Capitol Gains (App Store)](https://apps.apple.com/us/app/id6760779864) · [Wolf of Washington (App Store)](https://apps.apple.com/app/id6744653240) · [Stock Insider (App Store)](https://apps.apple.com/app/id6737145743)
- [Senate eFD](https://efdsearch.senate.gov/) · [Senate financial disclosure](https://www.senate.gov/legislative/Public_Disclosure/financial-disclosure.htm)
- [Congress.gov API](https://github.com/LibraryOfCongress/api.congress.gov)
- [LDA API](https://lda.senate.gov/api) and its [terms](https://lda.senate.gov/api/tos)
- [SEC RSS feeds](https://www.sec.gov/about/secrss.shtml) · [SEC developer resources](https://www.sec.gov/developer)
- [Expo background task (SDK 58)](https://docs.expo.dev/versions/v58.0.0/sdk/background-task.md)
- [@unitedstates congress-legislators](https://unitedstates.github.io/congress-legislators/committee-membership-current.json)
