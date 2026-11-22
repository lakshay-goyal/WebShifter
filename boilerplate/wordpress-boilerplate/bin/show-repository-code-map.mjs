/** Print the newcomer code map, optionally filtered by a word or feature. */
import { readFile } from "node:fs/promises";
const map = JSON.parse(
  await readFile(
    new URL("../docs/reference/repository-code-map.json", import.meta.url),
    "utf8",
  ),
);
const args = process.argv.slice(2).filter((value) => value !== "--");
if (args.includes("--help")) {
  console.log("Usage: bun run code:map [--find <feature or purpose>]");
  process.exit(0);
}
const flag = args.indexOf("--find");
const query = (flag >= 0 ? args.slice(flag + 1) : args)
  .join(" ")
  .trim()
  .toLowerCase();
const matches = map.files.filter(
  (file) =>
    !query ||
    [file.feature, file.path, file.purpose, ...file.symbols]
      .join(" ")
      .toLowerCase()
      .includes(query),
);
if (!matches.length) {
  console.error(
    `No matching code found for "${query}". Try email, whatsapp, consent, report, or webhook.`,
  );
  process.exitCode = 1;
} else {
  console.log(`${map.platform} repository code map`);
  for (const file of matches) {
    console.log(`\n${file.path}\n  ${file.purpose}`);
    if (file.symbols.length)
      console.log(
        "  Start with: " +
          [
            ...file.symbols.filter(
              (symbol) => query && symbol.toLowerCase().includes(query),
            ),
            ...file.symbols.filter(
              (symbol) => !query || !symbol.toLowerCase().includes(query),
            ),
          ]
            .slice(0, 5)
            .join(", "),
      );
  }
}
