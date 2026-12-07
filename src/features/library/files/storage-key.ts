// Entry IDs (e.g. "sample-procedure") and generated file IDs (UUIDs) both fit.
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Builds the private storage object key for a file.
 *
 * The key is made only from server-generated identifiers, so it is unique per
 * upload and can never be steered by a filename ("../", spaces, Unicode, and so
 * on). The original filename is kept separately as `StoredFile.displayName`.
 */
export function createStorageKey(entryId: string, fileId: string): string {
  if (!SAFE_ID.test(entryId)) throw new Error("createStorageKey: unsafe entry id");
  if (!SAFE_ID.test(fileId)) throw new Error("createStorageKey: unsafe file id");
  return `entries/${entryId}/${fileId}`;
}
