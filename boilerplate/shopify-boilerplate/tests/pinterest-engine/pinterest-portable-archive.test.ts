import { expect, test } from "bun:test";
import { PinterestPortableHandoffArchive } from "../../apps/admin/app/features/pinterest-engine/pinterest-portable-handoff-archive.server";
test("portable cached archive contains standard ZIP entries without contacting the agent", () => {
  const result = new PinterestPortableHandoffArchive().createArchive({
    "HANDOFF.md": "# Merchant handoff",
    "templates/pin.svg": "<svg/>",
  });
  expect(result.readUInt32LE(0)).toBe(0x04034b50);
  expect(result.subarray(result.length - 22).readUInt32LE(0)).toBe(0x06054b50);
  expect(result.includes(Buffer.from("templates/pin.svg"))).toBe(true);
});
test("handoff archives reject traversal, executable files and oversize content", () => {
  for (const name of [
    "../escape.json",
    "/absolute.json",
    "templates/../../secret.json",
    "script.php",
    "windows\\escape.json",
  ]) {
    expect(() =>
      new PinterestPortableHandoffArchive().createArchive({ [name]: "bad" }),
    ).toThrow();
  }
  expect(() =>
    new PinterestPortableHandoffArchive().createArchive({
      "report.md": "x".repeat(5000001),
    }),
  ).toThrow();
});
