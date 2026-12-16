const DAY = 24 * 60 * 60 * 1000;

/** Schedule an item using an SM-2-style quality score (0-5). */
export function reviewItem(previous = {}, quality, now = new Date()) {
  const score = Math.max(0, Math.min(5, Math.round(quality)));
  let ease = Number.isFinite(previous.ease) ? previous.ease : 2.5;
  let interval = Number.isFinite(previous.interval) ? previous.interval : 0;
  let lapses = Number.isFinite(previous.lapses) ? previous.lapses : 0;
  if (score < 3) {
    interval = 0;
    lapses += 1;
  } else {
    interval = interval === 0 ? 1 : interval === 1 ? 6 : Math.round(interval * ease);
  }
  ease = Math.max(1.3, ease + 0.1 - (5 - score) * (0.08 + (5 - score) * 0.02));
  const due = new Date(now.getTime() + interval * DAY);
  return {
    ease,
    interval,
    lapses,
    dueDate: due.toISOString().slice(0, 10),
    box: interval === 0 ? 1 : interval < 6 ? 2 : interval < 21 ? 3 : 4
  };
}

/** Return true when an item is due on or before the supplied date. */
export function isDue(item, date = new Date()) {
  const dueDate = item && (item.dueDate || item.due);
  return !dueDate || dueDate <= date.toISOString().slice(0, 10);
}
