import { describe, expect, it } from "vitest";
import { fromUnit, inUse, sourceText, SERVER_UNITS, toUnit, MEDIA_MAX_KEY, TEAM_STORAGE_KEY, RETENTION_KEY, type ServerSetting } from "@/lib/admin";

const setting = (over: Partial<ServerSetting> = {}): ServerSetting => ({
  key: "server.x",
  label: "X",
  help: "",
  secret: false,
  env: "X",
  restart: false,
  source: "none",
  has_value: false,
  value: null,
  default: null,
  ...over,
});

describe("numbers shown in a unit", () => {
  it("shows what brain keeps in days, GB and MB", () => {
    expect(toUnit("365", SERVER_UNITS[RETENTION_KEY])).toBe("365");
    expect(toUnit("5368709120", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("5");
    expect(toUnit("1073741824", SERVER_UNITS[MEDIA_MAX_KEY])).toBe("1024");
    expect(toUnit("536870912", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("0.5");
    expect(toUnit("0", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("0");
  });

  it("leaves what is not a number as it is", () => {
    expect(toUnit("", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("");
    expect(toUnit("lots", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("lots");
    expect(toUnit("-5", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("-5");
  });

  it("turns what was typed back into the number brain keeps", () => {
    expect(fromUnit("5", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("5368709120");
    expect(fromUnit(" 0.5 ", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("536870912");
    expect(fromUnit("1024", SERVER_UNITS[MEDIA_MAX_KEY])).toBe("1073741824");
    expect(fromUnit("30", SERVER_UNITS[RETENTION_KEY])).toBe("30");
    expect(fromUnit("0", SERVER_UNITS[TEAM_STORAGE_KEY])).toBe("0");
  });

  it("keeps an empty box empty, so the default applies, and sends nonsense on for brain to refuse", () => {
    expect(fromUnit("", SERVER_UNITS[MEDIA_MAX_KEY])).toBe("");
    expect(fromUnit("   ", SERVER_UNITS[MEDIA_MAX_KEY])).toBe("");
    for (const bad of ["abc", "5 GB", "-1", "1e3", "1,5", "0x10"]) expect(fromUnit(bad, SERVER_UNITS[MEDIA_MAX_KEY])).toBe(bad);
  });

  it("round-trips a size an admin typed", () => {
    for (const gb of ["1", "2.5", "100", "1024"]) expect(toUnit(fromUnit(gb, SERVER_UNITS[TEAM_STORAGE_KEY]), SERVER_UNITS[TEAM_STORAGE_KEY])).toBe(gb);
  });
});

describe("the value in force", () => {
  it("is what is saved or set by the server, else the default", () => {
    expect(inUse(setting({ default: "365" }))).toBe("365");
    expect(inUse(setting({ default: "365", value: "30", source: "saved", has_value: true }))).toBe("30");
    expect(inUse(setting())).toBeNull();
  });

  it("says where it comes from", () => {
    expect(sourceText(setting({ source: "saved" }))).toBe("saved here");
    expect(sourceText(setting({ source: "env" }))).toBe("set by the server's own settings");
    expect(sourceText(setting())).toBe("the default");
  });
});
