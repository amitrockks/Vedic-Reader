# Kundali Reader

Upload D1 + D9 chart image and birth details → confirm the parsed chart → in-depth Vedic reading → follow-up chat.

## Run it

```bash
npm install
cp .env.example .env.local   # set MODEL_PROVIDER and the matching API key
npm run dev                  # http://localhost:3000
npm test                     # 25 tests, no API key needed
```

## Choosing the model (Claude or Gemini)

Set `MODEL_PROVIDER=anthropic` or `gemini` in `.env.local`, plus `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`.
You can mix them: `EXTRACT_PROVIDER` (reads the image) and `READ_PROVIDER` (writes the reading) override it per job,
and `EXTRACT_MODEL` / `READ_MODEL` override the model ID. Default Gemini IDs are in `lib/llm/gemini.js`; check
https://ai.google.dev/gemini-api/docs/models for current ones. To add another provider (OpenAI, a local model),
copy `lib/llm/gemini.js`, implement `extractJson` and `streamText`, and register it in `lib/llm/index.js`.

Test each provider on your sample chart before relying on it: image reading quality varies by model.

## How it works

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

- **Dasha dates are approximate.** Charts give whole degrees only, so the first dasha balance can be off by months. Computing positions from birth date/time/place with an ephemeris will fix this (watch the Swiss Ephemeris AGPL licence for a commercial app).
- Only the North Indian layout is supported. Other styles (South Indian, other websites' North Indian variants) need their own extraction prompt and a test image each.
- Rahu/Ketu dignity is not computed (traditions differ). Yogas, combustion and neecha bhanga are left to the model.
- Add before going public: user accounts, rate limits / usage caps, saved charts (SQLite -> Postgres), logging.
- Try a larger model for extraction if you see misreads.
