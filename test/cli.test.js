// End-to-end tests for src/cli.js: run the CLI in a child process and check
// its stdout, stderr and exit code for each output format.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { listPorts, tideTable } from "../src/tides.js";

const CLI = fileURLToPath(new URL("../src/cli.js", import.meta.url));

function run(...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const GULL_TEXT =
  "Gull Point, 2026-01-01 (UTC)\n" +
  "  03:12  high  4.2 m\n" +
  "  09:24  low   0.6 m\n" +
  "  15:37  high  4.2 m\n" +
  "  21:49  low   0.6 m\n";

test("text stays the default and is unchanged", () => {
  const r = run("gull-point", "2026-01-01");
  assert.equal(r.code, 0);
  assert.equal(r.stdout, GULL_TEXT);
  assert.equal(run("gull-point", "2026-01-01", "--format", "text").stdout, GULL_TEXT);
});

test("--list text is unchanged", () => {
  const r = run("--list");
  assert.equal(r.code, 0);
  assert.equal(
    r.stdout,
    "gull-point     Gull Point\nsaltmarsh      Saltmarsh\nkelp-harbour   Kelp Harbour\n",
  );
});

test("--json prints the rows with full instants", () => {
  const r = run("gull-point", "2026-01-01", "--json");
  assert.equal(r.code, 0);
  assert.equal(r.stderr, "");
  const rows = JSON.parse(r.stdout);
  assert.deepEqual(rows[0], {
    port: "gull-point",
    date: "2026-01-01",
    at: "2026-01-01T03:12:00.000Z",
    time: "03:12",
    type: "high",
    height: 4.2,
    unit: "m",
    timezone: "UTC",
  });
  assert.equal(rows[1].at, "2026-01-01T09:24:30.000Z");
  assert.equal(rows[1].time, "09:24");
  assert.equal(rows[1].type, "low");
  assert.equal(rows[1].height, 0.6);
  assert.equal(rows.length, tideTable("gull-point", "2026-01-01").length);
  assert.equal(r.stdout, JSON.stringify(rows, null, 2) + "\n");
});

test("--format json before the port matches --json after it", () => {
  const a = run("--format", "json", "gull-point", "2026-01-01");
  const b = run("gull-point", "2026-01-01", "--json");
  assert.equal(a.code, 0);
  assert.equal(a.stdout, b.stdout);
  assert.equal(run("gull-point", "--format=json", "2026-01-01").stdout, b.stdout);
});

test("--format=csv prints a header and one line per row", () => {
  const r = run("gull-point", "2026-01-01", "--format=csv");
  assert.equal(r.code, 0);
  assert.ok(r.stdout.endsWith("\n"));
  const lines = r.stdout.slice(0, -1).split("\n");
  assert.equal(lines[0], "port,date,at,time,type,height,unit,timezone");
  assert.equal(lines[1], "gull-point,2026-01-01,2026-01-01T03:12:00.000Z,03:12,high,4.2,m,UTC");
  assert.equal(lines[2], "gull-point,2026-01-01,2026-01-01T09:24:30.000Z,09:24,low,0.6,m,UTC");
  assert.equal(lines.length - 1, tideTable("gull-point", "2026-01-01").length);
});

test("--list --json prints the port list", () => {
  const r = run("--list", "--json");
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.stdout), listPorts());
});

test("--format csv --list prints id,name lines", () => {
  const r = run("--format", "csv", "--list");
  assert.equal(r.code, 0);
  assert.equal(
    r.stdout,
    "id,name\ngull-point,Gull Point\nsaltmarsh,Saltmarsh\nkelp-harbour,Kelp Harbour\n",
  );
});

test("--list and --help are recognised after other arguments", () => {
  assert.equal(run("--json", "--list").code, 0);
  const help = run("gull-point", "--help");
  assert.equal(help.code, 0);
  assert.match(help.stdout, /^usage: tidepool <port> \[YYYY-MM-DD\]\n/);
  assert.match(help.stdout, /--format text\|json\|csv/);
});

test("an unknown port is an error in every format", () => {
  for (const extra of [[], ["--json"], ["--format=csv"]]) {
    const r = run("atlantis", ...extra);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, "unknown port: atlantis (try --list)\n");
  }
});

test("an unknown or missing format is an error", () => {
  const r = run("gull-point", "--format", "xml");
  assert.equal(r.code, 1);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /unknown format: xml/);
  assert.equal(r.stderr, "unknown format: xml (try text, json or csv)\n");

  for (const args of [["gull-point", "--format"], ["--format=", "gull-point"], ["--list", "--format=yaml"]]) {
    const m = run(...args);
    assert.equal(m.code, 1);
    assert.equal(m.stdout, "");
    assert.match(m.stderr, /^unknown format: /);
  }
});

test("--json with no port prints the usage and exits 1", () => {
  const r = run("--json");
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^usage: tidepool/);
});

test("no arguments prints the usage and exits 1; --help exits 0", () => {
  assert.equal(run().code, 1);
  assert.equal(run("--help").code, 0);
  assert.equal(run().stdout, run("--help").stdout);
});

test("a bad date in json leaves stdout empty and exits 1", () => {
  const r = run("gull-point", "not-a-date", "--json");
  assert.equal(r.code, 1);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /not a date: not-a-date/);
});
