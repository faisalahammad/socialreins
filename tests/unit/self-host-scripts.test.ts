// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "socialreins-init-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A copy of the repo's installer files in a throwaway folder, laid out as in the repo. */
function checkout() {
  mkdirSync(join(dir, "scripts"));
  for (const file of ["scripts/init.sh", ".env.example"]) copyFileSync(join(root, file), join(dir, file));
  return dir;
}

function run(env: Record<string, string>, input = "", path = process.env.PATH ?? "") {
  return spawnSync("sh", [join(dir, "scripts/init.sh")], { cwd: dir, input, encoding: "utf8", env: { NODE_ENV: "test", PATH: path, ...env } });
}

const answers = { OWNER_EMAIL: "Owner@Example.com", WEB_URL: "https://app.example.com/", BRAIN_URL: "https://api.example.com" };

function dotenv(file: string) {
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

describe("scripts/init.sh", () => {
  it("writes a .env with a generated database password and a 32 byte encryption key", () => {
    checkout();
    const r = run(answers);
    expect(r.status, r.stderr).toBe(0);
    const env = dotenv(join(dir, ".env"));
    expect(env.POSTGRES_PASSWORD).toMatch(/^[0-9a-f]{48}$/);
    // Standard base64 that decodes to exactly 32 bytes and is canonical (what brain checks).
    const bytes = Buffer.from(env.ENCRYPTION_KEY, "base64");
    expect(bytes).toHaveLength(32);
    expect(bytes.toString("base64")).toBe(env.ENCRYPTION_KEY);
    expect(env.OWNER_EMAIL).toBe("Owner@Example.com");
    expect(env.WEB_URL).toBe("https://app.example.com");
    expect(env.BRAIN_URL).toBe("https://api.example.com");
  });

  it("keeps the rest of .env.example as it is, and writes the file private", () => {
    checkout();
    expect(run(answers).status).toBe(0);
    const env = dotenv(join(dir, ".env"));
    const example = dotenv(join(dir, ".env.example"));
    for (const key of ["TRUST_PROXY", "REGISTRATION_DISABLED", "TERMS_REQUIRED", "MAIL_LOG", "BRAIN_PORT", "WEB_PORT"]) expect(env[key]).toBe(example[key]);
    expect(statSync(join(dir, ".env")).mode & 0o077).toBe(0);
    // The comments that explain each setting come along.
    expect(readFileSync(join(dir, ".env"), "utf8")).toContain("# --- Public URLs");
  });

  it("never prints the secrets", () => {
    checkout();
    const r = run(answers);
    const env = dotenv(join(dir, ".env"));
    expect(r.stdout + r.stderr).not.toContain(env.POSTGRES_PASSWORD);
    expect(r.stdout + r.stderr).not.toContain(env.ENCRYPTION_KEY);
  });

  it("generates different secrets each time", () => {
    checkout();
    run(answers);
    const first = dotenv(join(dir, ".env"));
    rmSync(join(dir, ".env"));
    run(answers);
    const second = dotenv(join(dir, ".env"));
    expect(second.POSTGRES_PASSWORD).not.toBe(first.POSTGRES_PASSWORD);
    expect(second.ENCRYPTION_KEY).not.toBe(first.ENCRYPTION_KEY);
  });

  it("refuses to overwrite an existing .env", () => {
    checkout();
    writeFileSync(join(dir, ".env"), "KEEP=me\n");
    const r = run(answers);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(".env already exists");
    expect(readFileSync(join(dir, ".env"), "utf8")).toBe("KEEP=me\n");
  });

  it("asks for the three values when they are not given, and takes the local addresses on an empty answer", () => {
    checkout();
    const r = run({}, "me@example.com\n\n\n");
    expect(r.status, r.stderr).toBe(0);
    const env = dotenv(join(dir, ".env"));
    expect(env.OWNER_EMAIL).toBe("me@example.com");
    expect(env.WEB_URL).toBe("http://localhost:3000");
    expect(env.BRAIN_URL).toBe("http://localhost:8080");
  });

  it("will not go on without an email address, or with one that is not an address", () => {
    checkout();
    expect(run({}, "\n\n\n").status).not.toBe(0);
    expect(existsSync(join(dir, ".env"))).toBe(false);
    const bad = run({ ...answers, OWNER_EMAIL: "not an email" });
    expect(bad.status).not.toBe(0);
    expect(existsSync(join(dir, ".env"))).toBe(false);
  });

  it("refuses an address that is not http or https", () => {
    checkout();
    const r = run({ ...answers, WEB_URL: "app.example.com" });
    expect(r.status).not.toBe(0);
    expect(existsSync(join(dir, ".env"))).toBe(false);
  });

  it("works without openssl, from head and base64 alone", () => {
    checkout();
    const bin = join(dir, "bin");
    mkdirSync(bin);
    // Every tool the script may use, except openssl.
    for (const tool of ["awk", "head", "base64", "od", "tr", "mktemp", "chmod", "mv", "rm", "cat", "dirname", "wc", "date", "sed", "grep"]) {
      const found = execFileSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).trim();
      if (found) symlinkSync(found, join(bin, tool));
    }
    expect(existsSync(join(bin, "openssl"))).toBe(false);
    const sh = execFileSync("sh", ["-c", "command -v sh"], { encoding: "utf8" }).trim();
    const r = spawnSync(sh, [join(dir, "scripts/init.sh")], { cwd: dir, encoding: "utf8", env: { NODE_ENV: "test", PATH: bin, ...answers } });
    expect(r.status, r.stderr).toBe(0);
    const env = dotenv(join(dir, ".env"));
    expect(env.POSTGRES_PASSWORD).toMatch(/^[0-9a-f]{48}$/);
    const bytes = Buffer.from(env.ENCRYPTION_KEY, "base64");
    expect(bytes).toHaveLength(32);
    expect(bytes.toString("base64")).toBe(env.ENCRYPTION_KEY);
  });
});

