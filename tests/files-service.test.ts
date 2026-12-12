import { beforeEach, describe, expect, it } from "vitest";
import { DOCX_FORMAT, MAX_FILE_BYTES, PDF_FORMAT } from "@/features/library/files/formats";
import type { StaffContext } from "@/features/library/files/ports";
import {
  createFileService, type FileService, PENDING_UPLOAD_TTL_MS, SIGNED_URL_TTL_SECONDS,
} from "@/features/library/files/service";
import {
  FailureInjector, FakeAccess, InMemoryFileMetadataStore, InMemoryObjectStorage, ManualClock, SequentialIds,
} from "./fakes/files";

// Synthetic staff and entries only.
const editor: StaffContext = { userId: "editor-ops" };
const reader: StaffContext = { userId: "reader-ops" };
const outsider: StaffContext = { userId: "reader-people" };

const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\nsynthetic test content\n");
const DOCX_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
const declaredPdf = { fileName: "Sample SOP.pdf", mimeType: "application/pdf", sizeBytes: PDF_BYTES.length };

let failures: FailureInjector;
let storage: InMemoryObjectStorage;
let metadata: InMemoryFileMetadataStore;
let access: FakeAccess;
let clock: ManualClock;
let reported: string[];
let service: FileService;

beforeEach(() => {
  failures = new FailureInjector();
  storage = new InMemoryObjectStorage(failures);
  metadata = new InMemoryFileMetadataStore(failures);
  access = new FakeAccess();
  clock = new ManualClock();
  reported = [];
  service = createFileService({
    entries: access, authorizer: access, metadata, storage, clock, ids: new SequentialIds(),
    reportError: (context) => reported.push(context),
  });

  access.addEntry({ id: "sample-procedure", departmentId: "operations", status: "draft" });
  access.grant(editor.userId, "file.read", "operations");
  access.grant(editor.userId, "file.upload", "operations");
  access.grant(reader.userId, "file.read", "operations");
  access.grant(outsider.userId, "file.read", "people");
});

/** Runs begin → browser upload → finalize. */
async function uploadFile(bytes = PDF_BYTES, declared = declaredPdf, storedType = PDF_FORMAT.mimeType) {
  const ticket = await service.beginUpload(editor, "sample-procedure", declared);
  if (!ticket.ok) throw new Error(`beginUpload failed: ${ticket.error}`);
  storage.upload(ticket.value.uploadToken, bytes, storedType);
  return { ticket: ticket.value, result: await service.finalizeUpload(editor, ticket.value.fileId) };
}

describe("authorized upload", () => {
  it("stores the file privately, links it to the entry and keeps the display name separate", async () => {
    const { ticket, result } = await uploadFile();

    expect(ticket).toMatchObject({
      storageKey: "entries/sample-procedure/file-1", contentType: "application/pdf", maxBytes: MAX_FILE_BYTES,
    });
    expect(result).toMatchObject({
      ok: true, value: { status: "ready", displayName: "Sample SOP.pdf", storageKey: ticket.storageKey },
    });
    expect((await metadata.getCurrentReadyForEntry("sample-procedure"))?.id).toBe(ticket.fileId);
    expect(storage.objects.has(ticket.storageKey)).toBe(true);
  });

  it("uses the allowlisted content type even when the browser sent none", async () => {
    const ticket = await service.beginUpload(editor, "sample-procedure", { ...declaredPdf, mimeType: "" });
    expect(ticket.ok && ticket.value.contentType).toBe(PDF_FORMAT.mimeType);
  });

  it("treats a repeated finalize as success", async () => {
    const { ticket } = await uploadFile();
    expect(await service.finalizeUpload(editor, ticket.fileId)).toMatchObject({ ok: true, value: { status: "ready" } });
  });
});

describe("unauthorized upload attempts", () => {
  it("rejects signed-out users before anything is recorded", async () => {
    expect(await service.beginUpload(null, "sample-procedure", declaredPdf))
      .toEqual({ ok: false, error: "unauthenticated" });
    expect(metadata.files.size).toBe(0);
  });

  it("rejects a reader without upload permission", async () => {
    expect(await service.beginUpload(reader, "sample-procedure", declaredPdf))
      .toEqual({ ok: false, error: "forbidden" });
    expect(metadata.files.size).toBe(0);
  });

  it("does not reveal entries the user cannot see", async () => {
    expect(await service.beginUpload(outsider, "sample-procedure", declaredPdf))
      .toEqual({ ok: false, error: "entry_not_found" });
  });

  it("does not let another user finish someone else's upload", async () => {
    const ticket = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!ticket.ok) throw new Error("setup failed");
    storage.upload(ticket.value.uploadToken, PDF_BYTES, "application/pdf");

    expect(await service.finalizeUpload(reader, ticket.value.fileId)).toEqual({ ok: false, error: "forbidden" });
    expect(metadata.files.get(ticket.value.fileId)?.status).toBe("pending");
  });

  it("rejects and cleans up when permission is revoked before finalize", async () => {
    const ticket = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!ticket.ok) throw new Error("setup failed");
    storage.upload(ticket.value.uploadToken, PDF_BYTES, "application/pdf");
    access.revokeAll(editor.userId);

    expect(await service.finalizeUpload(editor, ticket.value.fileId)).toEqual({ ok: false, error: "forbidden" });
    expect(metadata.files.get(ticket.value.fileId)?.status).toBe("cleaned");
    expect(storage.objects.size).toBe(0);
  });
});

