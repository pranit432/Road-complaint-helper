# Road Complaint Helper

Report road and street problems by speaking Hindi, English or Hinglish. The app turns what you say into a structured complaint, saves it, and helps you send it on WhatsApp or paste it into a city portal. You can add a photo, look back at your saved complaints, and see a map of problems that people chose to share.

It is for people who can explain a problem aloud but find written forms difficult.

## Run locally

```bash
docker compose up
```

Open http://localhost:8080. Use `localhost`, not a network IP address, or the browser blocks the microphone. Use Chrome. Building the app needs internet, including to download its fonts from Google Fonts.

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
9. Open **My complaints** to see saved complaints.
10. Open **Problem map**, or tap the mic and say "map" or "naksha".

To demo photos: at the review, **Add photo** attaches one. With an AI key, **Show a photo** on the first question also suggests the problem type (see below). Use photos without faces or number plates.

Add `?mode=rules` to the address to force built-in extraction, even when a key is set.

## Project structure

```
road-complaint-helper/
├── app/                      Next.js App Router: pages, styles and API routes
│   ├── layout.js             Root layout. Loads Noto Sans and Noto Sans Devanagari with next/font (self-hosted)
│   ├── page.js               Home screen, My complaints, language switch, settings. Shows VoiceTurn during a task
│   ├── globals.css           Design tokens and screen styles
│   └── api/
│       ├── auth/             Phone + PIN sign-in, session and sign-out
│       ├── complaints/       Save (with an optional photo), list and delete the signed-in user's complaints
│       │   └── [number]/     Look up one complaint by number; update its status
│       │       └── photo/    The photo or thumbnail, for the signed-in owner only
│       ├── config/           Tells the browser whether an AI key is set
│       ├── map/              Public: rounded positions, problem types and counts
│       ├── extract/          Pulls details out of a description (AI if configured, with built-in rules as backup)
│       └── photo-type/       Asks the AI to suggest a problem type from a photo
├── components/               Browser-side UI and the speech/data glue
│   ├── Mic.js                Mic control
│   ├── VoiceTurn.js          One question on screen: prompt, mic, transcript, typed input, choices, review, saved letter
│   ├── useVoiceIO.js         Connects the conversation flow to speech, the screen, photos, sharing and the API
│   ├── ProblemMap.js         The problem map screen
│   ├── TileMap.js            Draws OpenStreetMap tiles and markers
│   ├── MapOptIn.js           The map choice on the review screen
│   ├── ComplaintsScreen.js   My complaints: list, details, photo viewer, share and copy
│   ├── LatestCard.js         Latest complaint on the home screen
│   ├── PhotoPicker.js        Optional photo on the review screen
│   ├── PhotoAsk.js           "Show a photo" on the first question
│   ├── photo-resize.js       Resizes and re-encodes photos in the browser
│   ├── HelpSheet.js          The "?" list of voice commands
│   ├── SettingsSheet.js      Voice settings
│   └── VoicePicker.js        Chooses and tests a voice
├── lib/                      App logic. No UI
│   ├── flow.js               The conversation: report, status check and delete
│   ├── speech.js             Browser speaking and listening (Web Speech API)
│   ├── strings.js            App text in English and Hindi
│   ├── parse.js              Turns speech or typed text into answers: yes/no, commands, phone, language
│   ├── issues.js             Issue types, keywords and the fixed safety warnings
│   ├── extract-local.js      Built-in rule-based extraction of duration, landmark, place and city
│   ├── ai-extract.js         Optional AI: details from text, and a problem type from a photo
│   ├── map.js                Map rounding, totals and tile maths
│   ├── photo.js              Server checks for uploaded photos
│   ├── letter.js             The complaint letter template
│   ├── complaints.js         Saving, listing, photos and status rules
│   ├── auth.js               Phone + PIN accounts, hashing, lockouts, session tokens
│   ├── db.js                 SQLite database; creates and updates tables on first use
│   ├── ratelimit.js          In-memory request limits
│   ├── storage.js            Unfinished draft, kept in this browser only
│   └── http.js               Helpers shared by the API routes
├── scripts/check-ai.js       Tries your AI key on made-up complaints (`npm run check-ai`)
├── tests/                    `npm test`
├── Dockerfile, docker-compose.yml, .env.example, next.config.js
└── package.json
```

### What each component takes

