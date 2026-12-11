#!/usr/bin/env node
// tidepool <port> [YYYY-MM-DD]   print the day's tide table (UTC)
// tidepool --list                list the known ports
// Add --units m|ft anywhere for metres or feet, and --format text|json|csv
// (or --json) anywhere for machine-readable output.
import { listPorts, findPort, tideTable } from "./tides.js";
import { toCsv } from "./format.js";

const USAGE =
  "usage: tidepool <port> [YYYY-MM-DD]\n" +
  "       tidepool --list\n" +
  "       tidepool ... [--units m|ft] [--format text|json|csv] [--json]";
const FORMATS = ["text", "json", "csv"];
const ROW_FIELDS = ["port", "date", "at", "time", "type", "height", "unit", "timezone"];

function parseArgs(argv) {
  const opts = {
    help: false,
    list: false,
    format: "text",
    formatError: null,
    units: "m",
    unitsError: null,
    positional: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help") opts.help = true;
    else if (a === "--list") opts.list = true;
    else if (a === "--json") opts.format = "json";
    else if (a === "--format" || a.startsWith("--format=")) {
      let value;
      if (a === "--format") {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          value = next;
          i++;
        } else {
          value = "";
        }
      } else {
        value = a.slice("--format=".length);
      }
      if (FORMATS.includes(value)) opts.format = value;
      else if (opts.formatError === null) opts.formatError = value;
    } else if (a === "--units" || a.startsWith("--units=")) {
      let value;
      if (a === "--units") {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          value = next;
          i++;
        } else {
          value = "";
        }
      } else {
        value = a.slice("--units=".length);
      }
      if (value === "m" || value === "ft") opts.units = value;
      else if (opts.unitsError === null) opts.unitsError = value;
    } else opts.positional.push(a);
  }
  return opts;
}

function printJson(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + "\n");
}

// Round displayed heights and converted feet to one decimal.
function formatHeight(heightM, units) {
  const height = units === "ft" ? heightM * 3.28084 : heightM;
  return { height: Number(height.toFixed(1)), unit: units };
}

function main(argv) {
  const opts = parseArgs(argv);

  if (opts.unitsError !== null) {
    console.error(`unknown units: ${opts.unitsError} (use m or ft)`);
    return 1;
  }

  if (opts.formatError !== null) {
    console.error(`unknown format: ${opts.formatError} (try text, json or csv)`);
    return 1;
  }

  const [arg, date = new Date().toISOString().slice(0, 10)] = opts.positional;

  if (opts.help || (!arg && !opts.list)) {
    console.log(USAGE);
    return opts.help ? 0 : 1;
  }

  if (opts.list) {
    const ports = listPorts();
    if (opts.format === "json") printJson(ports);
    else if (opts.format === "csv") process.stdout.write(toCsv(["id", "name"], ports));
    else for (const p of ports) console.log(`${p.id.padEnd(14)} ${p.name}`);
    return 0;
  }

  const port = findPort(arg);
  if (!port) {
    console.error(`unknown port: ${arg} (try --list)`);
    return 1;
  }

  if (opts.format === "text") {
    console.log(`${port.name}, ${date} (UTC)`);
    for (const row of tideTable(arg, date)) {
      const { height, unit } = formatHeight(row.heightM, opts.units);
      console.log(`  ${row.time}  ${row.type.padEnd(4)}  ${height.toFixed(1)} ${unit}`);
    }
    return 0;
  }

  // Build every row before printing, so a bad date leaves stdout empty.
  const records = tideTable(arg, date).map((row) => ({
    port: port.id,
    date,
    at: row.at,
    time: row.time,
    type: row.type,
    // Preserve raw metre precision in machine-readable output.
    height: opts.units === "m" ? row.heightM : formatHeight(row.heightM, opts.units).height,
    unit: opts.units,
    timezone: "UTC",
  }));
  if (opts.format === "json") printJson(records);
  else {
    // CSV is text, so keep one decimal on whole feet too ("2.0", not "2").
    const rows =
      opts.units === "ft" ? records.map((r) => ({ ...r, height: r.height.toFixed(1) })) : records;
    process.stdout.write(toCsv(ROW_FIELDS, rows));
  }
  return 0;
}

// Set the exit code rather than calling process.exit(), so piped stdout is
// flushed before the process ends.
process.exitCode = main(process.argv.slice(2));
