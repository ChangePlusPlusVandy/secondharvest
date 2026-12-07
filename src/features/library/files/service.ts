import { defaultFilePolicy, type FilePolicy, findFormatByMimeType, signatureLength } from "./formats";
import type {
  Clock, EntryLookup, FileAuthorizer, FileMetadataStore, IdGenerator, ObjectStorage, StaffContext,
} from "./ports";
import { createStorageKey } from "./storage-key";
import { fail, type FileErrorCode, type FileFailureReason, ok, type Result, type StoredFile } from "./types";
import { type DeclaredUpload, matchesSignature, validateDeclaredUpload } from "./validation";

/** How long a view/download link works. Links are created per click. */
export const SIGNED_URL_TTL_SECONDS = 60;
/** Unfinished uploads older than this are treated as abandoned by the sweeper. */
export const PENDING_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

export interface FileServiceDeps {
  entries: EntryLookup;
  authorizer: FileAuthorizer;
  metadata: FileMetadataStore;
  storage: ObjectStorage;
  clock: Clock;
  ids: IdGenerator;
  policy?: FilePolicy;
  /** Receives failures that were handled but should be investigated. */
  reportError?: (context: string, error: unknown) => void;
}

export interface UploadTicket {
  fileId: string;
  storageKey: string;
  uploadToken: string;
  /** The browser must upload with exactly this content type. */
  contentType: string;
  maxBytes: number;
}

export type Disposition = "inline" | "attachment";

