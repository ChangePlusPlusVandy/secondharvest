/** Longest display name kept, in characters (code points). */
export const MAX_DISPLAY_NAME_LENGTH = 200;

// C0/C1 control characters and Unicode bidirectional overrides, which can make
// "invoice‮fdp.exe" render as "invoiceexe.pdf".
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g;

/**
 * Turns a browser-supplied filename into a safe display name.
 *
 * The result is only ever shown to people or offered as a download name. It is
 * never used to build a storage path; see `createStorageKey`. Returns an empty
 * string when nothing usable remains.
 */
export function sanitizeDisplayName(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName
    .normalize("NFC")
    // Collapse whitespace first so tabs/newlines become spaces, not deletions.
    .replace(/\s+/g, " ")
    .replace(UNSAFE_CHARACTERS, "")
    .replace(/ {2,}/g, " ")
    .trim();

  if (cleaned === "" || cleaned === "." || cleaned === "..") return "";
  return truncateKeepingExtension(cleaned, MAX_DISPLAY_NAME_LENGTH);
}

/** Lower-case extension including the dot (".pdf"), or "" when there is none. */
export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0 || dot === fileName.length - 1) return "";
  return fileName.slice(dot).toLowerCase();
}

function truncateKeepingExtension(name: string, maxLength: number): string {
  const characters = Array.from(name);
  if (characters.length <= maxLength) return name;

  const extension = Array.from(getExtension(name));
  // Only preserve short, ordinary extensions; otherwise cut the whole name.
  const keep = extension.length > 0 && extension.length <= 10 ? extension : [];
  const stem = characters.slice(0, maxLength - keep.length).join("").trimEnd();
  return stem + keep.join("");
}
