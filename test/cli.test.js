// End-to-end tests for src/cli.js: run the CLI in a child process and check
// its stdout, stderr and exit code for each output format and height unit.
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
  assert.equal(r.stderr, "");
  assert.equal(r.stdout, GULL_TEXT);
  assert.equal(run("gull-point", "2026-01-01", "--format", "text").stdout, GULL_TEXT);
});

test("--units ft converts high and low waters wherever the option appears", () => {
  const expected =
    "Gull Point, 2026-01-01 (UTC)\n" +
    "  03:12  high  13.8 ft\n" +
    "  09:24  low   2.0 ft\n" +
    "  15:37  high  13.8 ft\n" +
    "  21:49  low   2.0 ft\n";
  for (const args of [
    ["gull-point", "2026-01-01", "--units", "ft"],
    ["--units", "ft", "gull-point", "2026-01-01"],
    ["gull-point", "--units", "ft", "2026-01-01"],
    ["gull-point", "2026-01-01", "--units=ft"],
  ]) {
    assert.deepEqual(run(...args), { code: 0, stdout: expected, stderr: "" });
  }
});

test("explicit metres match the default output byte for byte", () => {
  for (const option of [["--units=m"], ["--units", "m"]]) {
    assert.deepEqual(run("gull-point", "2026-01-01", ...option), {
      code: 0,
      stdout: GULL_TEXT,
      stderr: "",
    });
  }
});

test("unsupported or missing units fail before printing any output", () => {
  for (const value of ["yd", "M", "FT", "metres", ""]) {
    for (const option of [["--units", value], [`--units=${value}`]]) {
      assert.deepEqual(run("gull-point", ...option), {
        code: 1,
        stdout: "",
        stderr: `unknown units: ${value} (use m or ft)\n`,
      });
    }
  }
  for (const args of [["gull-point", "--units"], ["gull-point", "--units", "--json"]]) {
    assert.deepEqual(run(...args), {
      code: 1,
      stdout: "",
      stderr: "unknown units:  (use m or ft)\n",
    });
  }
});

test("JSON and CSV share the selected units and rounded heights", () => {
  const json = run("--units=ft", "gull-point", "2026-01-01", "--json");
  assert.equal(json.code, 0);
  assert.equal(json.stderr, "");
  const rows = JSON.parse(json.stdout);
  assert.deepEqual(rows.map(({ height, unit }) => ({ height, unit })), [
    { height: 13.8, unit: "ft" },
    { height: 2, unit: "ft" },
    { height: 13.8, unit: "ft" },
    { height: 2, unit: "ft" },
  ]);
  const csv = run("gull-point", "--units", "ft", "2026-01-01", "--format=csv");
  assert.equal(csv.code, 0);
  assert.equal(csv.stderr, "");
  assert.match(csv.stdout, /03:12,high,13\.8,ft,UTC\n/);
  assert.match(csv.stdout, /09:24,low,2,ft,UTC\n/);
});

test("JSON and CSV preserve raw metre precision by default and with --units=m", () => {
  for (const format of ["json", "csv"]) {
    for (const units of [[], ["--units=m"]]) {
      // Change only the child process's in-memory port to expose rounding.
      const script = `
        import { findPort } from ${JSON.stringify(new URL("../src/tides.js", import.meta.url).href)};
        const port = findPort("gull-point");
        port.meanHighM = 4.234;
        port.meanLowM = 0.678;
        process.argv = ${JSON.stringify([process.execPath, CLI, "gull-point", "2026-01-01", `--format=${format}`, ...units])};
        await import(${JSON.stringify(new URL("../src/cli.js", import.meta.url).href)});
      `;
      const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
      assert.equal(r.status, 0);
      assert.equal(r.stderr, "");
      if (format === "json") {
        assert.deepEqual(JSON.parse(r.stdout).map(({ height, unit }) => ({ height, unit })), [
          { height: 4.234, unit: "m" },
          { height: 0.678, unit: "m" },
          { height: 4.234, unit: "m" },
          { height: 0.678, unit: "m" },
        ]);
      } else {
        assert.match(r.stdout, /03:12,high,4\.234,m,UTC\n/);
        assert.match(r.stdout, /09:24,low,0\.678,m,UTC\n/);
      }
    }
  }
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
  assert.match(help.stdout, /^usage: tidepool <port> \[YYYY-MM-DD\] \[--units m\|ft\]\n/);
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
  const help = run("--help");
  assert.equal(help.code, 0);
  assert.equal(help.stderr, "");
  assert.match(help.stdout, /\[--units m\|ft\]/);
  assert.equal(run().stdout, help.stdout);
});

