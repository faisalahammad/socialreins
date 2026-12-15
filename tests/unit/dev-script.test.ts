// @vitest-environment node
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "socialreins-dev-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "bin"));
  copyFileSync(join(root, "scripts/dev.sh"), join(dir, "scripts/dev.sh"));
  copyFileSync(join(root, "docker-compose.dev.yml"), join(dir, "docker-compose.dev.yml"));
  // A fake docker that records its arguments and succeeds, so no container is started.
  writeFileSync(join(dir, "bin/docker"), `#!/bin/sh\necho "docker $*" >> "${dir}/calls.log"\nexit 0\n`);
  chmodSync(join(dir, "bin/docker"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[], env: Record<string, string> = {}) {
  return spawnSync("sh", [join(dir, "scripts/dev.sh"), ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { NODE_ENV: "test", PATH: `${join(dir, "bin")}:${process.env.PATH ?? ""}`, ...env },
  });
}

describe("scripts/dev.sh", () => {
  it("prints its usage for help and refuses an unknown command", () => {
    const help = run(["help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("sh scripts/dev.sh down");
    const bad = run(["frobnicate"]);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("unknown command 'frobnicate'");
  });

  it("makes a private 32 byte encryption key once and keeps it", () => {
    expect(run(["status"]).status).toBe(0);
    const file = join(dir, ".dev/env");
    const first = readFileSync(file, "utf8");
    const key = /^ENCRYPTION_KEY=(.+)$/m.exec(first)?.[1] ?? "";
    expect(Buffer.from(key, "base64")).toHaveLength(32);
    expect(statSync(file).mode & 0o077).toBe(0);
    expect(run(["status"]).status).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(first);
  });

  it("down removes the volume and passes the key file to compose", () => {
    const r = run(["down"]);
    expect(r.status, r.stderr).toBe(0);
    const calls = readFileSync(join(dir, "calls.log"), "utf8");
    expect(calls).toContain(`--env-file ${dir}/.dev/env -f ${dir}/docker-compose.dev.yml down -v --remove-orphans`);
  });

  it("rejects a WEB_PORT that is not a number", () => {
    const r = run(["status"], { WEB_PORT: "3000; rm -rf" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("WEB_PORT must be a number");
    expect(existsSync(join(dir, ".dev"))).toBe(false);
  });

  it("stops with a clear message when Docker is not running", () => {
    writeFileSync(join(dir, "bin/docker"), `#!/bin/sh\n[ "$1" = info ] && exit 1\nexit 0\n`);
    const r = run(["status"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Docker is not running");
  });
});

describe("docker-compose.dev.yml", () => {
  const dev = read("docker-compose.dev.yml");

  it("uses the same pinned Postgres image as the self-host compose file", () => {
    const image = (text: string) => /image: (postgres:\S+)/.exec(text)?.[1];
    expect(image(dev)).toBeDefined();
    expect(image(dev)).toBe(image(read("docker-compose.yml")));
  });

  it("publishes only on 127.0.0.1 and never ships a real secret", () => {
    for (const port of dev.matchAll(/ports: \["([^"]+)"\]/g)) expect(port[1]).toMatch(/^127\.0\.0\.1:/);
    expect(dev).toContain("ENCRYPTION_KEY: ${ENCRYPTION_KEY:?");
    expect(dev).toContain('MAIL_LOG: "true"');
  });

  it("keeps dev state out of git and the Docker build", () => {
    expect(read(".gitignore")).toMatch(/^\/\.dev\/$/m);
    expect(read(".dockerignore")).toMatch(/^\.dev\/$/m);
  });
});
