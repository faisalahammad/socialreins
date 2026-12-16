// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsxFiles(full));
    else if (entry.isFile() && entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

const TARGET_BLANK = /\btarget\s*=\s*(?:"_blank"|'_blank'|\{\s*(?:"_blank"|'_blank')\s*\})/;
const REL_ATTR = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/;
const SAFE_REL_TOKEN = /\b(?:noopener|noreferrer)\b/i;

function hasSafeRel(tag: string): boolean {
  const match = REL_ATTR.exec(tag);
  if (!match) return false;
  const literal = match[1] ?? match[2];
  if (literal !== undefined) return SAFE_REL_TOKEN.test(literal);
  const expr = match[3] ?? "";
  for (const str of expr.matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`/g)) {
    const value = str[1] ?? str[2] ?? str[3] ?? "";
    if (SAFE_REL_TOKEN.test(value)) return true;
  }
  return false;
}

function lineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * Finds JSX opening tags with target="_blank" that lack rel="noopener" or rel="noreferrer".
 * Tracks quotes and brace depth so arrows (=>) inside JSX props do not terminate a tag early.
 */
function unsafeNewTabLinks(source: string): number[] {
  const badLines: number[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];

    // Skip single-line comments.
    if (ch === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      continue;
    }
    // Skip block comments.
    if (ch === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i += 2;
      continue;
    }

    // Potential JSX opening tag: <TagName followed by whitespace, /, or >.
    if (ch === "<" && /[A-Za-z]/.test(source[i + 1] ?? "")) {
      const start = i;
      i++;
      while (i < len && /[A-Za-z0-9._-]/.test(source[i])) i++;
      const afterName = source[i] ?? "";
      if (!/[\s/>]/.test(afterName)) continue;

      let braceDepth = 0;
      let quote: string | null = null;
      while (i < len) {
        const c = source[i];
        if (quote) {
          if (c === "\\" && quote !== "`") {
            i += 2;
            continue;
          }
          if (c === quote) quote = null;
          i++;
          continue;
        }
        if (c === '"' || c === "'" || c === "`") {
          quote = c;
          i++;
          continue;
        }
        if (c === "{") {
          braceDepth++;
          i++;
          continue;
        }
        if (c === "}") {
          if (braceDepth > 0) braceDepth--;
          i++;
          continue;
        }
        if (c === ">" && braceDepth === 0) {
          const tag = source.slice(start, i + 1);
          if (TARGET_BLANK.test(tag) && !hasSafeRel(tag)) {
            badLines.push(lineNumberAt(source, start));
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    i++;
  }

  return badLines;
}

describe("new-tab links", () => {
  it("flags target=_blank without noopener or noreferrer and allows safe tags", () => {
    const sample = [
      `<a href="/a" target="_blank" rel="noopener noreferrer">ok</a>`,
      `<a href="/b" target="_blank" rel="noopener">ok</a>`,
      `<a href="/c" target="_blank" rel="noreferrer">ok</a>`,
      `<a href="/d" onClick={() => go()} target="_blank" rel="noopener">ok</a>`,
      `<Link href="/e" target="_blank" className="x">missing rel</Link>`,
      `<a href="/f" target="_blank" rel="nofollow">unsafe rel</a>`,
    ].join("\n");
    expect(unsafeNewTabLinks(sample)).toEqual([5, 6]);
  });

  it("ensures every target=_blank link in app/ and components/ sets rel with noopener or noreferrer", () => {
    const files = [
      ...tsxFiles(join(root, "app")),
      ...tsxFiles(join(root, "components")),
    ];
    const violations: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const relPath = relative(root, file).replaceAll("\\", "/");
      for (const line of unsafeNewTabLinks(source)) {
        violations.push(`${relPath}:${line}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
