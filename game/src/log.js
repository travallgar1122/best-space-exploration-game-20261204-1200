// The discovery log: the right-hand panel's memory of the mission. Entries are short,
// timestamped in sols, newest first, and capped so the panel never overflows.
import { FIELD } from './config.js';

export const LOG_MAX = 14;

/** A fresh, empty log. */
export function createLog() {
  return { entries: [] };
}

/** Add one entry: `sol` is the mission clock, `title` the bold head, `body` the flavour. */
export function addLog(log, sol, title, body) {
  log.entries.unshift({ sol, title, body });
  if (log.entries.length > LOG_MAX) log.entries.length = LOG_MAX;
}

/** How many discovery entries the log holds (used for the surveyed count). */
export function logCount(log) {
  return log.entries.length;
}

/** The panel's geometry, shared with the renderer so text never escapes it. */
export const LOG_PANEL = {
  x: FIELD.logLeft,
  y: FIELD.hudHeight,
  width: FIELD.width - FIELD.logLeft,
  height: FIELD.height - FIELD.hudHeight,
};
