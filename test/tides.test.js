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
  assert.deepEqual(rows[0], { time: "03:12", type: "high", heightM: 4.2 });
});

test("a bad date or port throws", () => {
  assert.throws(() => tideTable("gull-point", "not-a-date"), /not a date/);
  assert.throws(() => tideTable("atlantis", "2026-01-01"), /unknown port/);
});
