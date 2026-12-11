// Tide predictions from a simple semi-diurnal model: one high water every
// 12 h 25 min from each port's first high of the year, a low water halfway
// between. Good enough for a demo; not for navigation.
import { readFileSync } from "node:fs";

const PERIOD_MS = (12 * 60 + 25) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const ports = JSON.parse(readFileSync(new URL("../data/ports.json", import.meta.url), "utf8"));

export function listPorts() {
  return ports.map(({ id, name }) => ({ id, name }));
}

export function findPort(id) {
  return ports.find((p) => p.id === id) ?? null;
}

// The high and low waters of one UTC day, in time order. `time` is HH:MM
// (seconds dropped); `at` is the full UTC instant, seconds kept.
export function tideTable(portId, date) {
  const port = findPort(portId);
  if (!port) throw new Error(`unknown port: ${portId}`);
  const dayStart = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(dayStart)) throw new Error(`not a date: ${date}`);
  const dayEnd = dayStart + DAY_MS;
  const first = Date.parse(port.firstHigh);
  const half = PERIOD_MS / 2;
  let t = first + Math.floor((dayStart - first) / half) * half;
  const out = [];
  for (; t < dayEnd; t += half) {
    if (t < dayStart) continue;
    const high = Math.round((t - first) / half) % 2 === 0;
    const at = new Date(t).toISOString();
    out.push({
      time: at.slice(11, 16),
      type: high ? "high" : "low",
      heightM: high ? port.meanHighM : port.meanLowM,
      at,
    });
  }
  return out;
}