describe("scripts/bump-default-version.sh", () => {
  function files() {
    mkdirSync(join(dir, "scripts"));
    for (const file of ["scripts/bump-default-version.sh", "docker-compose.yml", ".env.example"]) copyFileSync(join(root, file), join(dir, file));
  }
  const bump = (v: string) => spawnSync("sh", [join(dir, "scripts/bump-default-version.sh"), v], { cwd: dir, encoding: "utf8" });

  it("moves the default image tag in compose and .env.example", () => {
    files();
    const r = bump("0.9.3");
    expect(r.status, r.stderr).toBe(0);
    const compose = readFileSync(join(dir, "docker-compose.yml"), "utf8");
    expect([...compose.matchAll(/SOCIALREINS_VERSION:-([^}]+)\}/g)].map((m) => m[1])).toEqual(["v0.9.3", "v0.9.3"]);
    expect(readFileSync(join(dir, ".env.example"), "utf8")).toMatch(/^# SOCIALREINS_VERSION=v0\.9\.3$/m);
  });

  it("takes a tag with its v, is safe to run twice, and changes nothing else", () => {
    files();
    const before = readFileSync(join(dir, "docker-compose.yml"), "utf8");
    expect(bump("v0.9.3").status).toBe(0);
    const once = readFileSync(join(dir, "docker-compose.yml"), "utf8");
    expect(bump("0.9.3").status).toBe(0);
    expect(readFileSync(join(dir, "docker-compose.yml"), "utf8")).toBe(once);
    const tagless = (text: string) => text.replace(/SOCIALREINS_VERSION:-[^}]+\}/g, "SOCIALREINS_VERSION:-X}");
    expect(tagless(once)).toBe(tagless(before));
  });

  it("moves the release the Operate guide names, when lib/release.ts is there", () => {
    files();
    mkdirSync(join(dir, "lib"));
    copyFileSync(join(root, "lib/release.ts"), join(dir, "lib/release.ts"));
    const r = bump("0.9.3");
    expect(r.status, r.stderr).toBe(0);
    expect(readFileSync(join(dir, "lib/release.ts"), "utf8")).toContain('export const RELEASE = "v0.9.3";');
  });

  it("refuses anything that is not a release number, and leaves the files alone", () => {
    files();
    const before = readFileSync(join(dir, "docker-compose.yml"), "utf8");
    for (const bad of ["main", "0.4", "latest", "1.2.3-rc1", ""]) expect(bump(bad).status, bad).not.toBe(0);
    expect(readFileSync(join(dir, "docker-compose.yml"), "utf8")).toBe(before);
  });

});

