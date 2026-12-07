/**
 * Which files may be uploaded, and how large they may be.
 *
 * PLACEHOLDER VALUES: the real list and limit must be agreed with the client in
 * issue #1. PDF/DOCX and 25 MB are working assumptions so the rest of the flow
 * can be built and tested. Changing them should only require editing this file
 * (plus the matching Supabase bucket settings once that exists).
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

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const defaultFilePolicy: FilePolicy = {
  formats: [PDF_FORMAT, DOCX_FORMAT],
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
