# Vedic Reader

Enter birth details (or upload a D1 + D9 chart image) → charts → in-depth Vedic reading → follow-up chat.

## Run it

```bash
npm install
cp .env.example .env.local   # set MODEL_PROVIDER and the matching API key
npm run dev                  # http://localhost:3000
npm test                     # 70 tests, no API key needed
```

## Choosing the model (Claude or Gemini)

Set `MODEL_PROVIDER=anthropic` or `gemini` in `.env.local`, plus `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`.
You can mix them: `EXTRACT_PROVIDER` (reads the image) and `READ_PROVIDER` (writes the reading) override it per job,
and `EXTRACT_MODEL` / `READ_MODEL` override the model ID. Default Gemini IDs are in `lib/llm/gemini.js`; check
https://ai.google.dev/gemini-api/docs/models for current ones. To add another provider (OpenAI, a local model),
copy `lib/llm/gemini.js`, implement `extractJson` and `streamText`, and register it in `lib/llm/index.js`.

Test each provider on your sample chart before relying on it: image reading quality varies by model.

## Reading cache

Finished readings are stored as small JSON files in `data/readings/` (ignored by git), keyed by the exact chart,
birth details, conversation and part. Asking for the same reading again is instant and makes no AI request;
"Write a fresh reading" replaces it. Settings in `.env.local` (all optional):
`READING_CACHE=off` disables it, `READING_CACHE_DAYS=30` is how long an answer is reused (dasha "now" statements
go stale), `READING_CACHE_DIR=path` moves the folder. The files hold reading text, so treat them as personal data.
This needs a disk that persists: fine locally or on a server/VPS, but not on serverless hosts such as Vercel,
where the cache quietly switches itself off. Swap `lib/cache.js` for Postgres or Redis before deploying there.

## Accounts, credits and payments (foundation)

`lib/billing/` and `lib/store/` hold the rules for a paid service: accounts identified by phone number, a credits
ledger (readings and follow-up questions), payment records and daily usage limits. Nothing in the web app uses
them yet; they are the base for the WhatsApp chat. See `docs/whatsapp-roadmap.md` for what is done and what comes next.
Data is stored in `data/app.json` (ignored by git; it holds phone numbers, so treat it as personal data).

## Two ways in

**From birth details (recommended).** Date, 24-hour time and place. The app looks the place up (Open-Meteo geocoding:
latitude, longitude, IANA time zone), converts local time to UTC with the zone's historical rules, then calculates
sidereal (Lahiri) positions, the ascendant, D1 and D9 in plain JavaScript (`lib/astro/`). No AI is involved in the
chart, so it cannot be misread. The exact Moon longitude and birth moment also give a precise Vimshottari dasha,
and every planet gets its nakshatra and pada.

**From a chart image.** The vision-model flow described below. Use it to compare with a chart from another site,
or when the birth time is unknown but a chart exists.

Accuracy: planets, nodes and ascendant agree with the Swiss Ephemeris to within about 0.01 degrees (see
`test/astro.test.js`, 55 reference cases from `scripts/generate-reference.py`). A planet within about 0.01 degrees of a
sign or navamsa boundary could land on the other side in another program. Mean node is the default; true node is in
Advanced. Charts calculated by other sites can differ by a degree or more if they use a different ayanamsa or node.

Licences: planets use `astronomy-engine` (MIT); time zones use `luxon` (MIT). Nothing here is AGPL.
Open-Meteo's free geocoding is for non-commercial use, so swap `lib/astro/geocode.js` for a paid provider before a commercial launch.

## How it works (image mode)

```
image ──► /api/extract   vision model transcribes cells -> JSON        (lib/extract.js, prompts/extraction.md)
          lib/chart.js   whole-sign rules + validation in plain code     (the rules from your skill)
          UI             redraws the chart as SVG, user fixes mistakes   (components/NorthIndianChart.js)
confirm ─► /api/chat     rebuilds + re-validates server-side, computes
                         dignity/aspects/vargottama/dasha in code, then
                         the model writes the reading from clean facts      (lib/context.js, prompts/interpretation.md)
```

Key idea: the model only *transcribes* (which planets are in which cell, and the sign number printed there).
Houses, signs, dignities, aspects and dasha dates are never left to the model.

## Safety nets against misreads

- Each printed sign number "votes" for the lagna it implies; a wrong lagna is caught (`inferLagna`).
- All 9 grahas must be present, and Rahu/Ketu must be 6 houses apart.
- D1: Mercury within 1 house of the Sun, Venus within 2.
- One automatic re-read if checks fail, then the user sees the parsed chart and can fix it.
- The server re-validates the confirmed chart, so a bad chart never reaches the reading.

## Known limits (next steps)