describe("scripts/release.sh", () => {
  const pinned = "a".repeat(40);

  /** A clone of a throwaway origin holding the release files, and `gh` and `curl` stand-ins that only write down what they were asked. */
  function sandbox() {
    const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" });
    const origin = join(dir, "origin.git");
    const work = join(dir, "work");
    git(dir, "init", "-q", "--bare", "-b", "main", origin);
    git(dir, "clone", "-q", origin, work);
    git(work, "config", "user.email", "t@example.com");
    git(work, "config", "user.name", "t");
    mkdirSync(join(work, "scripts"));
    for (const file of ["scripts/release.sh", "scripts/bump-default-version.sh", "docker-compose.yml", ".env.example"]) copyFileSync(join(root, file), join(work, file));
    git(work, "add", "-A");
    git(work, "update-index", "--add", "--cacheinfo", `160000,${pinned},brain`);
    mkdirSync(join(work, "brain")); // the empty folder of a submodule that is not checked out
    git(work, "commit", "-q", "-m", "start");
    git(work, "push", "-q", "origin", "HEAD:main");
    git(work, "fetch", "-q", "origin");
    writeFileSync(join(work, "../notes.md"), "Notes.\n");
    const bin = join(dir, "stub-bin");
    mkdirSync(bin);
    const log = join(dir, "stub.log");
    writeFileSync(
      join(bin, "gh"),
      `#!/bin/sh
echo "gh $*" >> "${log}"
case "$*" in
  "release view"*) exit 1 ;;
  *"commits/main"*) echo ${pinned} ;;
  *"check-runs"*) echo 0 ;;
esac
`,
    );
    writeFileSync(join(bin, "curl"), `#!/bin/sh\necho '{"commit":"${pinned}"}'\n`);
    chmodSync(join(bin, "gh"), 0o755);
    chmodSync(join(bin, "curl"), 0o755);
    const release = (...args: string[]) =>
      spawnSync("bash", [join(work, "scripts/release.sh"), "9.9.9", join(dir, "notes.md"), join(dir, "notes.md"), ...args], {
        cwd: work,
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      });
    return { work, origin, log, release, git };
  }

  it("only checks without --publish, and says it would move the compose default", () => {
    const { work, log, release, git } = sandbox();
    const r = release();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/would then bump the compose default image tag to v9\.9\.9/);
    expect(readFileSync(log, "utf8")).not.toContain("release create");
    expect(git(work, "branch", "--list", "release-default-*")).toBe("");
  });

  it("after tagging, moves the compose default on a branch with a pull request, never on main", () => {
    const { work, origin, log, release, git } = sandbox();
    const r = release("--publish");
    expect(r.status, r.stderr).toBe(0);
    const calls = readFileSync(log, "utf8");
    expect(calls).toContain("release create v9.9.9 --repo socialreins/brain");
    expect(calls).toContain("release create v9.9.9 --repo socialreins/socialreins");
    expect(calls).toMatch(/pr create --repo socialreins\/socialreins --base main --head release-default-v9\.9\.9/);
    expect(git(origin, "show", "release-default-v9.9.9:docker-compose.yml")).toContain("SOCIALREINS_VERSION:-v9.9.9}");
    expect(git(origin, "show", "release-default-v9.9.9:.env.example")).toContain("# SOCIALREINS_VERSION=v9.9.9");
    expect(git(origin, "show", "main:docker-compose.yml")).not.toContain("v9.9.9");
    expect(git(work, "log", "-1", "--format=%s").trim()).toBe("Compose installs default to v9.9.9");
  });

  it("is valid bash", () => {
    expect(spawnSync("bash", ["-n", join(root, "scripts/release.sh")]).status).toBe(0);
  });
});

