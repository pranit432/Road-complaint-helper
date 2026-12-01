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

## Project structure

```
road-complaint-helper/
├── app/                      Next.js App Router: pages, styles and API routes
│   ├── layout.js             Root layout. Loads Noto Sans and Noto Sans Devanagari with next/font (self-hosted)
│   ├── page.js               Home screen: AI chip, language switch, action buttons, mic. Shows VoiceTurn during a task
│   ├── globals.css           Design tokens (colours, fluid sizes), home, mic control and question-screen styles
│   └── api/
│       ├── auth/             Phone + PIN sign-in, session and sign-out
│       ├── complaints/       Save, list and delete (hide) the signed-in user's complaints
│       │   └── [number]/     Look up one complaint by number; update its status
│       ├── config/           Tells the browser whether an AI key is set
│       └── extract/          Pulls details out of a description (any compatible AI model, with built-in rules as backup)
├── components/               Browser-side UI (presentation) and the speech/data glue
│   ├── Mic.js                Mic control. Takes `state`: idle | speaking | listening | processing | error
│   ├── VoiceTurn.js          One question on screen: prompt, mic, transcript, typed input, choices, review, saved letter
│   └── useVoiceIO.js         Hook that connects the conversation flow to speech, the screen and the API
├── lib/                      App logic. No UI
│   ├── flow.js               The conversation: report, status check and delete
│   ├── speech.js             Browser speaking and listening (Web Speech API)
│   ├── strings.js            Every line the app shows or speaks, in English and Hindi
│   ├── parse.js              Turns speech or typed text into answers: yes/no, commands, phone, language
│   ├── issues.js             Issue types, keywords and the fixed safety warnings
│   ├── extract-local.js      Built-in rule-based extraction of duration, landmark, place and city
│   ├── ai-extract.js         Optional AI extraction. It only fills fields
│   ├── letter.js             The complaint letter template
│   ├── complaints.js         Saving, listing and status rules
│   ├── auth.js               Phone + PIN accounts, hashing, lockouts, session tokens
│   ├── db.js                 SQLite database; creates tables on first use
│   ├── ratelimit.js          In-memory request limits
│   ├── storage.js            Unfinished draft, kept in this browser only
│   └── http.js               Helpers shared by the API routes
├── tests/                    `npm test`: flow, language and server tests
├── todo_design/              Claude Design export used as the UI reference. Not part of the app
├── Dockerfile, docker-compose.yml, .env.example, next.config.js
└── package.json
```

### What each component takes

| Component | Props | Notes |
|---|---|---|
| `Mic` | `state` (`idle`, `speaking`, `listening`, `processing`, `error`), `lang` (`hi`, `en` or `both`), `dark` (bool), `onTap` (function), `label` (optional text) | Only renders `state`. It never starts or stops speech. Animations stop under `prefers-reduced-motion`. |
| `VoiceTurn` | `io` (the object returned by `useVoiceIO`) | Reads `view`, `phase`, `transcript`, `micError`, `answer`, `startMic` and `markTyping`. Maps `phase` and `micError` to a `Mic` state. |
| `useVoiceIO()` | none | Returns `lang`, `chooseLanguage`, `view`, `busy`, `phase`, `transcript`, `micError`, `message`, `ai`, `support`, `toastText`, `run`, `answer`, `startMic`, `markTyping`. |
| `Home` (`app/page.js`) | none | Calls `useVoiceIO()`. Shows `VoiceTurn` while a task is running. |

## Environment variables

All are optional. See `.env.example`.

| Variable | Purpose |
|---|---|
| `AI_API_KEY` | Turns on AI extraction. Never commit it. |
| `AI_BASE_URL` | Any OpenAI-style chat completions API. Default: Gemini, `https://generativelanguage.googleapis.com/v1beta/openai`. Groq: `https://api.groq.com/openai/v1`. |
| `AI_MODEL` | Default: `gemini-3.5-flash-lite`. For Groq: `openai/gpt-oss-20b`. |
| `DB_PATH` | SQLite file. Docker default: `/app/data/app.db`. |

## How it works

- **Speech:** the browser's Web Speech API listens and speaks. The microphone opens only after the app finishes speaking.
- **Details:** built-in rules find clear durations, landmarks, places and known cities. They leave a field empty rather than guess. With a key, the configured model's values are used first. Switching models needs only new `AI_` settings. Services differ in what they accept, so check each one and rules fill the gaps. A location or duration from the model is kept only if it matches words the user said. To try a key, put it in `.env` and run `npm run check-ai`. If the service fails, times out (8 seconds) or is rate limited, rules are used.
- **Review:** nothing is saved to the database before a clear "yes". Every field can be corrected.
- **Safety:** warnings come from a fixed list in `lib/issues.js`, never from a model.
- **Storage:** SQLite on a Docker volume.

## Show and speak

With AI on, the first question offers **Show a photo**. The model may only answer with a problem type from the app's own list, or "unsure". You confirm it by voice, then say where it is and since when. The photo is resized in the browser, which removes location data, and is sent to the AI service only if you choose one this way. It needs a model that accepts images; with other models, or without a key, you choose the type yourself. A tap is needed to open the camera.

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
| An AI API (optional): Gemini by default, Groq or another compatible one by settings | Pulling details from the description | Descriptions go to that service. On Gemini's free tier Google may use them to improve its products, and people may review them. Quotas, cost, terms, models and availability can change |
| WhatsApp links | Sharing | The user must press Send; the app cannot confirm delivery |
| Google Maps link (optional) | Sharing a location, only if allowed | The link reveals the location to whoever receives it |

## Deploy on Railway (optional)

1. Connect the GitHub repository and deploy from the Dockerfile.
2. Add a volume mounted at `/app/data`.
3. Set `AI_API_KEY` (and `AI_BASE_URL`, `AI_MODEL` if not using Gemini) in Railway variables only.
4. Generate a domain, and check the key's usage limits and billing.
