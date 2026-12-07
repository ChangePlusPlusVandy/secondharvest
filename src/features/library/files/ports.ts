/**
 * Interfaces ("ports") the file service depends on. Phase A ships only these
 * contracts and in-memory fakes under `tests/fakes`. The real Supabase adapters
 * arrive after #4 (schema), #5 (sign-in) and #6 (permissions).
 *
 * Every adapter must run on the server only. Never create one per process with
 * a user's session baked in; build it per request.
 */
import type { DocumentStatus } from "../types";
import type { FileFailureReason, StoredFile } from "./types";

/** The signed-in staff member making this request, established server-side by #5. */
export interface StaffContext {
  userId: string;
}

export type FileAction = "file.upload" | "file.read";

/** The parts of a library entry that file decisions need. */
export interface FileEntryRef {
  id: string;
  departmentId: string;
  status: DocumentStatus;
}

export interface EntryLookup {
  /**
   * The entry as this staff member is allowed to see it, or null when it does
   * not exist or is hidden from them. The real adapter must query with the
   * user's own database session so row-level security applies (#6).
   */
  getEntry(staff: StaffContext, entryId: string): Promise<FileEntryRef | null>;
}

export interface FileAuthorizer {
  /** App-level permission check. Database/storage policies must enforce the same rule independently (#6). */
  can(staff: StaffContext, action: FileAction, entry: FileEntryRef): Promise<boolean>;
}

export interface FileMetadataStore {
  createPending(file: StoredFile): Promise<void>;
  getById(fileId: string): Promise<StoredFile | null>;
  /** The entry's current `ready` file, if any. */
  getCurrentReadyForEntry(entryId: string): Promise<StoredFile | null>;
  /**
   * Atomically moves a `pending` file to `ready` and makes it the entry's
   * current file (one database transaction). Returns false, changing nothing,
   * when the file is no longer pending.
   */
  finalize(fileId: string, finalizedAt: Date): Promise<boolean>;
  /** Moves a `pending` file to `failed`. Returns false, changing nothing, when it is not pending. */
  markFailed(fileId: string, reason: FileFailureReason): Promise<boolean>;
  /** Records that a failed file's object has been deleted. */
  markCleaned(fileId: string, cleanedAt: Date): Promise<void>;
  /** `pending` files created before the cutoff, plus `failed` files not yet cleaned. */
  listCleanupCandidates(pendingCreatedBefore: Date): Promise<readonly StoredFile[]>;
}

export interface SignedUpload {
  storageKey: string;
  /** Short-lived token the browser uses to upload straight to the private bucket. */
  token: string;
}

export interface StoredObjectInfo {
  sizeBytes: number;
  contentType: string;
}

export interface ObjectStorage {
  createSignedUpload(storageKey: string): Promise<SignedUpload>;
  /** Null when no object exists at the key. */
  stat(storageKey: string): Promise<StoredObjectInfo | null>;
  /** The first `length` bytes of the object (fewer if it is shorter). */
  readHead(storageKey: string, length: number): Promise<Uint8Array>;
  /**
   * A short-lived signed URL. When `downloadAs` is set the browser is told to
   * download it under that name instead of displaying it. Null when the object
   * does not exist.
   */
  createSignedDownloadUrl(
    storageKey: string,
    options: { expiresInSeconds: number; downloadAs?: string },
  ): Promise<string | null>;
  /** Deletes the object. Deleting a missing object is not an error. */
  remove(storageKey: string): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  /** A new unique, URL-safe identifier such as a UUID. */
  newId(): string;
}