describe("the compose files", () => {
  const compose = read("docker-compose.yml");
  const example = read(".env.example");
  const service = (name: string) => compose.split(/\n  (?=[a-z]+:\n)/).find((s) => s.startsWith(`${name}:`) || s.includes(`\n${name}:`)) ?? "";

  it("keeps the uploads on a named volume that survives a recreate", () => {
    expect(service("brain")).toContain("media:/var/lib/brain/media");
    expect(compose).toMatch(/^volumes:\n {2}postgres:\n {2}media:/m);
  });

  it("refuses to start without a database password and an owner", () => {
    expect(compose).toContain("${POSTGRES_PASSWORD:?");
    expect(compose).toContain("${OWNER_EMAIL:?");
    // The template cannot be copied unedited: both are blank there.
    expect(example).toMatch(/^POSTGRES_PASSWORD=$/m);
    expect(example).toMatch(/^OWNER_EMAIL=$/m);
    expect(example).not.toContain("change-me");
  });

  it("passes web the settings it reads", () => {
    const web = service("web");
    for (const name of ["BRAIN_PROXY_URL", "WEB_SERVER_KEY", "GA_MEASUREMENT_ID", "STATUS_URL", "INDEXNOW_KEY"]) expect(web, name).toContain(`${name}: \${${name}:-}`);
  });

  it("gives brain the time to finish a publish before it is stopped", () => {
    expect(service("brain")).toMatch(/stop_grace_period: 150s/);
  });

  it("checks web's health with node, since the image has no curl", () => {
    const web = service("web");
    expect(web).toContain("healthcheck:");
    expect(web).toContain("node");
    expect(web).toContain("fetch(");
  });

  it("checks brain's health with its own binary, and starts web only once brain is healthy", () => {
    const brain = service("brain");
    expect(brain).toContain("healthcheck:");
    expect(brain).toContain('["CMD", "brain-laravel", "--health"]');
    // web waits for brain to be ready, not only started.
    expect(service("web")).toMatch(/depends_on:\s+brain:\s+condition: service_healthy/);
  });

  it("defaults to a release, not main, and says the same in .env.example", () => {
    const tags = [...compose.matchAll(/SOCIALREINS_VERSION:-([^}]+)\}/g)].map((m) => m[1]);
    expect(tags).toHaveLength(2);
    for (const tag of tags) expect(tag).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(new Set(tags).size).toBe(1);
    expect(example).toContain(`# SOCIALREINS_VERSION=${tags[0]}`);
    // Not an active line: a copied .env would otherwise pin the tag and `git pull` could not move it.
    expect(example).not.toMatch(/^SOCIALREINS_VERSION=/m);
  });

  it("ships a single-address override that publishes only web", () => {
    const file = read("docker-compose.single-address.yml");
    expect(file).toMatch(/ports: !reset \[\]/);
    expect(file).toContain("BRAIN_PROXY_URL: ${BRAIN_PROXY_URL:-http://brain:8080}");
    // brain sees only web's address, so it must take the visitor's from X-Forwarded-For for its rate limits.
    expect(file).toContain('TRUST_PROXY: "true"');
  });

  it("builds web as well as brain from source", () => {
    const build = read("docker-compose.build.yml");
    expect(build).toMatch(/brain:\n\s+build: \.\/brain/);
    expect(build).toMatch(/web:\n\s+build: \./);
  });
});

describe("the README", () => {
  const readme = read("README.md");
  it("updates a clone without moving brain off its pin", () => {
    expect(readme).toContain("git pull && git submodule update --init");
    expect(readme).not.toContain("Update it with\n`git submodule update --remote brain`");
  });
  it("points at the init script and the single-address file", () => {
    expect(readme).toContain("scripts/init.sh");
    expect(readme).toContain("docker-compose.single-address.yml");
    expect(readme).toContain("OWNER_EMAIL");
  });
  it("says the uploads' disk must be kept", () => {
    expect(readme).toContain("Uploaded media lives in the `media` volume");
    expect(readme).toContain("fails with a 404");
    expect(readme).not.toMatch(/ephemeral disk is fine/i);
  });
});

// Git for Windows checks files out with CRLF line endings by default, and sh cannot run a script that ends its lines
// that way: scripts/init.sh stops at `set -eu` with "set: Illegal option -". The .gitattributes rule keeps a Windows
// clone working, and the notes say to use WSL 2.
describe("the scripts on Windows", () => {
  const scripts = readdirSync(join(root, "scripts")).filter((name) => name.endsWith(".sh"));

  it("lists the scripts it checks", () => {
    expect(scripts).toEqual(expect.arrayContaining(["init.sh", "dev.sh"]));
  });
  it("pins every .sh file to LF line endings", () => {
    expect(read(".gitattributes").split("\n").map((line) => line.trim())).toContain("*.sh text eol=lf");
  });
  it.each(scripts)("%s has no carriage returns", (name) => {
    expect(read(`scripts/${name}`)).not.toContain("\r");
  });
  it("says in the README, CONTRIBUTING and the install guide to use WSL 2 on Windows", () => {
    for (const file of ["README.md", "CONTRIBUTING.md", "components/docs.tsx"]) expect(read(file), `${file} does not mention WSL 2`).toContain("WSL 2");
    for (const file of ["CONTRIBUTING.md", "components/docs.tsx"]) expect(read(file), `${file} does not say where not to clone`).toContain("/mnt/c");
    const contributing = read("CONTRIBUTING.md");
    expect(contributing).toContain("wsl --install");
    expect(contributing).toContain("WSL Integration");
    expect(contributing).toContain("core.autocrlf");
    expect(read("README.md")).toContain("CONTRIBUTING.md#on-windows");
    expect(read("components/docs.tsx")).toContain("core.autocrlf false");
  });
});
