import { getExtension, sanitizeDisplayName } from "./filename";
import { type AllowedFormat, defaultFilePolicy, type FilePolicy, findFormatByExtension } from "./formats";
import { fail, ok, type Result } from "./types";

/** What the browser tells the server before uploading. None of it is trusted. */
export interface DeclaredUpload {
  fileName: string;
  /** The browser's `File.type`. Often empty for Office files on some systems. */
  mimeType: string;
  sizeBytes: number;
}

export interface AcceptedUpload {
  format: AllowedFormat;
  displayName: string;
  sizeBytes: number;
}

// Values browsers send when they don't know a file's type. The signature check
// after upload still decides whether the content is genuine.
const UNKNOWN_MIME_TYPES = new Set(["", "application/octet-stream"]);

/**
 * First server-side check, run before any storage is reserved. It rejects bad
 * names, disallowed types and sizes early. It cannot see the file's bytes, so
 * `matchesSignature` must also pass after upload before a file becomes ready.
 */
export function validateDeclaredUpload(
  declared: DeclaredUpload,
  policy: FilePolicy = defaultFilePolicy,
): Result<AcceptedUpload> {
  if (typeof declared.fileName !== "string" || typeof declared.mimeType !== "string") {
    return fail("invalid_request");
  }
  const size = declared.sizeBytes;
  if (!Number.isSafeInteger(size) || size < 0) return fail("invalid_request");

  const displayName = sanitizeDisplayName(declared.fileName);
  if (!displayName) return fail("invalid_filename");

  const format = findFormatByExtension(getExtension(displayName), policy);
  if (!format) return fail("unsupported_type");

  const mimeType = declared.mimeType.trim().toLowerCase();
  if (!UNKNOWN_MIME_TYPES.has(mimeType) && mimeType !== format.mimeType) return fail("type_mismatch");

  if (size === 0) return fail("empty_file");
  if (size > policy.maxBytes) return fail("file_too_large");

  return ok({ format, displayName, sizeBytes: size });
}

/** True when the stored bytes start with the format's expected signature. */
export function matchesSignature(format: AllowedFormat, head: Uint8Array): boolean {
  if (head.length < format.signature.length) return false;
  return format.signature.every((byte, index) => head[index] === byte);
}
