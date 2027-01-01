#!/usr/bin/env node
/**
 * Проверяет, что клиентские чанки /tv и общий runtime разбираются
 * синтаксисом ES2019 (Chrome 79 / Safari 13): без ?. ?? и логических присваиваний.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parse } from "acorn";

const root = process.cwd();
const nextDir = path.join(root, ".next");

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (entry.name.endsWith(".js")) acc.push(full);
  }
  return acc;
}

function fail(file, error) {
  console.error(`legacy syntax: ${path.relative(root, file)}`);
  console.error(String(error.message ?? error));
  process.exitCode = 1;
}

const files = [
  ...walk(path.join(nextDir, "static")),
  ...walk(path.join(nextDir, "static/chunks")),
];

if (files.length === 0) {
  console.error("Нет .next/static — сначала npm run build");
  process.exit(1);
}

const unique = [...new Set(files)];
let checked = 0;
for (const file of unique) {
  const code = readFileSync(file, "utf8");
  try {
    parse(code, {
      ecmaVersion: 2019,
      sourceType: "script",
      allowHashBang: true,
    });
  } catch {
    try {
      parse(code, {
        ecmaVersion: 2019,
        sourceType: "module",
        allowHashBang: true,
      });
    } catch (error) {
      fail(file, error);
      continue;
    }
  }
  checked += 1;
}

if (process.exitCode) {
  console.error(`Проверено ${checked} файлов, есть синтаксис новее ES2019.`);
  process.exit(1);
}
console.log(`OK: ${checked} клиентских чанков разбираются как ES2019.`);