describe("invalid files", () => {
  it("rejects a disallowed type before reserving storage", async () => {
    expect(await service.beginUpload(editor, "sample-procedure", { ...declaredPdf, fileName: "page.html" }))
      .toEqual({ ok: false, error: "unsupported_type" });
    expect(metadata.files.size).toBe(0);
    expect(storage.issuedTokens.size).toBe(0);
  });

  it("rejects an oversize declaration", async () => {
    expect(await service.beginUpload(editor, "sample-procedure", { ...declaredPdf, sizeBytes: MAX_FILE_BYTES + 1 }))
      .toEqual({ ok: false, error: "file_too_large" });
  });

  it.each([
    ["disguised content", new TextEncoder().encode("<html>not a pdf</html>.."), "application/pdf", "type_mismatch"],
    ["a different stored type", PDF_BYTES, "text/html", "type_mismatch"],
    ["a different size than declared", new TextEncoder().encode("%PDF-1.7 longer than declared content"), "application/pdf", "size_mismatch"],
  ] as const)("rejects %s after upload and deletes the object", async (_label, bytes, storedType, error) => {
    const declared = { ...declaredPdf, sizeBytes: error === "size_mismatch" ? PDF_BYTES.length : bytes.length };
    const { ticket, result } = await uploadFile(bytes, declared, storedType);

    expect(result).toEqual({ ok: false, error });
    expect(metadata.files.get(ticket.fileId)).toMatchObject({ status: "cleaned", failureReason: error });
    expect(storage.objects.has(ticket.storageKey)).toBe(false);
    expect(await metadata.getCurrentReadyForEntry("sample-procedure")).toBeNull();
  });

  it("marks an upload failed when the object never arrived", async () => {
    const ticket = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!ticket.ok) throw new Error("setup failed");
    expect(await service.finalizeUpload(editor, ticket.value.fileId)).toEqual({ ok: false, error: "upload_missing" });
    expect(await service.finalizeUpload(editor, ticket.value.fileId)).toEqual({ ok: false, error: "upload_closed" });
  });
});

describe("partial failures", () => {
  it("never links the entry to a file when the metadata transaction fails", async () => {
    failures.fail("finalize");
    const { ticket, result } = await uploadFile();

    expect(result).toEqual({ ok: false, error: "storage_error" });
    expect(await metadata.getCurrentReadyForEntry("sample-procedure")).toBeNull();
    expect(metadata.files.get(ticket.fileId)?.status).toBe("cleaned");
    expect(storage.objects.size).toBe(0);
    expect(reported).toContain("finalizeUpload.finalize");
  });

  it("keeps a failed upload tracked when its object cannot be deleted, then the sweeper removes it", async () => {
    failures.fail("readHead", "remove");
    const { ticket, result } = await uploadFile();

    expect(result).toEqual({ ok: false, error: "storage_error" });
    expect(metadata.files.get(ticket.fileId)?.status).toBe("failed");
    expect(storage.objects.has(ticket.storageKey)).toBe(true);
    expect(reported).toEqual(["finalizeUpload.inspect", "cleanUp"]);

    failures.heal("readHead", "remove");
    expect(await service.sweepOrphans()).toEqual({ cleaned: 1, stillPending: 0 });
    expect(storage.objects.size).toBe(0);
  });

  it("records a failed upload when the signed upload URL cannot be created", async () => {
    failures.fail("createSignedUpload");
    expect(await service.beginUpload(editor, "sample-procedure", declaredPdf))
      .toEqual({ ok: false, error: "storage_error" });
    expect([...metadata.files.values()][0]).toMatchObject({ status: "cleaned", failureReason: "storage_error" });
  });

  it("returns a storage error instead of throwing when metadata is unavailable", async () => {
    failures.fail("createPending");
    expect(await service.beginUpload(editor, "sample-procedure", declaredPdf))
      .toEqual({ ok: false, error: "storage_error" });
  });

  it("lets the uploader cancel a pending upload", async () => {
    const ticket = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!ticket.ok) throw new Error("setup failed");
    storage.upload(ticket.value.uploadToken, PDF_BYTES, "application/pdf");

    expect(await service.abortUpload(editor, ticket.value.fileId)).toEqual({ ok: true, value: null });
    expect(metadata.files.get(ticket.value.fileId)).toMatchObject({ status: "cleaned", failureReason: "cancelled" });
    expect(await service.abortUpload(editor, ticket.value.fileId)).toEqual({ ok: false, error: "upload_closed" });
  });
});

