// CSV helpers for the CLI's --format csv output (RFC 4180 style quoting).

// A field is quoted, with inner quotes doubled, only when it holds a comma,
// a double quote or a line break.
export function csvField(value) {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// A header line plus one line per record, taking the fields named in header;
// every line ends in \n.
export function toCsv(header, records) {
  const lines = [header.join(",")];
  for (const r of records) lines.push(header.map((k) => csvField(r[k])).join(","));
  return lines.join("\n") + "\n";
}