- **Dasha dates are approximate in image mode only.** Image charts give whole degrees, so the first dasha balance can be off by months. In birth-details mode they are accurate to about a day.
- Birth places beyond 66 degrees north or south are not supported (the ascendant is not well defined there); this does not affect India or anywhere in the tropics and mid-latitudes. If the place search does not know a small town, enter its coordinates by hand. Unknown birth time is not supported in birth-details mode.
- Only the North Indian layout is supported. Other styles (South Indian, other websites' North Indian variants) need their own extraction prompt and a test image each.
- Rahu/Ketu dignity is not computed (traditions differ). Combustion and moolatrikona are computed; yogas and neecha bhanga are left to the model.
- Add before going public: user accounts, rate limits / usage caps, saved charts (SQLite -> Postgres), logging.
- Try a larger model for extraction if you see misreads.

## Sign-in and saved readings

Visitors can still calculate charts and read without an account. Signed-in users get readings saved automatically
(including follow-up questions) under **My readings**, up to 50 per account.

- **Email link**: works with no setup in development (the link is shown on the page and printed in the server console).
  For production set `SMTP_URL` and `EMAIL_FROM`. Links work once and expire after 15 minutes.
- **Google**: in Google Cloud Console create an OAuth client (Web application), add the redirect URI
  `${APP_URL}/api/auth/google/callback`, then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- Set `AUTH_SECRET` and `APP_URL` before deploying. Sessions last 30 days in an httpOnly cookie.
- Data lives in `data/app.json` for now; moving to Postgres is a planned step.

## Credits (paywall)

Set `PAYWALL=on` to require sign-in and credits. Off by default (everything stays free, no sign-in needed).

- A full reading costs 1 reading credit per chart. Opening it again, retrying failed parts and reopening a saved reading are free.
  Changing any birth detail is a new chart and needs a new credit.
- Each follow-up question costs 1 question credit, returned automatically if the AI call fails.
- New accounts get `SIGNUP_READINGS` (default 1) and `SIGNUP_QUESTIONS` (default 3) once.
- `/buy` sells packs. Until a real payment provider is connected this is **test mode only**: buying adds credits with no money
  taken, and production refuses checkout (HTTP 503). Real payments are the next step.
- `MODEL_PROVIDER=stub` (development only) answers with canned text so you can try everything without an AI key or cost.

## Razorpay payments

1. Create a Razorpay account and, in **Test mode**, generate API keys (Dashboard > Account & Settings > API keys).
2. Set `RAZORPAY_KEY_ID` (`rzp_test_...`) and `RAZORPAY_KEY_SECRET`. `/buy` now opens Razorpay Checkout.
3. Add a webhook (Dashboard > Webhooks) pointing to `${APP_URL}/api/billing/webhook`, event **payment.captured**, with a secret you
   choose, and set it as `RAZORPAY_WEBHOOK_SECRET`. The webhook credits users who paid but closed the tab. Razorpay cannot reach
   `localhost`; to test it locally use a tunnel such as ngrok. The in-page confirmation works without it.
4. Test with Razorpay's test card/UPI details. Switching to live keys later needs no code changes (Razorpay KYC required first).

Credits are added only after a verified signature (checkout) or a verified webhook (amount must match the order), and only once.

## Database

Locally accounts, credits and saved readings live in `data/app.json`. When `DATABASE_URL` is set (production) they live in
Postgres instead; tables are created automatically. `test/store-contract.test.js` runs the same checks against both. See
`DEPLOY.md` for putting the app on Render.

## Requiring sign-in (free mode)

Set `REQUIRE_LOGIN=on` so only signed-in accounts can use the AI (readings, follow-up questions, chart-image upload).
Calculating charts stays open to everyone. While credits are off, each account is capped per day by `DAILY_READINGS`
(default 5), `DAILY_QUESTIONS` (60) and `DAILY_EXTRACTS` (10). Requests that fail, and readings served from the saved copy, do not count. With `PAYWALL=on`, sign-in is always required. `DAILY_READINGS` counts readings (one per chart per day); trying the same chart again is free.

## Free preview

With `PAYWALL=on` and `PREVIEW_PARTS=2`, a signed-in user gets the first two parts of the reading free (chart signature, D1, D9,
career and relationships). The rest (health, dasha and timing, spiritual themes, remedies, synthesis) is written only after they
spend one reading credit with "Unlock the full reading", so unpaid users cost you less AI usage. The preview counts toward
`DAILY_READINGS`. Saved previews reopen from My readings with the unlock button.

## Admin page

Set `ADMIN_EMAILS` to your sign-in email (comma-separate more than one). Signed in with that address, an **Admin** link appears in the
header and `/admin` shows account totals, new sign-ups (24 h / 7 d / 30 d), readings saved, paid orders and revenue, sales by pack, and the
newest 100 accounts with their credits. Everyone else, signed in or not, gets "Not found".
