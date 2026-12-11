import { test } from "node:test";
import assert from "node:assert/strict";
import { listPorts, findPort, tideTable } from "../src/tides.js";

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
