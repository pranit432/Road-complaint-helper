// Checks the one request format, switching models by settings, and the guard against made-up details.
// No real service is called.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BASE_URL, DEFAULT_MODEL, TIMEOUT_MS, aiConfig, callModel, extract, keepSpoken } from "../lib/ai-extract.js";

const input = { text: "Indore mein Station Road, bank ke paas, teen din se paani bhara hai", language: "hi", issueType: "waterlogging" };
const answer = { problem: "paani bhara hai", city: "Indore", place: "Station Road", landmark: "bank ke paas", duration: "teen din se" };

const ok = (message) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message }] }) });
const good = (fields = answer) => ok({ reasoning: "Thinking", content: JSON.stringify(fields) });
const failed = (body, status) => ({ ok: false, status, json: async () => body });

function service(reply) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, headers: options.headers, raw: options.body, body: JSON.parse(options.body) });
    return reply();
  };
  return { calls, fetchImpl };
}

test("a key alone uses the default service and model", async () => {
  const { calls, fetchImpl } = service(() => good());
  const result = await extract(input, { env: { AI_API_KEY: "k" }, fetchImpl });
  assert.equal(result.mode, "ai");
  assert.equal(result.fields.city, "Indore");
  assert.equal(calls[0].url, `${DEFAULT_BASE_URL}/chat/completions`);
  assert.equal(calls[0].body.model, DEFAULT_MODEL);
});

test("changing only the settings switches to another service, with the same request", async () => {
  const first = service(() => good());
  const second = service(() => good());
  await extract(input, { env: { AI_API_KEY: "one" }, fetchImpl: first.fetchImpl });
  await extract(input, {
    env: { AI_API_KEY: "two", AI_BASE_URL: "https://api.groq.com/openai/v1/", AI_MODEL: "openai/gpt-oss-20b" },
    fetchImpl: second.fetchImpl,
  });
  assert.equal(second.calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(second.calls[0].body.model, "openai/gpt-oss-20b");
  assert.deepEqual({ ...second.calls[0].body, model: 0 }, { ...first.calls[0].body, model: 0 });
});

test("the request holds only shared fields and asks for strict JSON", async () => {
  const { calls, fetchImpl } = service(() => good());
  await extract(input, { env: { AI_API_KEY: "secret-key" }, fetchImpl });
  assert.deepEqual(Object.keys(calls[0].body), ["model", "messages", "response_format"]);
  assert.equal(calls[0].body.response_format.json_schema.strict, true);
  assert.equal(calls[0].headers.authorization, "Bearer secret-key");
  assert.doesNotMatch(calls[0].url + calls[0].raw, /secret-key/);
});

test("any failure uses the built-in rules", async () => {
  for (const reply of [() => failed({}, 429), () => ok({ content: null, refusal: "No" }), () => ok({ content: "not json" })]) {
    const result = await extract(input, { env: { AI_API_KEY: "k" }, fetchImpl: service(reply).fetchImpl });
    assert.equal(result.mode, "rules-fallback");
    assert.equal(result.fields.city, "Indore");
  }
});

test("no key means no request", async () => {
  assert.equal(aiConfig({ AI_MODEL: "something" }), null);
  const { calls, fetchImpl } = service(() => good());
  assert.equal((await extract(input, { env: {}, fetchImpl })).mode, "rules");
  assert.equal(calls.length, 0);
});

test("the timeout fits inside the browser's 15 second wait", () => assert.ok(TIMEOUT_MS < 15000));

test("details the user never said are dropped", () => {
  const kept = keepSpoken({ ...answer, city: "Bhopal", landmark: "State Bank of India", duration: "3 days" }, input.text);
  assert.equal(kept.city, null);
  assert.equal(kept.landmark, null);
  assert.equal(kept.duration, null, "translated wording is not the user's wording");
  assert.equal(kept.place, "Station Road");
  assert.equal(keepSpoken({ place: "station road" }, input.text).place, "station road");
});

test("an HTTP error keeps its status and explanation, in either shape", async () => {
  const config = aiConfig({ AI_API_KEY: "k" });
  for (const body of [{ error: { message: "model not found" } }, [{ error: { message: "model not found" } }]]) {
    await assert.rejects(callModel(input, config, { fetchImpl: async () => failed(body, 404) }),
      (error) => error.status === 404 && error.detail === "model not found");
  }
});

test("a landmark keeps the word that says where it is", async () => {
  const said = { ...input, text: "There is a pothole on MG Road in Pune, opposite the city mall" };
  const reply = (landmark) => service(() => good({ problem: null, city: "Pune", place: "MG Road", landmark, duration: null })).fetchImpl;
  const run = async (landmark) => (await extract(said, { env: { AI_API_KEY: "k" }, fetchImpl: reply(landmark) })).fields.landmark;
  assert.equal(await run("city mall"), "opposite the city mall");
  assert.equal(await run("opposite the city mall"), "opposite the city mall");
  assert.equal(await run("MG Road"), "MG Road", "a different landmark from the model is not replaced");
  assert.equal(await run(null), "opposite the city mall");
});
