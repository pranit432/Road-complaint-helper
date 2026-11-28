# Road Complaint Helper

Report road and street problems by speaking Hindi, English or Hinglish. The app turns what you say into a structured complaint, saves it, and helps you send it on WhatsApp or paste it into a city portal.

It is for people who can explain a problem aloud but find written forms difficult.

## Run locally

```bash
docker compose up
```

Open http://localhost:8080. Use `localhost`, not a network IP address, or the browser blocks the microphone. Use Chrome.

No `.env` file or keys are needed. AI extraction is optional and falls back to built-in rules.

Without Docker (Node 22 or newer):

```bash
npm ci
npm run dev
```

Run the tests with `npm test`.

## Demo steps

1. Tap **Tap and speak** and say "complaint karni hai".
2. The app starts in English. Use the **English / हिंदी** switch at the top, or answer a question with just "Hindi" or "English".
3. Say the problem, for example "sadak pe bada gaddha hai", and confirm the type.
4. Describe it, for example "Pune mein MG Road, Sharma store ke paas, do din se".
5. Answer any missing question, then the danger question.
6. Listen to the review. Say "change landmark" to correct a field, then "haan" to save.
7. Say or type a mobile number, confirm it on screen and type a 4-digit PIN. Use made-up details in demos.
8. Share on WhatsApp or copy the letter.

Add `?mode=rules` to the address to force built-in extraction, even when a key is set.

## Environment variables

All are optional. See `.env.example`.

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Turns on AI extraction. Never commit it. |
| `GEMINI_MODEL` | Model name. Default: `gemini-flash-latest`. |
| `DB_PATH` | SQLite file. Docker default: `/app/data/app.db`. |

## How it works

- **Speech:** the browser's Web Speech API listens and speaks. The microphone opens only after the app finishes speaking.
- **Details:** built-in rules find clear durations, landmarks, places and known cities. They leave a field empty rather than guess. With a key, Gemini fills fields first and rules fill the gaps. If Gemini fails, times out (8 seconds) or is rate limited, rules are used.
- **Review:** nothing is saved to the database before a clear "yes". Every field can be corrected.
- **Safety:** warnings come from a fixed list in `lib/issues.js`, never from a model.
- **Storage:** SQLite on a Docker volume.

## Using your voice

After the first tap, the report questions can be answered by voice. Touch may still be needed for:

- the PIN, which is always typed
- browser permission prompts
- opening WhatsApp or copying, when the browser blocks it after a spoken request

Every question also has a typed or tapped backup.

## Limits

- The app **does not send complaints to any government office** and does not track repairs.
- Sharing sets the status to "Opened in WhatsApp". It becomes "Sent by you" only if you say you sent it. Neither means anyone received it.
- **Phone numbers are not verified.** There is no OTP and no PIN reset.
- A 4-digit PIN is weak. Wrong PINs lock the account (10 minutes, then 1 hour, then 24 hours), and attempts are limited. Someone who knows a number could lock its owner out. A leaked database would expose short PINs despite hashing.
- The limit is 5 complaints per account per day (Indian time). More accounts can get around it.
- Request limits are kept in memory. They reset on restart, assume one server, and rely on the host's proxy for visitor addresses.
- **Delete** hides your complaints. The records stay in the database, and your account remains.
- Anyone with a complaint number, including people you share the letter with, can see its type, status and date.
- There is **no end-to-end encryption**, and the SQLite file is not encrypted.
- An unfinished draft stays in the browser for up to 24 hours. On a shared phone, finish or cancel it.
- Hindi voices and mixed-language recognition vary between devices.
- No city helpline directory yet: WhatsApp opens the contact picker.

## Outside services

| Service | Used for | Risks |
|---|---|---|
| Browser speech recognition | Voice input | May send audio online (Chrome uses its vendor's service), needs internet, works best in Chrome |
| Browser speech output | Spoken questions | Some devices have no Hindi voice; text stays on screen |
| Gemini API (optional) | Pulling details from the description | Descriptions go to Google; quotas, cost and availability can change |
| WhatsApp links | Sharing | The user must press Send; the app cannot confirm delivery |
| Google Maps link (optional) | Sharing a location, only if allowed | The link reveals the location to whoever receives it |

## Deploy on Railway (optional)

1. Connect the GitHub repository and deploy from the Dockerfile.
2. Add a volume mounted at `/app/data`.
3. Set `GEMINI_API_KEY` in Railway variables only.
4. Generate a domain, and set a usage limit for the key in your Google account.
