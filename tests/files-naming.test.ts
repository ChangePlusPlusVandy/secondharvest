import { describe, expect, it } from "vitest";
import { getExtension, MAX_DISPLAY_NAME_LENGTH, sanitizeDisplayName } from "@/features/library/files/filename";
import { createStorageKey } from "@/features/library/files/storage-key";

describe("display filename sanitizing", () => {
  it("keeps an ordinary name unchanged", () => {
    expect(sanitizeDisplayName("Sample SOP v2.pdf")).toBe("Sample SOP v2.pdf");
  });

  it("drops any path a browser or attacker includes", () => {
    expect(sanitizeDisplayName("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeDisplayName("C:\\Users\\someone\\Desktop\\plan.docx")).toBe("plan.docx");
  });

  it("removes control characters and bidirectional overrides", () => {
    expect(sanitizeDisplayName("a\u0000b\u0007c.pdf")).toBe("abc.pdf");
    expect(sanitizeDisplayName("invoice\u202Efdp.exe")).toBe("invoicefdp.exe");
  });

  it("collapses whitespace and preserves non-ASCII letters", () => {
    expect(sanitizeDisplayName("  Política   de\tseguridad.pdf ")).toBe("Política de seguridad.pdf");
  });

  it.each(["", "   ", ".", "..", "folder/", "\u0000\u0001"])("rejects %j as empty", (name) => {
    expect(sanitizeDisplayName(name)).toBe("");
  });

  it("truncates long names but keeps the extension", () => {
    const result = sanitizeDisplayName(`${"a".repeat(500)}.pdf`);
    expect(Array.from(result)).toHaveLength(MAX_DISPLAY_NAME_LENGTH);
    expect(result.endsWith(".pdf")).toBe(true);
  });

  it("reads extensions case-insensitively and ignores dotfiles", () => {
    expect(getExtension("Report.PDF")).toBe(".pdf");
    expect(getExtension(".pdf")).toBe("");
    expect(getExtension("noextension")).toBe("");
    expect(getExtension("trailing.")).toBe("");
  });
});

describe("storage keys", () => {
  it("builds keys only from identifiers", () => {
    expect(createStorageKey("sample-procedure", "3f2b9c1e-0000-4000-8000-000000000001"))
      .toBe("entries/sample-procedure/3f2b9c1e-0000-4000-8000-000000000001");
  });

  it("gives two uploads of the same file different keys", () => {
    expect(createStorageKey("e1", "file-a")).not.toBe(createStorageKey("e1", "file-b"));
  });

  it.each(["../x", "a/b", "has space", "", "x".repeat(65)])("refuses unsafe id %j", (id) => {
    expect(() => createStorageKey(id, "file-a")).toThrow();
    expect(() => createStorageKey("entry", id)).toThrow();
  });
});