| Component | Props | Notes |
|---|---|---|
| `Mic` | `state` (`idle`, `speaking`, `listening`, `processing`, `error`), `lang` (`en` or `hi`), `dark` (bool), `onTap` (function), `label` (optional text) | Only renders `state`. It never starts or stops speech. |
| `VoiceTurn` | `io` (the object returned by `useVoiceIO`) | Reads `view`, `phase`, `transcript`, `micError`, `answer`, `leave`, `startMic` and `markTyping`. Passes `io` to the photo controls. |
| `useVoiceIO()` | none | Returns the screen state and actions: `lang`, `chooseLanguage`, `view`, `busy`, `phase`, `transcript`, `micError`, `message`, `ai`, `support`, `toastText`, `run`, `answer`, `leave`, `startMic`, `markTyping`, `screen`, `setScreen`, `complaints`, `loadComplaints`, `shareComplaint`, `photo`, `addPhoto`, `removePhoto`, `mapChoice`, `addToMap`, `removeFromMap`. |
| `Home` (`app/page.js`) | none | Calls `useVoiceIO()`. Shows `VoiceTurn` while a task is running, otherwise the home screen or My complaints. |

## Environment variables

All are optional. See `.env.example`.

| Variable | Purpose |
|---|---|
| `AI_API_KEY` | Turns on AI extraction. Never commit it. |
| `AI_BASE_URL` | Any OpenAI-style chat completions API. Default: Gemini, `https://generativelanguage.googleapis.com/v1beta/openai`. Groq: `https://api.groq.com/openai/v1`. |
| `AI_MODEL` | Default: `gemini-3.5-flash-lite`. For Groq: `openai/gpt-oss-20b`. |
| `DB_ENCRYPTION_KEY` | Optional, 32+ random characters. Encrypts complaint text and photos saved from then on. |
| `DB_PATH` | SQLite file. Docker default: `/app/data/app.db`. |

## How it works

- **Speech:** the browser's Web Speech API listens and speaks. The microphone opens only after the app finishes speaking.
- **Details without AI:** built-in rules find clear durations, landmarks, places and known cities. They leave a field empty rather than guess.
- **Details with AI:** the description goes through the app's server to the configured model **before** you confirm the complaint. A **city, place, landmark or duration** from the model is kept only if it matches words you said. The model's values are used first and the rules fill gaps. If the service fails, takes more than 8 seconds or hits the app's request limit, only the rules are used.
- **Choosing a model:** switching needs only new `AI_` settings, but services differ in what they accept. **Only Gemini (`gemini-3.5-flash-lite`) has been tried with a real key.** Groq has not. To try your key, put it in `.env` and run `npm run check-ai`.
- **Review:** the complaint is not saved to the database before a clear "yes". Every field can be corrected.
- **Safety:** warnings come from a fixed list in `lib/issues.js`, never from a model.
- **Storage:** SQLite on a Docker volume, including any attached photo and its thumbnail.
- **My complaints:** when signed in, lists your saved complaints, newest first, with their photos and sharing buttons. The home screen shows the latest one. A spoken status check reads the latest and then opens the list. When signed out, it can look one up by number.
- **Help and settings:** "?" lists the voice commands. Settings can choose and test a voice where the browser offers Google voices.

## Photos

A photo is always optional. The browser resizes it and saves it again as a JPEG, which removes location data and other hidden details. **It does not hide faces, number plates or anything else visible.**

- **Add photo** (review screen): attaches the photo to the complaint. This button does not send it to AI.
- **Show a photo** (first question, only with AI on): sends the photo to the AI service to suggest a problem type. **It also attaches that photo to the complaint, even if you reject the suggestion.** Check the review screen, and remove it there if you don't want it saved.
- Until the complaint is saved, the photo is held in page memory, not in the saved draft, so reloading the page drops it.
- Once saved, the photo and a thumbnail are stored in the database, which is **not encrypted**. The app shows them only to the signed-in owner. Looking up a complaint by number does not show them.
- Sharing a photo uses the device's share sheet where the browser supports sharing files. Otherwise the app opens WhatsApp with the text only. Sharing photos on a real phone has not been tested.

## Problem map

A map showing where reported problems are, and what kind.

- **Opt-in only.** At the review, **I'm at the problem: add it to the map** uses the device's location. Nothing goes on the map without that tap. A location added to the letter does not put a report on the map. Tap it only when you are at the problem.
- **Approximate.** The browser rounds the position to three decimal places (a grid of roughly 100 metres) before sending it, and the server rounds it again. The map position is not added to the letter. A position the device says could be more than 1 km out is refused.
- **What anyone can see:** the rounded position, problem types and counts, without signing in. No names, phone numbers, descriptions, photos or complaint numbers. In a place with few homes or few reports, this may still suggest who reported.
- **Counting:** one account counts once per problem type in one spot. Reports are not verified, and phone numbers are not verified, so counts can be faked with several accounts. Fixed problems stay on the map until the reporter deletes their complaints.
- **Voice:** open it from the home mic by saying "map" or "naksha". **Hear summary** reads the totals aloud.
- **Demo:** add `?sample=map` to the address to show made-up points under a "Sample data" banner. They are never saved. Say they are sample data when presenting them.

## Show and speak

