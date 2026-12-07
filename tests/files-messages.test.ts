import { describe, expect, it } from "vitest";
import { PDF_FORMAT } from "@/features/library/files/formats";
import { describeFileError } from "@/features/library/files/messages";
import type { FileErrorCode } from "@/features/library/files/types";

const allCodes: FileErrorCode[] = [
  "unauthenticated", "forbidden", "entry_not_found", "file_not_found", "invalid_request",
  "invalid_filename", "unsupported_type", "type_mismatch", "empty_file", "file_too_large",
  "size_mismatch", "upload_missing", "upload_closed", "storage_error",
];

describe("file error messages", () => {
  it.each(allCodes)("gives %s a readable title, message and error status", (code) => {
    const { title, message, status } = describeFileError(code);
    expect(title.length).toBeGreaterThan(0);
    expect(message.length).toBeGreaterThan(20);
    expect(status).toBeGreaterThanOrEqual(400);
    // No internal identifiers or storage paths leak into user-facing text.
    expect(`${title} ${message}`).not.toMatch(/entries\/|storage key|supabase|undefined|null/i);
  });

  it("distinguishes missing files and denied access with clear statuses", () => {
    expect(describeFileError("file_not_found")).toMatchObject({ status: 404, title: "File unavailable" });
    expect(describeFileError("forbidden")).toMatchObject({ status: 403, title: "You don't have access" });
    expect(describeFileError("unauthenticated").status).toBe(401);
  });

  it("states the current allowed formats and size limit", () => {
    expect(describeFileError("unsupported_type").message).toBe("Only PDF or Word document (.docx) files can be uploaded.");
    expect(describeFileError("file_too_large").message).toBe("Files must be 25 MB or smaller.");
    expect(describeFileError("file_too_large", { formats: [PDF_FORMAT], maxBytes: 1.5 * 1024 * 1024 }).message)
      .toBe("Files must be 1.5 MB or smaller.");
  });
});