export interface FileAccess {
  url: string;
  disposition: Disposition;
  displayName: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface SweepResult {
  cleaned: number;
  stillPending: number;
}

/**
 * Upload, view/download and cleanup rules for private library files.
 *
 * Upload is three steps so large files never pass through the web server:
 * 1. `beginUpload` checks permission and the declared file, records a
 *    `pending` row and returns a short-lived signed upload token.
 * 2. The browser uploads directly to the private bucket.
 * 3. `finalizeUpload` re-checks permission, inspects the stored object and only
 *    then marks it `ready` and links it to the entry. Anything that fails is
 *    marked `failed` and its object deleted, or left for `sweepOrphans`.
 *
 * Every method that takes a `StaffContext` treats `null` as signed out.
 */
export function createFileService(deps: FileServiceDeps) {
  const policy = deps.policy ?? defaultFilePolicy;
  const report = deps.reportError ?? (() => {});

  async function guarded<T>(context: string, run: () => Promise<Result<T>>): Promise<Result<T>> {
    try {
      return await run();
    } catch (error) {
      report(context, error);
      return fail("storage_error");
    }
  }

  /** Deletes a failed file's object and records it. Returns false if that did not happen. */
  async function cleanUp(file: StoredFile): Promise<boolean> {
    try {
      await deps.storage.remove(file.storageKey);
      await deps.metadata.markCleaned(file.id, deps.clock.now());
      return true;
    } catch (error) {
      report("cleanUp", error);
      return false;
    }
  }

  /**
   * Marks a pending upload failed, then deletes its object. If the file is no
   * longer pending (for example it became ready concurrently) nothing is
   * touched. If any step fails the row stays tracked for the sweeper.
   */
  async function rejectUpload(file: StoredFile, reason: FileFailureReason): Promise<void> {
    try {
      if (!(await deps.metadata.markFailed(file.id, reason))) return;
    } catch (error) {
      report("rejectUpload", error);
      return;
    }
    await cleanUp(file);
  }

  async function canUpload(staff: StaffContext, entryId: string): Promise<boolean> {
    const entry = await deps.entries.getEntry(staff, entryId);
    return entry !== null && (await deps.authorizer.can(staff, "file.upload", entry));
  }

  return {
    beginUpload(staff: StaffContext | null, entryId: string, declared: DeclaredUpload) {
      return guarded<UploadTicket>("beginUpload", async () => {
        if (!staff) return fail("unauthenticated");
        const entry = await deps.entries.getEntry(staff, entryId);
        if (!entry) return fail("entry_not_found");
        if (!(await deps.authorizer.can(staff, "file.upload", entry))) return fail("forbidden");

        const accepted = validateDeclaredUpload(declared, policy);
        if (!accepted.ok) return fail(accepted.error);

        const fileId = deps.ids.newId();
        const file: StoredFile = {
          id: fileId,
          entryId: entry.id,
          storageKey: createStorageKey(entry.id, fileId),
          displayName: accepted.value.displayName,
          mimeType: accepted.value.format.mimeType,
          sizeBytes: accepted.value.sizeBytes,
          status: "pending",
          uploadedBy: staff.userId,
          createdAt: deps.clock.now(),
        };
        await deps.metadata.createPending(file);

        try {
          const upload = await deps.storage.createSignedUpload(file.storageKey);
          return ok({
            fileId,
            storageKey: file.storageKey,
            uploadToken: upload.token,
            contentType: file.mimeType,
            maxBytes: policy.maxBytes,
          });
        } catch (error) {
          report("beginUpload.createSignedUpload", error);
          await rejectUpload(file, "storage_error");
          return fail("storage_error");
        }
      });
    },

    finalizeUpload(staff: StaffContext | null, fileId: string) {
      return guarded<StoredFile>("finalizeUpload", async () => {
        if (!staff) return fail("unauthenticated");
        const file = await deps.metadata.getById(fileId);
        if (!file) return fail("file_not_found");
        // Only the uploader can finish their upload; others cannot affect it.
        if (file.uploadedBy !== staff.userId) return fail("forbidden");
        if (file.status === "ready") return ok(file);
        if (file.status !== "pending") return fail("upload_closed");

        const rejectWith = async (reason: FileErrorCode): Promise<Result<StoredFile>> => {
          await rejectUpload(file, reason);
          return fail(reason);
        };

        if (!(await canUpload(staff, file.entryId))) return rejectWith("forbidden");

        let problem: FileErrorCode | null;
        try {
          problem = await inspectStoredObject(file);
        } catch (error) {
          report("finalizeUpload.inspect", error);
          problem = "storage_error";
        }
        if (problem) return rejectWith(problem);

        const finalizedAt = deps.clock.now();
        let finalized: boolean;
        try {
          finalized = await deps.metadata.finalize(file.id, finalizedAt);
        } catch (error) {
          report("finalizeUpload.finalize", error);
          return rejectWith("storage_error");
        }
        if (!finalized) return fail("upload_closed");
        return ok({ ...file, status: "ready", finalizedAt });
      });
    },

    abortUpload(staff: StaffContext | null, fileId: string) {
      return guarded<null>("abortUpload", async () => {
        if (!staff) return fail("unauthenticated");
        const file = await deps.metadata.getById(fileId);
        if (!file) return fail("file_not_found");
        if (file.uploadedBy !== staff.userId) return fail("forbidden");
        if (file.status !== "pending") return fail("upload_closed");
        await rejectUpload(file, "cancelled");
        return ok(null);
      });
    },

    /** Authorizes a view/download and returns a short-lived link to the entry's current file. */
    resolveFileAccess(staff: StaffContext | null, entryId: string, requested: Disposition) {
      return guarded<FileAccess>("resolveFileAccess", async () => {
        if (!staff) return fail("unauthenticated");
        const entry = await deps.entries.getEntry(staff, entryId);
        if (!entry) return fail("entry_not_found");
        if (!(await deps.authorizer.can(staff, "file.read", entry))) return fail("forbidden");

        const file = await deps.metadata.getCurrentReadyForEntry(entry.id);
        if (!file) return fail("file_not_found");

        // Preview only formats marked safe to display; everything else downloads.
        const previewable = findFormatByMimeType(file.mimeType, policy)?.previewable ?? false;
        const disposition: Disposition = requested === "inline" && previewable ? "inline" : "attachment";

        const url = await deps.storage.createSignedDownloadUrl(file.storageKey, {
          expiresInSeconds: SIGNED_URL_TTL_SECONDS,
          downloadAs: disposition === "attachment" ? file.displayName : undefined,
        });
        if (!url) {
          report("resolveFileAccess", new Error(`Ready file ${file.id} has no stored object`));
          return fail("file_not_found");
        }
        return ok({
          url,
          disposition,
          displayName: file.displayName,
          mimeType: file.mimeType,
          expiresInSeconds: SIGNED_URL_TTL_SECONDS,
        });
      });
    },

    /**
     * Deletes objects left by abandoned or failed uploads. Privileged: call it
     * only from a trusted server job, never from a user request.
     */
    async sweepOrphans(): Promise<SweepResult> {
      const cutoff = new Date(deps.clock.now().getTime() - PENDING_UPLOAD_TTL_MS);
      const candidates = await deps.metadata.listCleanupCandidates(cutoff);
      const result: SweepResult = { cleaned: 0, stillPending: 0 };

      for (const file of candidates) {
        if (file.status === "pending" && !(await deps.metadata.markFailed(file.id, "abandoned"))) {
          continue; // It finished or failed concurrently.
        }
        if (await cleanUp(file)) result.cleaned += 1;
        else result.stillPending += 1;
      }
      return result;
    },
  };

  async function inspectStoredObject(file: StoredFile): Promise<FileErrorCode | null> {
    const info = await deps.storage.stat(file.storageKey);
    if (!info) return "upload_missing";
    if (info.sizeBytes > policy.maxBytes) return "file_too_large";
    if (info.sizeBytes !== file.sizeBytes) return "size_mismatch";
    if (info.contentType.toLowerCase() !== file.mimeType) return "type_mismatch";

    const format = findFormatByMimeType(file.mimeType, policy);
    if (!format) return "unsupported_type";
    const head = await deps.storage.readHead(file.storageKey, signatureLength(policy));
    return matchesSignature(format, head) ? null : "type_mismatch";
  }
}

export type FileService = ReturnType<typeof createFileService>;
