/**
 * In-memory stand-ins for the file service's ports. TEST USE ONLY: they have
 * no real authentication or privacy and must never be imported by app code.
 */
import type {
  Clock, EntryLookup, FileAction, FileAuthorizer, FileEntryRef, FileMetadataStore, IdGenerator,
  ObjectStorage, StaffContext, StoredObjectInfo,
} from "@/features/library/files/ports";
import type { FileFailureReason, StoredFile } from "@/features/library/files/types";

type Operation = "createSignedUpload" | "stat" | "readHead" | "createSignedDownloadUrl" | "remove"
  | "createPending" | "finalize" | "markFailed" | "markCleaned";

/** Makes the named operations throw, to simulate outages and partial failures. */
export class FailureInjector {
  private readonly failing = new Set<Operation>();
  fail(...operations: Operation[]) { operations.forEach((operation) => this.failing.add(operation)); }
  heal(...operations: Operation[]) { operations.forEach((operation) => this.failing.delete(operation)); }
  check(operation: Operation) {
    if (this.failing.has(operation)) throw new Error(`Injected failure: ${operation}`);
  }
}

export class InMemoryObjectStorage implements ObjectStorage {
  readonly objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  readonly issuedTokens = new Map<string, string>();

  constructor(private readonly failures = new FailureInjector()) {}

  /** Simulates the browser uploading with a previously issued token. */
  upload(token: string, bytes: Uint8Array, contentType: string) {
    const key = [...this.issuedTokens].find(([, issued]) => issued === token)?.[0];
    if (!key) throw new Error("Unknown upload token");
    this.objects.set(key, { bytes, contentType });
  }

  async createSignedUpload(storageKey: string) {
    this.failures.check("createSignedUpload");
    const token = `upload-token-${this.issuedTokens.size + 1}`;
    this.issuedTokens.set(storageKey, token);
    return { storageKey, token };
  }

  async stat(storageKey: string): Promise<StoredObjectInfo | null> {
    this.failures.check("stat");
    const object = this.objects.get(storageKey);
    return object ? { sizeBytes: object.bytes.length, contentType: object.contentType } : null;
  }

  async readHead(storageKey: string, length: number) {
    this.failures.check("readHead");
    return this.objects.get(storageKey)?.bytes.slice(0, length) ?? new Uint8Array();
  }

  async createSignedDownloadUrl(storageKey: string, options: { expiresInSeconds: number; downloadAs?: string }) {
    this.failures.check("createSignedDownloadUrl");
    if (!this.objects.has(storageKey)) return null;
    const params = new URLSearchParams({ expires: String(options.expiresInSeconds) });
    if (options.downloadAs) params.set("download", options.downloadAs);
    return `https://storage.test/${storageKey}?${params}`;
  }

  async remove(storageKey: string) {
    this.failures.check("remove");
    this.objects.delete(storageKey);
  }
}

export class InMemoryFileMetadataStore implements FileMetadataStore {
  readonly files = new Map<string, StoredFile>();
  /** entryId -> current ready fileId */
  readonly currentFile = new Map<string, string>();

  constructor(private readonly failures = new FailureInjector()) {}

  async createPending(file: StoredFile) {
    this.failures.check("createPending");
    this.files.set(file.id, { ...file });
  }

  async getById(fileId: string) {
    const file = this.files.get(fileId);
    return file ? { ...file } : null;
  }

  async getCurrentReadyForEntry(entryId: string) {
    const fileId = this.currentFile.get(entryId);
    return fileId ? this.getById(fileId) : null;
  }

  async finalize(fileId: string, finalizedAt: Date) {
    this.failures.check("finalize");
    const file = this.files.get(fileId);
    if (file?.status !== "pending") return false;
    this.files.set(fileId, { ...file, status: "ready", finalizedAt });
    this.currentFile.set(file.entryId, fileId);
    return true;
  }

  async markFailed(fileId: string, reason: FileFailureReason) {
    this.failures.check("markFailed");
    const file = this.files.get(fileId);
    if (file?.status !== "pending") return false;
    this.files.set(fileId, { ...file, status: "failed", failureReason: reason });
    return true;
  }

  async markCleaned(fileId: string, cleanedAt: Date) {
    this.failures.check("markCleaned");
    const file = this.files.get(fileId);
    if (file) this.files.set(fileId, { ...file, status: "cleaned", cleanedAt });
  }

  async listCleanupCandidates(pendingCreatedBefore: Date) {
    return [...this.files.values()].filter((file) =>
      (file.status === "pending" && file.createdAt < pendingCreatedBefore) || file.status === "failed");
  }
}

/**
 * Grants are "action:departmentId". Entries in a department the user has no
 * `file.read` grant for are invisible, imitating row-level security.
 */
export class FakeAccess implements EntryLookup, FileAuthorizer {
  readonly entries = new Map<string, FileEntryRef>();
  readonly grants = new Map<string, Set<string>>();

  addEntry(entry: FileEntryRef) { this.entries.set(entry.id, entry); }
  grant(userId: string, action: FileAction, departmentId: string) {
    const grants = this.grants.get(userId) ?? new Set<string>();
    grants.add(`${action}:${departmentId}`);
    this.grants.set(userId, grants);
  }
  revokeAll(userId: string) { this.grants.delete(userId); }

  async getEntry(staff: StaffContext, entryId: string) {
    const entry = this.entries.get(entryId);
    return entry && this.has(staff, "file.read", entry) ? { ...entry } : null;
  }

  async can(staff: StaffContext, action: FileAction, entry: FileEntryRef) {
    return this.has(staff, action, entry);
  }

  private has(staff: StaffContext, action: FileAction, entry: FileEntryRef) {
    return this.grants.get(staff.userId)?.has(`${action}:${entry.departmentId}`) ?? false;
  }
}

export class ManualClock implements Clock {
  constructor(private current = new Date("2026-01-01T12:00:00Z")) {}
  now() { return new Date(this.current); }
  advance(milliseconds: number) { this.current = new Date(this.current.getTime() + milliseconds); }
}

export class SequentialIds implements IdGenerator {
  private next = 1;
  newId() { return `file-${this.next++}`; }
}