With AI on, the first question offers **Show a photo**. The model may only answer with a problem type from the app's own list (not "Other"), or "unsure". You confirm the suggestion by voice or tap, then say where it is and since when. If it is unsure or fails, you choose the type yourself. It needs a model that accepts images; a text-only model, which may include the Groq example above, cannot do this. A tap is needed to open the camera or file picker. Without a key, the button is hidden. Recognition accuracy on real street photos has not been measured.

## Using your voice

After the first tap, the report questions can be answered by voice. Touch may still be needed for:

- the PIN, which is always typed
- browser permission prompts
- opening WhatsApp or copying, when the browser blocks it after a spoken request

Every question also has a typed or tapped backup.

## Limits

- The app **does not send complaints to any government office** and does not track repairs.
- Sharing sets the status to "Opened in WhatsApp". It becomes "Sent by you" only if you say you sent it. Neither means anyone received it. With a photo, the device's share sheet may offer other apps, and the status says WhatsApp whichever one is chosen.
- **Phone numbers are not verified.** There is no OTP and no PIN reset.
- A 4-digit PIN is weak. Wrong PINs lock the account (10 minutes, then 1 hour, then 24 hours), and attempts are limited. Someone who knows a number could lock its owner out. A leaked database would expose short PINs despite hashing.
- The limit is 5 complaints per account per day (Indian time). More accounts can get around it.
- Request limits are kept in memory. They reset on restart, assume one server, and rely on the host's proxy for visitor addresses.
- **Delete** hides your complaints, takes them off the map, and clears their map positions, photos and thumbnails from the records. The other details stay in the database, and your account remains. This is not secure erasure: traces may remain in database files or backups.
- Anyone with a complaint number, including people you share the letter with, can see its type, status and date.
- There is **no end-to-end encryption**, and the SQLite file as a whole is not encrypted (see Security for the optional field encryption).
- An unfinished draft stays in the browser for up to 24 hours. On a shared phone, finish or cancel it.
- Hindi voices and mixed-language recognition vary between devices.
- No city helpline directory yet: WhatsApp opens the contact picker.

## Security

- The AI key stays on the server. `.env`, cookie files and logs are ignored by Git and Docker.
- PINs are hashed with bcrypt, only a hash of each session token is stored, and the session cookie is `httpOnly` and `SameSite=Lax` (`Secure` over HTTPS).
- Database queries pass user input as parameters.
- Security headers include a Content Security Policy that allows only this app and OpenStreetMap tiles. It still allows inline scripts, which Next.js needs.
- Oversized requests are cut off while being read. Request limits are described under Limits.
- **Optional encryption:** with `DB_ENCRYPTION_KEY` set, the description, city, place, landmark, duration, letter location link and photos are encrypted (AES-256-GCM) when saved. It is **off by default**. Earlier rows are not converted. Phone numbers, problem type, status, dates and rounded map positions stay readable. Anyone who gets both the database and the key can read everything. A lost or changed key makes encrypted complaints unreadable.
- **Request limits** also have total caps, so faking an address does not remove them. The cost: one abuser can use up a total cap and block others for a while.
- **Map:** at most 5 map additions per network and 200 in total each day; further complaints are saved off the map. This slows fake hotspots but cannot stop them without verified accounts.
- Not done: phone verification, stronger sign-in than a 4-digit PIN, whole-database encryption, and an independent security review.

## Outside services

| Service | Used for | Risks |
|---|---|---|
| Browser speech recognition | Voice input | May send audio online (Chrome uses its vendor's service), needs internet, works best in Chrome |
| Browser speech output | Spoken questions | Some devices have no Hindi voice; text stays on screen |
| An AI API (optional): Gemini by default, Groq or another compatible one by settings | Pulling details from the description; with **Show a photo**, suggesting a problem type | Descriptions, and photos shown this way, go to that service. On Gemini's free tier Google may use them to improve its products, and people may review them. Quotas, cost, terms, models and availability can change |
| OpenStreetMap tiles | The background of the problem map | Viewing the map sends the viewer's IP address and the area viewed to OpenStreetMap's servers. They have a [usage policy](https://operations.osmfoundation.org/policies/tiles/) and no availability promise; heavier use needs another tile provider |
| Google Fonts | Fonts, downloaded while the app is built | A build can fail if they cannot be downloaded |
| WhatsApp links and the device's share sheet | Sharing | The user must press Send; the app cannot confirm delivery. Photo sharing depends on the device and browser |
| Google Maps link (optional) | Sharing a location, only if allowed | The link reveals the location to whoever receives it |

## Deploy on Railway (optional)

1. Connect the GitHub repository and deploy from the Dockerfile.
2. Add a volume mounted at `/app/data`.
3. Set `AI_API_KEY` (and `AI_BASE_URL`, `AI_MODEL` if not using Gemini) in Railway variables only.
4. Generate a domain, and check the key's usage limits and billing.
