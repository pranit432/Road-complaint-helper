// The conversation: report, status and delete.
// It talks to the screen only through `io`, so it can be tested without a microphone.
//
// io.turn(prompt, options) resolves to one of:
//   { type: "text", text }         speech or typed answer
//   { type: "choice", value, ok }  a tapped button (ok = result of its on-tap action)
//   { type: "silence" } | { type: "back" } | { type: "switch" } | { type: "cancel" } | { type: "home" }
// io.say and io.pause may also resolve to { type: "home" } on screens that allow leaving.

import { ISSUES, dangerWarning, getIssue, matchIssues } from "./issues.js";
import { extractLocal } from "./extract-local.js";
import { buildLetter } from "./letter.js";
import * as parse from "./parse.js";
import { LABELS, UI, spokenNumber, statusText, t, yesNoText } from "./strings.js";

export class Cancelled extends Error {}
class Back extends Error {}
class Left extends Error {} // Home was tapped.

const DETAIL_FIELDS = ["city", "place", "landmark", "duration"];
const OPTIONAL = new Set(["landmark", "duration"]);
const QUESTION = { city: "askCity", place: "askPlace", landmark: "askLandmark", duration: "askDuration", problem: "askProblem" };
const MAX_FAILS = 3;
const REVIEW_ORDER = ["issue_type", "problem", "city", "place", "landmark", "duration", "location_url", "danger"];

// Bumped when the report steps change, so an old saved draft is not resumed at the wrong step.
const DRAFT_VERSION = 2;

export function createDraft(language = "en") {
  return {
    version: DRAFT_VERSION, language, issue_type: null, first_words: "", problem: null, city: null, place: null, landmark: null,
    duration: null, location_url: null, danger: null, extraction_mode: "rules",
    sources: {}, asked: {}, changes: {}, step: 0,
  };
}