test("a bad date in json leaves stdout empty and exits 1", () => {
  const r = run("gull-point", "not-a-date", "--json");
  assert.equal(r.code, 1);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /not a date: not-a-date/);
});

// Run the CLI in a child process with Date.now() fixed at `iso`.
function runAt(iso, ...args) {
  const script = `
    Date.now = () => ${Date.parse(iso)};
    process.argv = ${JSON.stringify([process.execPath, CLI, ...args])};
    await import(${JSON.stringify(new URL("../src/cli.js", import.meta.url).href)});
  `;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test("--next prints a header and the next high and low water", () => {
  const r = run("gull-point", "--next");
  assert.equal(r.code, 0);
  assert.equal(r.stderr, "");
  const lines = r.stdout.slice(0, -1).split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^Gull Point, next tides from \d\d:\d\d UTC$/);
  assert.ok(lines.slice(1).some((l) => l.startsWith("  high")));
  assert.ok(lines.slice(1).some((l) => l.startsWith("  low")));
  for (const l of lines.slice(1)) {
    assert.ok(l.includes(" UTC, in ") && l.includes(" min, "), l);
  }
});

test("--next at a fixed time prints exact lines with two-digit minutes", () => {
  assert.deepEqual(runAt("2026-01-01T01:07:00Z", "gull-point", "--next"), {
    code: 0,
    stdout:
      "Gull Point, next tides from 01:07 UTC\n" +
      "  high 03:12 UTC, in 2 h 05 min, 4.2 m\n" +
      "  low 09:24 UTC, in 8 h 17 min, 0.6 m\n",
    stderr: "",
  });
});

test("--next shows the date of a water after midnight UTC", () => {
  assert.deepEqual(runAt("2026-01-01T21:55:00Z", "kelp-harbour", "--next"), {
    code: 0,
    stdout:
      "Kelp Harbour, next tides from 21:55 UTC\n" +
      "  high 2026-01-02 01:55 UTC, in 4 h 00 min, 5.6 m\n" +
      "  low 2026-01-02 08:07 UTC, in 10 h 12 min, 0.4 m\n",
    stderr: "",
  });
});

test("--next follows --units and --json", () => {
  const ft = runAt("2026-01-01T03:00:00Z", "gull-point", "--next", "--units", "ft");
  assert.equal(ft.code, 0);
  assert.match(ft.stdout, /^ {2}high 03:12 UTC, in 0 h 12 min, 13\.8 ft$/m);
  const json = runAt("2026-01-01T03:00:00Z", "--json", "gull-point", "--next");
  assert.equal(json.code, 0);
  assert.deepEqual(JSON.parse(json.stdout), [
    { port: "gull-point", at: "2026-01-01T03:12:00.000Z", time: "03:12", type: "high", height: 4.2, unit: "m", timezone: "UTC", minutesLeft: 12 },
    { port: "gull-point", at: "2026-01-01T09:24:30.000Z", time: "09:24", type: "low", height: 0.6, unit: "m", timezone: "UTC", minutesLeft: 384 },
  ]);
});

test("--next with an unknown port or a date is an error", () => {
  assert.deepEqual(run("atlantis", "--next"), {
    code: 1,
    stdout: "",
    stderr: "unknown port: atlantis (try --list)\n",
  });
  assert.deepEqual(run("gull-point", "--next", "2026-01-01"), {
    code: 1,
    stdout: "",
    stderr: "--next takes no date: 2026-01-01\n",
  });
});

test("the usage mentions --next and the day table is unchanged", () => {
  const help = run("--help");
  assert.equal(help.code, 0);
  assert.ok(help.stdout.includes("\n       tidepool <port> --next\n"));
  assert.equal(run().stdout, help.stdout);
  const day = run("gull-point", "2026-03-14");
  assert.equal(day.code, 0);
  const rows = tideTable("gull-point", "2026-03-14");
  assert.equal(
    day.stdout,
    "Gull Point, 2026-03-14 (UTC)\n" +
      rows.map((r) => `  ${r.time}  ${r.type.padEnd(4)}  ${r.heightM.toFixed(1)} m\n`).join(""),
  );
});
