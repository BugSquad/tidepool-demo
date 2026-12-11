import { test } from "node:test";
import assert from "node:assert/strict";
import { csvField, toCsv } from "../src/format.js";

test("plain CSV fields are left alone", () => {
  assert.equal(csvField("Gull Point"), "Gull Point");
  assert.equal(csvField(4.2), "4.2");
});

test("CSV fields with commas, quotes or line breaks are quoted", () => {
  assert.equal(csvField("Port Isaac, North"), '"Port Isaac, North"');
  assert.equal(csvField('The "Old" Quay'), '"The ""Old"" Quay"');
  assert.equal(csvField("a\nb"), '"a\nb"');
  assert.equal(csvField("a\rb"), '"a\rb"');
});

test("toCsv writes a header and one line per record", () => {
  const out = toCsv(["id", "name"], [{ id: "x", name: "Bay, East" }, { id: "y", name: "Cove" }]);
  assert.equal(out, 'id,name\nx,"Bay, East"\ny,Cove\n');
});