export function createSession(io, lang = "en") {
  const session = { lang };
  // True where nothing unsaved can be lost (status, delete, sharing): Home and Cancel leave without asking.
  let canLeave = false;
  const leaveIfHome = (result) => {
    if (result?.type === "home") throw new Left();
  };
  const say = async (key, values) => leaveIfHome(await io.say(t(key, session.lang, values), session.lang, { canLeave }));
  const pause = async (text) => leaveIfHome(await io.pause(text, session.lang, { canLeave }));
  const setLanguage = (next) => {
    session.lang = next;
    io.onLanguage?.(next);
  };
  const yesNoChoices = () => [
    { value: "yes", label: UI.yes[session.lang] },
    { value: "no", label: UI.no[session.lang] },
  ];

  // Ask one question until `read` returns something other than undefined.
  async function ask(prompt, read, options = {}) {
    let fails = 0;
    let notice = "";
    for (;;) {
      const text = typeof prompt === "function" ? prompt(session.lang) : t(prompt, session.lang, options.values);
      const choices = typeof options.choices === "function" ? options.choices(session.lang) : options.choices;
      // A short heading can replace long spoken text on screen.
      const heading = options.heading && [notice, options.heading(session.lang)].filter(Boolean).join(" ");
      const answer = await io.turn(notice ? `${notice} ${text}` : text, { ...options, heading, choices, canLeave, lang: session.lang });
      notice = "";
      leaveIfHome(answer);

      if (answer.type === "back") {
        if (options.canBack) throw new Back();
        continue;
      }
      // Chosen on screen, or by saying "Hindi" / "English".
      const spoken = answer.type === "text" && !options.noCommands ? parse.parseLanguageSwitch(answer.text) : null;
      if (answer.type === "switch" || spoken) {
        setLanguage(spoken ?? answer.lang);
        continue;
      }
      let command = answer.type === "cancel" ? "cancel" : null;
      if (answer.type === "text" && !options.noCommands) command = parse.parseCommand(answer.text);
      if (command === "repeat") continue;
      if (command === "cancel") {
        if (options.quitOnCancel) return null;
        if (canLeave) throw new Left();
        if (options.isCancelCheck) return false;
        const sure = await ask("confirmCancel", readYesNo, { choices: yesNoChoices, isCancelCheck: true, hint: "sayYesNo" });
        if (sure) throw new Cancelled();
        continue;
      }

      if (answer.type !== "silence") {
        const value = await read(answer);
        if (value !== undefined) return value;
      }
      fails += 1;
      notice = t(answer.type === "silence" ? "didNotHear" : options.hint ?? "didNotGet", session.lang);
      if (fails >= (options.maxFails ?? MAX_FAILS)) {
        if (options.onGiveUp !== undefined) return options.onGiveUp;
        await pause(t("stopped", session.lang));
        fails = 0;
        notice = "";
      }
    }
  }

  function readYesNo(answer) {
    if (answer.type === "choice") return answer.value === "yes" ? true : answer.value === "no" ? false : undefined;
    const value = parse.parseYesNo(answer.text);
    return value === null ? undefined : value;
  }

  const confirm = (prompt, options = {}) =>
    ask(prompt, readYesNo, { choices: yesNoChoices, hint: "sayYesNo", ...options });

  // ---------- Report steps ----------

  async function pickFromGrid() {
    let misses = 0;
    for (;;) {
      const picked = await ask("pickType", async (a) => {
        if (a.type === "choice") return a.value;
        const matches = matchIssues(a.text);
        if (matches.length === 1) return matches[0];
        misses += 1;
        if (misses >= 2) return "__other";
        return undefined;
      }, { grid: ISSUES, canBack: true });
      if (picked !== "__other") return picked;
      if (await confirm("chooseOther", { canBack: true })) return "other";
      misses = 0;
    }
  }

  async function chooseType(draft) {
    let heard = "";
    const first = await ask(
      (lang) => {
        const notice = io.aiConfigured ? ` ${t("aiNotice", lang)}` : "";
        return `${t("noPersonal", lang)}${notice} ${t("problemAsk", lang)}`;
      },
      (a) => {
        if (a.type === "choice") return a.value === "__grid" ? [] : a.value === "__photo" ? a.value : [a.value];
        heard = a.text.trim();
        return heard ? matchIssues(heard) : undefined;
      },
      // A photo can only be offered when there is an AI to look at it.
      { grid: ISSUES, canBack: true, allowType: true, photoAsk: Boolean(io.aiConfigured) },
    );
    let key = null;
    if (first === "__photo") {
      const suggested = await Promise.resolve(io.suggestType()).catch(() => null);
      if (ISSUES.some((issue) => issue.key === suggested)) {
        const name = (lang) => t("photoType", lang, { type: getIssue(suggested).name[lang] });
        if (await confirm(name, { canBack: true })) key = suggested;
      } else await say("photoUnsure");
    } else if (first.length === 1 && !heard) key = first[0];
    else if (first.length === 1) {
      const name = (lang) => t("confirmType", lang, { type: getIssue(first[0]).name[lang] });
      if (await confirm(name, { canBack: true })) key = first[0];
    }
    key ??= await pickFromGrid();
    draft.issue_type = key;
    // Keep what the user already said, so they do not have to repeat it.
    if (heard) draft.first_words = heard;
  }

  async function describe(draft) {
    const more = await ask("describe", (a) => (a.type === "text" && a.text.trim() ? a.text.trim() : undefined), {
      canBack: true, allowType: true, long: true, example: true,
    });
    const parts = [draft.first_words, more].filter(Boolean);
    draft.problem = [...new Set(parts)].join(". ").slice(0, 1000);

    draft.language = session.lang;
    let result;
    try {
      result = await io.extract({ text: draft.problem, language: draft.language, issueType: draft.issue_type });
    } catch {
      result = { fields: extractLocal(draft.problem), mode: "rules-fallback" };
    }
    draft.extraction_mode = result.mode;
    for (const field of DETAIL_FIELDS) {
      if (draft.sources[field] === "you") continue;
      const value = result.fields?.[field]?.trim?.() || null;
      draft[field] = value;
      if (value) draft.sources[field] = "auto";
      else delete draft.sources[field];
    }
    draft.sources.problem = "you";
    draft.asked = {};
    io.onDraft?.(draft);
  }

  async function askField(draft, field, { canBack = true } = {}) {
    const choices = (lang) => [
      ...(OPTIONAL.has(field) ? [{ value: "__unknown", label: UI.dontKnow[lang] }] : []),
      ...(field === "place" || field === "city" ? [{ value: "__location", label: UI.useLocation[lang] }] : []),
    ];
    for (;;) {
      const value = await ask(
        (lang) => {
          const hint = (draft.changes[field] ?? 0) >= 2 ? ` ${t("tryDifferent", lang)}` : "";
          return t(QUESTION[field], lang) + hint;
        },
        (a) => {
          if (a.type === "choice") return a.value === "__unknown" ? null : a.value;
          const text = a.text.trim();
          if (OPTIONAL.has(field) && parse.isDontKnow(text)) return null;
          return text ? text.slice(0, field === "problem" ? 1000 : 200) : undefined;
        },
        { choices, canBack, allowType: true, long: field === "problem" },
      );
      if (value === "__location") {
        const url = await io.location();
        if (url) draft.location_url = url;
        await say(url ? "locationAdded" : "locationFailed");
        continue;
      }
      draft[field] = value;
      draft.asked[field] = true;
      if (value) draft.sources[field] = "you";
      else delete draft.sources[field];
      return;
    }
  }

  async function missingDetails(draft) {
    for (const field of DETAIL_FIELDS) {
      if (draft[field] || draft.asked[field]) continue;
      await askField(draft, field);
      io.onDraft?.(draft);
    }
  }

  async function danger(draft) {
    draft.danger = await confirm("askDanger", { canBack: true });
    if (!draft.danger) return;
    const warning = (lang) => `${dangerWarning(draft.issue_type, lang)} ${t("shallContinue", lang)}`;
    while (!(await confirm(warning, { canBack: true, warning: true }))) {
      const sure = await confirm("confirmCancel", { isCancelCheck: true });
      if (sure) throw new Cancelled();
    }
  }

  function reviewRows(draft, lang) {
    return REVIEW_ORDER.map((field) => {
      let value = draft[field];
      if (field === "issue_type") value = getIssue(draft.issue_type).name[lang];
      if (field === "danger") value = yesNoText(draft.danger, lang);
      const source = draft.sources[field] === "auto" ? "found" : "answered";
      return value ? { field, label: LABELS[field][lang], value, tag: UI[source][lang] } : null;
    }).filter(Boolean);
  }

  const spokenReview = (draft, lang) =>
    [t("reviewIntro", lang), ...reviewRows(draft, lang).filter((r) => r.field !== "location_url").map((r) => `${r.label}: ${r.value}.`)].join(" ");

  async function change(draft, field) {
    draft.changes[field] = (draft.changes[field] ?? 0) + 1;
    try {
      if (field === "issue_type") {
        draft.issue_type = await pickFromGrid();
        await danger(draft);
      } else if (field === "danger") await danger(draft);
      else if (field === "location_url") draft.location_url = (await io.location()) ?? null;
      else await askField(draft, field);
    } catch (error) {
      if (!(error instanceof Back)) throw error;
    }
    io.onDraft?.(draft);
  }

  async function review(draft) {
    let readAloud = true;
    // Set after "nothing to change": ask only for the save, without reading everything again.
    let kept = false;
    for (;;) {
      const full = readAloud;
      const question = kept ? "keepAsk" : "reviewAsk";
      const decision = await ask(
        (lang) => (full ? `${spokenReview(draft, lang)} ` : "") + t(question, lang),
        (a) => {
          if (a.type === "choice") {
            if (a.value === "yes") return { save: true };
            if (a.value === "no") return { field: null };
            return a.value.startsWith("field:") ? { field: a.value.slice(6) } : undefined;
          }
          if (parse.parseKeep(a.text, { bareNo: false })) return { keep: true };
          const field = parse.parseFieldName(a.text);
          if (parse.wantsChange(a.text)) return { field };
          const answer = parse.parseYesNo(a.text);
          if (answer === true) return { save: true };
          if (answer === false) return { field };
          return undefined;
        },
        { review: (lang) => reviewRows(draft, lang), heading: (lang) => t(question, lang), choices: yesNoChoices, canBack: true, hint: "sayYesNo" },
      );
      if (decision.save) return;
      const field = decision.keep ? "keep" : decision.field ?? await ask("whatChange", (a) => {
        if (a.type === "choice") {
          if (a.value === "keep") return a.value;
          return a.value.startsWith("field:") ? a.value.slice(6) : undefined;
        }
        return parse.parseFieldName(a.text) ?? (parse.parseKeep(a.text) ? "keep" : undefined);
      }, {
        review: (lang) => reviewRows(draft, lang),
        choices: (lang) => [{ value: "keep", label: UI.keep[lang] }],
        canBack: false,
      });
      kept = field === "keep";
      if (!kept) await change(draft, field);
      readAloud = !kept;
    }
  }

  // ---------- Sign in ----------

  async function signIn() {
    const user = await io.me();
    if (user) return user;
    await say("loginWhy");
    for (;;) {
      const phone = await ask("askPhone", (a) => (a.type === "text" ? parse.parsePhone(a.text) ?? undefined : undefined), {
        allowType: true, inputMode: "tel", hint: "badPhone", private: true,
      });
      // The number is shown on screen and never read aloud.
      if (!(await confirm("confirmPhone", { show: phone }))) continue;
      for (;;) {
        const pin = await ask("askPin", (a) => {
          if (a.type === "choice") return a.value;
          return /^\d{4}$/.test(a.text) ? a.text : undefined;
        }, {
          pin: true, noCommands: true,
          choices: (lang) => [{ value: "__phone", label: UI.otherNumber[lang] }],
        });
        if (pin === "__phone") break;
        const result = await io.auth(phone, pin).catch(() => ({ ok: false }));
        if (result.ok) {
          if (result.created) await say("accountCreated");
          return result;
        }
        if (result.reason === "wrong_pin") await say("wrongPin", { n: result.triesLeft });
        else {
          const key = result.reason === "locked" ? "locked" : result.reason === "rate" ? "tooMany" : "authFailed";
          await pause(t(key, session.lang, { n: result.minutes }));
          break;
        }
      }
    }
  }

  // ---------- Save and share ----------

  async function save(draft) {
    for (;;) {
      await signIn();
      draft.language = session.lang;
      const result = await io.save(draft).catch(() => ({ ok: false, reason: "error" }));
      if (result.ok) return result.number;
      if (result.reason === "limit") {
        await say("limit");
        return null;
      }
      if (result.reason === "auth") continue;
      if (!(await confirm("saveFailed"))) return null;
    }
  }

  async function share(draft, number) {
    canLeave = true;
    try {
      await offerSharing(draft, number);
    } catch (error) {
      if (!(error instanceof Left)) throw error;
    } finally {
      canLeave = false;
    }
  }

  async function offerSharing(draft, number) {
    const letter = buildLetter(draft, number);
    const shown = { number, letter };
    await say("saved", { number: spokenNumber(number) });
    await say("notSent");
    const choices = (lang) => [
      { value: "whatsapp", label: UI.whatsapp[lang], action: () => io.openWhatsApp(letter) },
      { value: "copy", label: UI.copy[lang], action: () => io.copy(letter) },
      { value: "done", label: UI.done[lang] },
    ];
    for (;;) {
      const picked = await ask("shareAsk", (a) => {
        if (a.type === "choice") return a;
        if (parse.wantsWhatsApp(a.text)) return { value: "whatsapp" };
        if (parse.wantsCopy(a.text)) return { value: "copy" };
        if (parse.wantsDone(a.text) || parse.parseYesNo(a.text) === false) return { value: "done" };
        return undefined;
      }, { choices, saved: shown, onGiveUp: { value: "done" } });

      if (picked.value === "done") return;
      // A tapped button has already run its action; a spoken request runs it now.
      const ok = picked.ok !== undefined
        ? await picked.ok
        : await (picked.value === "whatsapp" ? io.openWhatsApp(letter) : io.copy(letter));
      if (picked.value === "whatsapp") {
        if (ok) await io.setStatus(number, "opened").catch(() => {});
        await say(ok ? "waOpened" : "waBlocked");
      } else {
        // Copying never changes the status.
        await say(ok ? "copied" : "copyBlocked");
      }
    }
  }

  async function report(saved) {
    let draft = null;
    if (saved?.issue_type && saved.version === DRAFT_VERSION) {
      const restore = await confirm("restore", { quitOnCancel: true });
      if (restore === null) return; // Cancelling here keeps the draft for later.
      if (restore) draft = saved;
      else io.clearDraft();
    }
    draft ??= createDraft(session.lang);

    const steps = [chooseType, describe, missingDetails, danger, review];
    const skipped = (index) => steps[index] === missingDetails && DETAIL_FIELDS.every((f) => draft[f] || draft.asked[f]);
    let index = Math.min(draft.step, steps.length - 1);
    try {
      while (index < steps.length) {
        draft.language = session.lang;
        if (!skipped(index)) {
          try {
            await steps[index](draft);
          } catch (error) {
            if (!(error instanceof Back)) throw error;
            // Going back lets the user answer the earlier question again.
            do index -= 1; while (index > 0 && steps[index] === missingDetails);
            index = Math.max(index, 0);
            continue;
          }
        }
        index += 1;
        draft.step = Math.min(index, steps.length - 1);
        io.saveDraft(draft);
      }
      const number = await save(draft);
      if (!number) {
        await say("draftKept");
        return;
      }
      io.clearDraft();
      await share(draft, number);
    } catch (error) {
      if (!(error instanceof Cancelled)) throw error;
      io.clearDraft();
      await say("cancelled");
    }
  }

  // ---------- Status and delete ----------

  async function speakLatest(complaint) {
    if (complaint.status.startsWith("Opened in WhatsApp") && (await confirm("didYouSend", { isCancelCheck: true }))) {
      const updated = await io.setStatus(complaint.complaint_number, "sent");
      complaint.status = updated.status;
    }
    await say("statusIs", {
      number: spokenNumber(complaint.complaint_number),
      type: getIssue(complaint.issue_type).name[session.lang],
      place: `${complaint.place}, ${complaint.city}`,
      status: statusText(complaint.status, session.lang),
    });
  }

  // Resolves to false when Home was tapped.
  async function status() {
    canLeave = true;
    try {
      await checkStatus();
      return true;
    } catch (error) {
      if (!(error instanceof Left)) throw error;
      return false;
    } finally {
      canLeave = false;
    }
  }

  async function checkStatus() {
    try {
      if (await io.me()) {
        const list = await io.list();
        if (list.length) await speakLatest(list[0]);
        else await say("noneSaved");
        return;
      }
      const number = await ask("askNumber", (a) => {
        if (a.type === "choice") return a.value;
        return parse.parseComplaintNumber(a.text) ?? undefined;
      }, { allowType: true, inputMode: "numeric", choices: (lang) => [{ value: "__signin", label: UI.signIn[lang] }] });
      if (number === "__signin") {
        await signIn();
        await checkStatus();
        return;
      }
      const found = await io.lookup(number);
      if (!found) await say("noSuchNumber");
      else {
        await say("lookupIs", {
          type: getIssue(found.issue_type).name[session.lang],
          status: statusText(found.status, session.lang),
          date: found.date,
        });
      }
    } catch (error) {
      if (error instanceof Left) throw error;
      if (error instanceof Cancelled) await say("cancelled");
      else await say("serverDown");
    }
  }

  async function remove() {
    let removed = false;
    canLeave = true;
    try {
      await signIn();
      if (await confirm("confirmDelete", { isCancelCheck: true })) {
        await io.remove();
        removed = true;
        await say("deleted");
      } else await say("notDeleted");
    } catch (error) {
      canLeave = false;
      if (!(error instanceof Left)) await say("serverDown");
      else if (!removed) await say("notDeleted");
    } finally {
      canLeave = false;
    }
  }

  async function homeIntent() {
    return ask("homeAsk", (a) => (a.type === "choice" ? a.value : parse.parseHomeIntent(a.text) ?? undefined), {
      onGiveUp: null, quitOnCancel: true,
    });
  }

  return Object.assign(session, { report, status, remove, homeIntent });
}
