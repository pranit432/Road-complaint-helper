// The unfinished draft is kept in this browser only. It never holds the phone number or PIN.

const KEY = "rch_draft";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function saveDraft(draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ draft, savedAt: Date.now() }));
  } catch {
    // Storage can be blocked; the report still works without it.
  }
}

export function loadDraft() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (stored && Date.now() - stored.savedAt < MAX_AGE_MS) return stored.draft;
    localStorage.removeItem(KEY);
  } catch {
    return null;
  }
  return null;
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
