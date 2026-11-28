// Tries the configured AI on three made-up complaints. Run: npm run check-ai
// Settings are read from .env or the environment. The key is never printed.
import { aiConfig, callModel, keepSpoken } from "../lib/ai-extract.js";
import { extractLocal } from "../lib/extract-local.js";

const config = aiConfig(process.env);
if (!config) {
  console.log("No AI_API_KEY found. Add it to the .env file, then run this again.");
  process.exit(1);
}

const SAMPLES = [
  { language: "en", issueType: "pothole", text: "There is a big pothole on MG Road in Pune, opposite the city mall, for about two weeks" },
  { language: "hi", issueType: "streetlight", text: "hamari gali number 4 mein light kharab hai, Shiv mandir ke paas, Jaipur, kaafi din se" },
  { language: "hi", issueType: "garbage", text: "इंदौर में स्टेशन रोड पर तीन दिन से कचरा पड़ा है" },
];

console.log(`Model: ${config.model}`);
console.log(`Service: ${config.baseUrl}`);
for (const sample of SAMPLES) {
  console.log(`\nSaid: ${sample.text}`);
  const started = Date.now();
  try {
    const raw = await callModel(sample, config, { timeoutMs: 20000 });
    const kept = keepSpoken(raw, sample.text);
    const rules = extractLocal(sample.text);
    console.log(`Time: ${Date.now() - started} ms (the app gives up after 8000 ms)`);
    console.table(Object.fromEntries(["city", "place", "landmark", "duration"].map((field) =>
      [field, { Model: raw[field], Kept: kept[field], Rules: rules[field] }])));
  } catch (error) {
    console.log(`Failed: ${error.status ? `HTTP ${error.status}` : error.name}. ${error.detail ?? error.message}`);
    process.exitCode = 1;
  }
}