describe("orphan sweeper", () => {
  it("removes abandoned uploads but leaves recent and ready files alone", async () => {
    const { ticket: ready } = await uploadFile();
    const stale = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!stale.ok) throw new Error("setup failed");
    storage.upload(stale.value.uploadToken, PDF_BYTES, "application/pdf");

    clock.advance(PENDING_UPLOAD_TTL_MS + 1);
    const fresh = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    if (!fresh.ok) throw new Error("setup failed");

    expect(await service.sweepOrphans()).toEqual({ cleaned: 1, stillPending: 0 });
    expect(metadata.files.get(stale.value.fileId)).toMatchObject({ status: "cleaned", failureReason: "abandoned" });
    expect(metadata.files.get(fresh.value.fileId)?.status).toBe("pending");
    expect(metadata.files.get(ready.fileId)?.status).toBe("ready");
    expect(storage.objects.has(ready.storageKey)).toBe(true);
  });
});

describe("viewing and downloading", () => {
  it("gives an authorized reader a short-lived inline link for a PDF", async () => {
    await uploadFile();
    const link = await service.resolveFileAccess(reader, "sample-procedure", "inline");

    expect(link).toMatchObject({
      ok: true,
      value: { disposition: "inline", displayName: "Sample SOP.pdf", expiresInSeconds: SIGNED_URL_TTL_SECONDS },
    });
    expect(link.ok && link.value.url).not.toContain("download=");
  });

  it("falls back to a named download for formats without a preview", async () => {
    // DOCX is not enabled by default; enable it here to exercise the download-only path.
    service = createFileService({
      entries: access, authorizer: access, metadata, storage, clock, ids: new SequentialIds(),
      policy: { formats: [PDF_FORMAT, DOCX_FORMAT], maxBytes: MAX_FILE_BYTES },
    });
    await uploadFile(DOCX_BYTES, { fileName: "Plan.docx", mimeType: "", sizeBytes: DOCX_BYTES.length }, DOCX_FORMAT.mimeType);
    const link = await service.resolveFileAccess(reader, "sample-procedure", "inline");

    expect(link).toMatchObject({ ok: true, value: { disposition: "attachment" } });
    expect(link.ok && new URL(link.value.url).searchParams.get("download")).toBe("Plan.docx");
  });

  it("downloads PDFs as attachments when asked", async () => {
    await uploadFile();
    expect(await service.resolveFileAccess(reader, "sample-procedure", "attachment"))
      .toMatchObject({ ok: true, value: { disposition: "attachment" } });
  });

  it.each([
    [null, "unauthenticated"],
    [outsider, "entry_not_found"],
  ] as const)("refuses %o with %s", async (staff, error) => {
    await uploadFile();
    expect(await service.resolveFileAccess(staff, "sample-procedure", "inline")).toEqual({ ok: false, error });
  });

  it("refuses staff who can see the entry but not its file", async () => {
    await uploadFile();
    const browser: StaffContext = { userId: "metadata-only" };
    // The entry is visible to this user, but they hold no file permissions.
    const lookupOnly = createFileService({
      entries: { getEntry: async () => ({ id: "sample-procedure", departmentId: "operations", status: "draft" }) },
      authorizer: access, metadata, storage, clock, ids: new SequentialIds(),
    });
    expect(await lookupOnly.resolveFileAccess(browser, "sample-procedure", "inline"))
      .toEqual({ ok: false, error: "forbidden" });
  });

  it("reports a missing file when the entry has none ready", async () => {
    const pending = await service.beginUpload(editor, "sample-procedure", declaredPdf);
    expect(pending.ok).toBe(true);
    expect(await service.resolveFileAccess(reader, "sample-procedure", "inline"))
      .toEqual({ ok: false, error: "file_not_found" });
  });

  it("reports a missing file when the stored object has disappeared", async () => {
    const { ticket } = await uploadFile();
    storage.objects.delete(ticket.storageKey);
    expect(await service.resolveFileAccess(reader, "sample-procedure", "inline"))
      .toEqual({ ok: false, error: "file_not_found" });
    expect(reported).toEqual(["resolveFileAccess"]);
  });
});
