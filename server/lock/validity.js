// Passcode validity windows, shared by every lock driver.
//
// TTLock requires validity periods to be whole hours (minutes/seconds must be
// zero), so the window is normalised HERE, once, and both the simulated and
// the real driver apply identical rules. Deliberate policy: round the start
// DOWN and the end UP, so a boundary can only ever grant extra access, never
// lock a guest out.

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * Normalise a validity window to whole-hour boundaries.
 *
 * @param {string|number|Date} startsAt start of validity (anything Date() accepts)
 * @param {string|number|Date} endsAt   end of validity
 * @returns {{ startsAt: Date, endsAt: Date }} start floored to the hour, end ceiled
 * @throws {Error} on unparseable dates or an inverted/zero-length window
 */
function computeValidityWindow(startsAt, endsAt) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime())) throw new Error(`Invalid validity start: ${startsAt}`);
  if (Number.isNaN(end.getTime())) throw new Error(`Invalid validity end: ${endsAt}`);
  if (end.getTime() <= start.getTime()) {
    throw new Error(
      `Invalid validity window: end (${end.toISOString()}) must be after start (${start.toISOString()})`
    );
  }
  const floored = new Date(Math.floor(start.getTime() / MS_PER_HOUR) * MS_PER_HOUR);
  const ceiled = new Date(Math.ceil(end.getTime() / MS_PER_HOUR) * MS_PER_HOUR);
  return { startsAt: floored, endsAt: ceiled };
}

module.exports = { computeValidityWindow, MS_PER_HOUR };
