import { describe, expect, it } from "vitest";
import { hasEmail, maskEmail, maskEmailsIn } from "@/lib/mask-email";

describe("maskEmail", () => {
  it("keeps two characters of a normal name and of the domain, and the TLD", () => {
    expect(maskEmail("ada@example.com")).toBe("a***@ex***.com");
    expect(maskEmail("jessica.alvarez@fastmail.org")).toBe("je***@fa***.org");
  });

  it("shows less of a short name and of a short domain", () => {
    expect(maskEmail("anna@example.com")).toBe("a***@ex***.com");
    expect(maskEmail("bob@example.com")).toBe("b***@ex***.com");
    expect(maskEmail("jo@example.com")).toBe("***@ex***.com");
    expect(maskEmail("j@example.com")).toBe("***@ex***.com");
    expect(maskEmail("ada@aol.com")).toBe("a***@a***.com");
    expect(maskEmail("ada@x.io")).toBe("a***@***.io");
  });

  it("never shows more than two characters of the name or the domain", () => {
    const masked = maskEmail("verylongaddress@enormouscompany.com");
    expect(masked).toBe("ve***@en***.com");
    expect(masked).not.toContain("verylong");
    expect(masked).not.toContain("enormous");
  });

  it("keeps one fixed shape, so its length says nothing about the real length", () => {
    const lengths = new Set(["abcdef@abcdef.com", "abcdefghijklmnopqrstuvwxyz@abcdefghijklmnopqrstuvwxyz.com"].map((e) => maskEmail(e).length));
    expect(lengths.size).toBe(1);
    expect(maskEmail("abcdef@abcdef.com")).toMatch(/^..\*\*\*@..\*\*\*\.com$/);
  });

  it("leaves a plus tag out, and does not show that there was one", () => {
    expect(maskEmail("ada+newsletter@example.com")).toBe("a***@ex***.com");
    expect(maskEmail("ada+newsletter@example.com")).toBe(maskEmail("ada@example.com"));
    // The tag never counts toward the length that decides how much of the name shows.
    expect(maskEmail("jo+a-very-long-tag@example.com")).toBe("***@ex***.com");
    expect(maskEmail("+tag@example.com")).toBe("***@ex***.com");
  });

  it("works on the last dot of a domain with several labels", () => {
    expect(maskEmail("ada@mail.example.co.uk")).toBe("a***@ma***.uk");
  });

  it("splits at the last @, so a quoted name with an @ stays hidden", () => {
    expect(maskEmail('"ab@cd"@example.com')).toBe('"a***@ex***.com');
  });

  it("cuts whole characters, not halves of a pair or of a combined letter", () => {
    expect(maskEmail("müller@münchen.de")).toBe("mü***@mü***.de");
    // "é" written as e plus a combining accent is one character.
    expect(maskEmail("élise@example.com")).toBe("él***@ex***.com");
    expect(maskEmail("😀😀😀😀😀@example.com")).toBe("😀😀***@ex***.com");
    expect(maskEmail("山田太郎@例え.jp")).toBe("山***@例***.jp");
  });

  it("masks everything when there is no @ or nothing around it", () => {
    expect(maskEmail("not an email")).toBe("***");
    expect(maskEmail("")).toBe("***");
    expect(maskEmail("   ")).toBe("***");
    expect(maskEmail("ada")).toBe("***");
    expect(maskEmail("@")).toBe("***");
    expect(maskEmail("ada@")).toBe("***");
  });

  it("shows nothing of a bare host, and no dot when the domain has none", () => {
    expect(maskEmail("ada@localhost")).toBe("a***@lo***");
    expect(maskEmail("ada@example.")).toBe("a***@ex***");
  });

  it("ignores spaces around the address and keeps the case it was given", () => {
    expect(maskEmail("  ada@example.com ")).toBe("a***@ex***.com");
    expect(maskEmail("ADA@EXAMPLE.COM")).toBe("A***@EX***.COM");
  });

  it("never contains the whole address, or its name or host in full, whatever the input", () => {
    for (const email of ["ada@example.com", "a@b.c", "ab@cd.ef", "abc@def.gh", "abcd@efgh.ij", "someone+tag@sub.domain.example.com"]) {
      const masked = maskEmail(email);
      expect(masked).not.toBe(email);
      expect(masked).not.toContain(email);
      const [name, domain] = email.split("@");
      const base = name.split("+")[0];
      if (base.length > 2) expect(masked).not.toContain(base);
      if (domain.split(".")[0].length > 2) expect(masked).not.toContain(domain.split(".")[0]);
    }
  });
});

describe("hasEmail", () => {
  it("finds an address that is the whole text or only part of it", () => {
    expect(hasEmail("ada@example.com")).toBe(true);
    expect(hasEmail("Ada <ada@example.com>")).toBe(true);
    expect(hasEmail("write to ada@example.com.")).toBe(true);
    expect(hasEmail("(ada+news@mail.example.co.uk)")).toBe(true);
    expect(hasEmail("müller@münchen.de")).toBe(true);
  });

  it("leaves names that are not addresses alone", () => {
    for (const name of ["Ada", "Anna Maria", "@ada", "meet @ 3pm", "5 @ 3.50", "ada@", "@example.com", "ada@localhost", "a@b", "", null, undefined]) {
      expect(hasEmail(name), String(name)).toBe(false);
    }
  });

  it("gives the same answer on every call", () => {
    for (let i = 0; i < 3; i++) expect(hasEmail("ada@example.com")).toBe(true);
  });
});

describe("maskEmailsIn", () => {
  it("masks an address that is the whole text the way maskEmail does", () => {
    expect(maskEmailsIn("ada@example.com")).toBe(maskEmail("ada@example.com"));
    expect(maskEmailsIn("jessica.alvarez@fastmail.org")).toBe("je***@fa***.org");
  });

  it("masks each address in a longer text and keeps the words around them", () => {
    expect(maskEmailsIn("Ada <ada@example.com>")).toBe("Ada <a***@ex***.com>");
    expect(maskEmailsIn("mail ada@example.com or mia@proton.me.")).toBe("mail a***@ex***.com or m***@pr***.me.");
  });

  it("leaves text with no address as it was", () => {
    expect(maskEmailsIn("Anna Maria")).toBe("Anna Maria");
    expect(maskEmailsIn("@ada at 3 @ home")).toBe("@ada at 3 @ home");
  });

  it("never leaves the name or host of a masked address in the text", () => {
    const masked = maskEmailsIn("Ask verylongaddress@enormouscompany.com today");
    expect(masked).not.toContain("verylong");
    expect(masked).not.toContain("enormous");
  });
});
