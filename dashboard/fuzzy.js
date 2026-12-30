/**
 * Fuzzy match used by both filters of the dashboard (dashboard.js): letters of the query have to appear in the
 * text in the same order, not necessarily next to each other ("upld" finds "upload"). No DOM here.
 *
 * Returns null when there is no match, otherwise:
 *   positions - indexes of the matched letters of the text, for highlighting
 *   score     - lower is better: whole piece before scattered letters, then fewer gaps, then earlier in the text
 *
 * Empty query matches everything. Case and spaces of the query are ignored.
 */
export function fuzzyMatch(text, query) {
  const where = text.toLowerCase();
  const letters = query.toLowerCase().replace(/\s+/g, "");

  if (letters === "") {
    return { positions: [], score: 0 };
  }

  const whole = where.indexOf(letters);

  if (whole !== -1) {
    return { positions: Array.from({ length: letters.length }, (_, i) => whole + i), score: whole };
  }

  // the tightest occurrence: the first letter found first is often not the best place to start from
  let best = null;

  for (let start = where.indexOf(letters[0]); start !== -1; start = where.indexOf(letters[0], start + 1)) {
    const positions = [start];

    for (let i = 1; i < letters.length; i += 1) {
      const next = where.indexOf(letters[i], positions[i - 1] + 1);

      if (next === -1) {
        return best;
      }

      positions.push(next);
    }

    const gaps = positions[positions.length - 1] - start + 1 - letters.length;
    const score = 1000 + gaps * 100 + start;

    if (best === null || score < best.score) {
      best = { positions, score };
    }
  }

  return best;
}

/** "push, upload" -> ["push", "upload"] */
export function splitPhrases(text) {
  return text
    .split(",")
    .map((phrase) => phrase.trim())
    .filter(Boolean);
}

/** the best match of any of the queries, null when none matches. No queries = matches everything */
export function fuzzyMatchAny(text, queries) {
  if (queries.length === 0) {
    return fuzzyMatch(text, "");
  }

  let best = null;

  for (const query of queries) {
    const match = fuzzyMatch(text, query);

    if (match && (best === null || match.score < best.score)) {
      best = match;
    }
  }

  return best;
}

/**
 * Icons ({ name, phrases }) matching both filters, the best first, equal ones keep their order.
 * phraseText: comma separated, one of them has to match one of the phrases of the icon.
 */
export function filterIcons(icons, phraseText, nameText) {
  const queries = splitPhrases(phraseText);
  const found = [];

  for (const icon of icons) {
    const byName = fuzzyMatch(icon.name, nameText);
    const scores = icon.phrases
      .map((phrase) => fuzzyMatchAny(phrase, queries))
      .filter(Boolean)
      .map((match) => match.score);

    if (byName && (queries.length === 0 || scores.length > 0)) {
      const byPhrase = queries.length === 0 ? 0 : Math.min(...scores);

      found.push({ icon, score: byName.score + byPhrase });
    }
  }

  return found.sort((a, b) => a.score - b.score).map((item) => item.icon);
}
