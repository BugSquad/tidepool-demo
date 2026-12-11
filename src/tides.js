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

// Walk the half-period steps of a port's tide from the step at or before
// `fromMs`, yielding each instant and whether it is a high water. Highs fall
// an even number of half periods from the port's first high, lows an odd one.
function* waterSteps(port, fromMs) {
  const first = Date.parse(port.firstHigh);
  const half = PERIOD_MS / 2;
  for (let t = first + Math.floor((fromMs - first) / half) * half; ; t += half) {
    yield { t, high: Math.round((t - first) / half) % 2 === 0 };
  }
}

function waterRow(port, t, high) {
  const at = new Date(t).toISOString();
  return {
    time: at.slice(11, 16),
    type: high ? "high" : "low",
    heightM: high ? port.meanHighM : port.meanLowM,
    at,
  };
}

// The high and low waters of one UTC day, in time order. `time` is HH:MM
// (seconds dropped); `at` is the full UTC instant, seconds kept.
export function tideTable(portId, date) {
  const port = findPort(portId);
  if (!port) throw new Error(`unknown port: ${portId}`);
  const dayStart = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(dayStart)) throw new Error(`not a date: ${date}`);
  const dayEnd = dayStart + DAY_MS;
  const out = [];
  for (const { t, high } of waterSteps(port, dayStart)) {
    if (t >= dayEnd) break;
    if (t < dayStart) continue;
    out.push(waterRow(port, t, high));
  }
  return out;
}

// The next two waters strictly after `now` (a Date or a millisecond
// timestamp), one high and one low, in time order. `minutesLeft` is the whole
// minutes from `now` until each water, rounded down.
export function nextTide(portId, now = Date.now()) {
  const port = findPort(portId);
  if (!port) throw new Error(`unknown port: ${portId}`);
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(nowMs)) throw new Error(`not a time: ${now}`);
  const out = [];
  for (const { t, high } of waterSteps(port, nowMs)) {
    if (out.length === 2) break;
    if (t <= nowMs) continue;
    const { at, time, type, heightM } = waterRow(port, t, high);
    out.push({ at, time, type, heightM, minutesLeft: Math.floor((t - nowMs) / 60000) });
  }
  return out;
}
