/**
 * Which files may be uploaded, and how large they may be.
 *
 * PROPOSED VALUES, NOT YET CLIENT-APPROVED: PDF only, up to 10 MiB, matching
 * the team's MVP scope proposal (docs/mvp-scope.md, PR #14, issue #1). The
 * client may still change both. Changing them should only require editing this
 * file (plus the matching Supabase bucket settings once that exists).
 */

export interface AllowedFormat {
  id: string;
  /** Human-readable name used in messages. */
  label: string;
  /** Lower-case extensions including the dot. */
  extensions: readonly string[];
  /** The single MIME type the object is stored and served with. */
  mimeType: string;
  /** Leading bytes ("magic number") every genuine file of this type starts with. */
  signature: readonly number[];
  /**
   * Whether the browser may display it inline. Only formats a browser renders
   * safely belong here: never HTML, SVG, XML or anything that can run script.
   */
  previewable: boolean;
}

export interface FilePolicy {
  formats: readonly AllowedFormat[];
  maxBytes: number;
}

export const PDF_FORMAT: AllowedFormat = {
  id: "pdf",
  label: "PDF",
  extensions: [".pdf"],
  mimeType: "application/pdf",
  signature: [0x25, 0x50, 0x44, 0x46, 0x2d], // "%PDF-"
  previewable: true,
};

/**
 * Defined but NOT enabled: the proposal asks the client whether DOCX is needed.
 * To allow it, add it to `defaultFilePolicy.formats`. Tests use it to cover the
 * download-only path for formats without a safe browser preview.
 */
export const DOCX_FORMAT: AllowedFormat = {
  id: "docx",
  label: "Word document (.docx)",
  extensions: [".docx"],
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // DOCX is a ZIP container. This confirms "a ZIP file", not "a valid Word
  // document"; deeper inspection would need a ZIP reader and is out of scope.
  signature: [0x50, 0x4b, 0x03, 0x04], // "PK\x03\x04"
  previewable: false,
};

/** 10 MiB (10 × 1024 × 1024 bytes), shown to users as "10 MB". */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const defaultFilePolicy: FilePolicy = {
  formats: [PDF_FORMAT],
  maxBytes: MAX_FILE_BYTES,
};

/** Bytes to read from a stored object to check its signature. */
export function signatureLength(policy: FilePolicy = defaultFilePolicy): number {
  return Math.max(0, ...policy.formats.map((format) => format.signature.length));
}

export function findFormatByExtension(extension: string, policy: FilePolicy = defaultFilePolicy) {
  return policy.formats.find((format) => format.extensions.includes(extension.toLowerCase()));
}

export function findFormatByMimeType(mimeType: string, policy: FilePolicy = defaultFilePolicy) {
  return policy.formats.find((format) => format.mimeType === mimeType);
}
