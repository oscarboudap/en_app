/** Normalise learner answers for case- and punctuation-insensitive comparison. */
export function normaliseAnswer(value) {
  return String(value == null ? '' : value).toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Compare an answer against accepted alternatives after normalisation. */
export function answersMatch(answer, accepted) {
  const normalised = normaliseAnswer(answer);
  return accepted.some(option => normaliseAnswer(option) === normalised);
}
