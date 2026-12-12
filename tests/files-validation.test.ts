import { describe, expect, it } from "vitest";
import {
  DOCX_FORMAT, MAX_FILE_BYTES, PDF_FORMAT, signatureLength,
} from "@/features/library/files/formats";
import { matchesSignature, validateDeclaredUpload } from "@/features/library/files/validation";

const pdf = { fileName: "Sample SOP.pdf", mimeType: "application/pdf", sizeBytes: 1024 };

function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe("declared upload validation", () => {
  it("accepts an allowed file and returns its cleaned display name", () => {
    const result = validateDeclaredUpload({ ...pdf, fileName: "../Sample\tSOP.PDF" });
    expect(result).toEqual({
      ok: true,
      value: { format: PDF_FORMAT, displayName: "Sample SOP.PDF", sizeBytes: 1024 },
    });
  });

  it("allows only PDFs under the proposed MVP policy", () => {
    expect(validateDeclaredUpload({ fileName: "plan.docx", mimeType: DOCX_FORMAT.mimeType, sizeBytes: 10 }))
      .toEqual({ ok: false, error: "unsupported_type" });
  });

  it("accepts a file whose browser type is unknown when its format is enabled", () => {
    const withDocx = { formats: [PDF_FORMAT, DOCX_FORMAT], maxBytes: MAX_FILE_BYTES };
    for (const mimeType of ["", "application/octet-stream"]) {
      expect(validateDeclaredUpload({ ...pdf, mimeType }).ok).toBe(true);
      const result = validateDeclaredUpload({ fileName: "plan.docx", mimeType, sizeBytes: 10 }, withDocx);
      expect(result.ok && result.value.format).toBe(DOCX_FORMAT);
    }
  });

  it.each([
    ["page.html", "text/html"],
    ["diagram.svg", "image/svg+xml"],
    ["script.exe", "application/octet-stream"],
    ["old.doc", "application/msword"],
    ["noextension", "application/pdf"],
  ])("rejects disallowed file %s", (fileName, mimeType) => {
    expect(validateDeclaredUpload({ fileName, mimeType, sizeBytes: 10 }))
      .toEqual({ ok: false, error: "unsupported_type" });
  });

  it("rejects a declared type that contradicts the extension", () => {
    expect(validateDeclaredUpload({ ...pdf, mimeType: "text/html" }))
      .toEqual({ ok: false, error: "type_mismatch" });
  });

  it("enforces size bounds, including exactly the limit", () => {
    expect(validateDeclaredUpload({ ...pdf, sizeBytes: 0 })).toEqual({ ok: false, error: "empty_file" });
    expect(validateDeclaredUpload({ ...pdf, sizeBytes: MAX_FILE_BYTES }).ok).toBe(true);
    expect(validateDeclaredUpload({ ...pdf, sizeBytes: MAX_FILE_BYTES + 1 }))
      .toEqual({ ok: false, error: "file_too_large" });
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects nonsense size %s", (sizeBytes) => {
    expect(validateDeclaredUpload({ ...pdf, sizeBytes })).toEqual({ ok: false, error: "invalid_request" });
  });

  it("rejects names with nothing usable", () => {
    expect(validateDeclaredUpload({ ...pdf, fileName: "\u0000\u0001" }))
      .toEqual({ ok: false, error: "invalid_filename" });
  });

  it("respects a custom policy", () => {
    const policy = { formats: [PDF_FORMAT], maxBytes: 100 };
    expect(validateDeclaredUpload({ fileName: "a.docx", mimeType: "", sizeBytes: 10 }, policy))
      .toEqual({ ok: false, error: "unsupported_type" });
    expect(validateDeclaredUpload({ ...pdf, sizeBytes: 101 }, policy))
      .toEqual({ ok: false, error: "file_too_large" });
  });
});

describe("file signature checks", () => {
  it("recognizes genuine PDF and DOCX headers", () => {
    expect(matchesSignature(PDF_FORMAT, bytes("%PDF-1.7\n"))).toBe(true);
    expect(matchesSignature(DOCX_FORMAT, new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe(true);
  });

  it("rejects content disguised with an allowed extension", () => {
    expect(matchesSignature(PDF_FORMAT, bytes("<html><script>alert(1)</script>"))).toBe(false);
    expect(matchesSignature(DOCX_FORMAT, bytes("%PDF-1.7"))).toBe(false);
  });

  it("rejects heads too short to contain the signature", () => {
    expect(matchesSignature(PDF_FORMAT, bytes("%PD"))).toBe(false);
    expect(matchesSignature(PDF_FORMAT, new Uint8Array())).toBe(false);
  });

  it("reads enough bytes for every allowed format", () => {
    expect(signatureLength()).toBe(5);
  });
});
