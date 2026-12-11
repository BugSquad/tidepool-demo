import { test } from "node:test";
import assert from "node:assert/strict";
import { listPorts, findPort, tideTable, nextTide } from "../src/tides.js";

test("lists the three ports", () => {
  assert.deepEqual(listPorts().map((p) => p.id), ["gull-point", "saltmarsh", "kelp-harbour"]);
});

test("an unknown port is null", () => {
  assert.equal(findPort("atlantis"), null);
});

test("a day has three or four waters, alternating high and low", () => {
  const rows = tideTable("gull-point", "2026-03-14");
  assert.ok(rows.length >= 3 && rows.length <= 4);
  for (let i = 1; i < rows.length; i++) assert.notEqual(rows[i].type, rows[i - 1].type);
});

test("the first high of the year is at the port's time", () => {
  const rows = tideTable("gull-point", "2026-01-01");
  assert.deepEqual(rows[0], { time: "03:12", type: "high", heightM: 4.2, at: "2026-01-01T03:12:00.000Z" });
});

test("every row's full instant is on the requested day and matches its time", () => {
  for (const { id } of listPorts()) {
    for (const date of ["2026-01-01", "2026-03-14", "2026-12-31"]) {
      const rows = tideTable(id, date);
      assert.ok(rows.length > 0);
      for (const row of rows) {
        assert.ok(row.at.startsWith(date), `${row.at} is not on ${date}`);
        assert.equal(row.at.slice(11, 16), row.time);
      }
    }
  }
});

test("a low water keeps its seconds in the full instant", () => {
  const rows = tideTable("gull-point", "2026-01-01");
  assert.deepEqual(rows[1], { time: "09:24", type: "low", heightM: 0.6, at: "2026-01-01T09:24:30.000Z" });
});

test("a bad date or port throws", () => {
  assert.throws(() => tideTable("gull-point", "not-a-date"), /not a date/);
  assert.throws(() => tideTable("atlantis", "2026-01-01"), /unknown port/);
});

// Gull Point's first high is 2026-01-01T03:12:00Z; the low follows 6 h 12 min 30 s later.
const HALF_MS = (6 * 60 + 12) * 60 * 1000 + 30 * 1000;

test("nextTide gives the coming high then low with whole minutes left", () => {
  const rows = nextTide("gull-point", new Date("2026-01-01T03:00:00Z"));
  assert.deepEqual(rows, [
    { at: "2026-01-01T03:12:00.000Z", time: "03:12", type: "high", heightM: 4.2, minutesLeft: 12 },
    { at: "2026-01-01T09:24:30.000Z", time: "09:24", type: "low", heightM: 0.6, minutesLeft: 384 },
  ]);
});

test("nextTide accepts a millisecond timestamp and floors the minutes", () => {
  const rows = nextTide("gull-point", Date.parse("2026-01-01T03:00:30Z"));
  assert.equal(rows[0].minutesLeft, 11);
  assert.equal(rows[0].time, "03:12");
});

test("nextTide skips a water at exactly now", () => {
  const rows = nextTide("gull-point", new Date("2026-01-01T03:12:00Z"));
  assert.equal(rows[0].type, "low");
  assert.equal(rows[0].at, "2026-01-01T09:24:30.000Z");
  assert.equal(rows[1].type, "high");
  assert.equal(rows[1].at, "2026-01-01T15:37:00.000Z");
});

test("nextTide just before midnight returns waters on the next day", () => {
  const rows = nextTide("gull-point", new Date("2026-01-01T23:50:00Z"));
  assert.equal(rows.length, 2);
  for (const row of rows) assert.ok(row.at.startsWith("2026-01-02"), row.at);
  assert.deepEqual(rows.map((r) => r.type).sort(), ["high", "low"]);
  assert.ok(Date.parse(rows[0].at) < Date.parse(rows[1].at));
});

test("nextTide works before the anchor", () => {
  const rows = nextTide("gull-point", new Date("2025-12-31T20:00:00Z"));
  assert.deepEqual(rows.map(({ at, type }) => ({ at, type })), [
    { at: "2025-12-31T20:59:30.000Z", type: "low" },
    { at: "2026-01-01T03:12:00.000Z", type: "high" },
  ]);
});

test("nextTide agrees with tideTable through 2026 for every port", () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  const end = Date.parse("2027-01-01T00:00:00Z");
  // A step that is not a whole number of minutes or half periods, so the
  // sample instants drift across every phase of the tide.
  for (let now = start; now < end; now += 7 * 60 * 60 * 1000 + 13 * 60 * 1000 + 17 * 1000) {
    for (const { id } of listPorts()) {
      const port = findPort(id);
      const rows = nextTide(id, now);
      assert.equal(rows.length, 2);
      assert.deepEqual(rows.map((r) => r.type).sort(), ["high", "low"]);
      const [a, b] = rows.map((r) => Date.parse(r.at));
      assert.ok(a > now && b > now);
      assert.equal(b - a, HALF_MS);
      assert.ok(a - now <= HALF_MS);
      for (const row of rows) {
        assert.equal(row.heightM, row.type === "high" ? port.meanHighM : port.meanLowM);
        assert.equal(row.minutesLeft, Math.floor((Date.parse(row.at) - now) / 60000));
        const day = tideTable(id, row.at.slice(0, 10));
        assert.ok(day.some((d) => d.at === row.at && d.type === row.type), `${id} ${row.at}`);
      }
    }
  }
});

test("nextTide throws for an unknown port", () => {
  assert.throws(() => nextTide("atlantis", Date.now()), /unknown port/);
});

test("nextTide defaults to the current time", () => {
  const before = Date.now();
  const rows = nextTide("saltmarsh");
  assert.equal(rows.length, 2);
  assert.ok(Date.parse(rows[0].at) > before);
});
