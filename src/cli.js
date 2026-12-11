#!/usr/bin/env node
// tidepool <port> [YYYY-MM-DD]   print the day's tide table (UTC)
// tidepool --list                list the known ports
import { listPorts, findPort, tideTable } from "./tides.js";

const [arg, date = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);

if (!arg || arg === "--help") {
  console.log("usage: tidepool <port> [YYYY-MM-DD]\n       tidepool --list");
  process.exit(arg ? 0 : 1);
}

if (arg === "--list") {
  for (const p of listPorts()) console.log(`${p.id.padEnd(14)} ${p.name}`);
  process.exit(0);
}

const port = findPort(arg);
if (!port) {
  console.error(`unknown port: ${arg} (try --list)`);
  process.exit(1);
}

console.log(`${port.name}, ${date} (UTC)`);
for (const row of tideTable(arg, date)) {
  console.log(`  ${row.time}  ${row.type.padEnd(4)}  ${row.heightM.toFixed(1)} m`);
}
