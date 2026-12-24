import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const roots = ["src/core/shared", "src/core/workspace", "src/core/template", "src/core/record", "src/core/storage", "src/core/backup"];
const forbiddenImports = /(?:from\s*|import\s*)["'](?:react|react-dom|vite|@tauri-apps\/|node:|fs(?:\/|["'])|path(?:\/|["'])|better-sqlite3|sqlite3|dexie|idb)/u;
const forbiddenGlobals = /\b(?:window|document|localStorage|sessionStorage|indexedDB|fetch|process|require)\b|\bDate\.now\s*\(|\bMath\.random\s*\(/u;
const failures = [];

async function inspect(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await inspect(path);
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      const source = await readFile(path, "utf8");
      if (forbiddenImports.test(source)) failures.push(`${path}: forbidden platform/framework/storage import`);
      if (forbiddenGlobals.test(source)) failures.push(`${path}: forbidden platform global or nondeterministic clock/ID source`);
    }
  }
}

for (const root of roots) await inspect(root);

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`FAIL ${failure}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Core dependency boundaries passed.\n");
}
