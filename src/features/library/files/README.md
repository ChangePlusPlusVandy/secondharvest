# Library files (issue #7)

This folder is for [issue #7](https://github.com/ChangePlusPlusVandy/secondharvest/issues/7):
letting approved staff **upload** SOP and policy files, and letting the right
people **view or download** them, while keeping the files private.

## Where things stand

**Done: the "rules" part (Phase A).** The code here decides what's allowed:

- which files can be uploaded, and how big they can be
- who can upload a file, and who can open one
- what happens if an upload goes wrong halfway through
- which files can be previewed in the browser and which must be downloaded
- the plain-English error messages people see

It's fully tested with pretend storage and pretend users.

**Not done: connecting it to the real system.** Nothing here is used by the
website yet. There's no real storage, no sign-in, and no upload button.
Those depend on other tickets that aren't finished (see below).

## How it will work, in simple terms

1. **Uploading.** A staff member picks a file. The server checks they're signed
   in, that they're allowed to add files to that document, and that the file
   looks acceptable (right type, not too big). The server then gives the browser a
   one-time pass to upload the file **straight into private storage**.
2. **Checking.** After the upload, the server looks at the stored file again:
   is it the size we were told, and is it really a PDF, not
   something renamed to look like one? Only then is it attached to the library
   entry.
3. **If something fails**, the file is never attached, so no one sees a broken
   entry. The leftover file is deleted. If even that fails, it's noted so a
   cleanup job can delete it later.
4. **Opening a file.** When someone clicks a file, the server checks they're
   allowed, then gives them a link that **only works for 60 seconds**. Old or
   shared links stop working quickly.
5. **Preview or download.** PDFs can be shown in the browser, with a download
   button too. If other file types are allowed later and the browser can't
   safely show them (like Word files), they'll download instead.

Files are stored under made-up names (like `entries/<entry>/<random id>`), so a
file's real name can't be used to guess or tamper with where it's stored. The
real name is kept separately just for display.

## What's needed to finish issue #7

### 1. Decisions from the client (issue #1)

`formats.ts` follows the team's proposal in [`docs/mvp-scope.md`](https://github.com/ChangePlusPlusVandy/secondharvest/pull/14)
(PR #14), which the client **hasn't approved yet**:

- [ ] **Which file types are allowed?** (Proposed: PDF only. Word `.docx` support
  is written but switched off, so it can be turned on if the client needs it.)
- [ ] **What's the biggest file allowed?** (Proposed: 10 MB per file.)
- [ ] **Who can upload, and who can read?** (Proposed: department editors upload;
  staff read only in departments they're allowed to see. The team also needs to
  agree on role names: the scope proposal uses reader/editor/publisher, while
  the sign-in branch for #5/#6 uses reader/editor/admin.)
- [ ] **Can readers see files on draft (unpublished) entries?** (We assumed no.)
- [ ] **One file per entry, or several?** And how do new versions work? (This
  overlaps issue #9.)
- [ ] **When someone isn't allowed to see a document**, should we say "you don't
  have access" or just "not found"? (We currently say "not found" so people
  can't discover hidden documents.)

### 2. Work from other tickets

| Ticket | What it gives us |
| --- | --- |
| [#3](https://github.com/ChangePlusPlusVandy/secondharvest/issues/3): set up Supabase | A real database and file storage to connect to |
| [#4](https://github.com/ChangePlusPlusVandy/secondharvest/issues/4): database tables | A table that records each uploaded file and links it to its library entry |
| [#5](https://github.com/ChangePlusPlusVandy/secondharvest/issues/5): staff sign-in | A way to know who's making each request |
| [#6](https://github.com/ChangePlusPlusVandy/secondharvest/issues/6): permissions | Rules in the database **and** in storage, so files stay protected even if someone skips the website |

For #4, the file table needs roughly these columns: the file's ID, which entry
it belongs to, its storage location, its display name, type, size, status
(`pending`, `ready`, `failed`, `cleaned`), who uploaded it, and when. It also
needs a rule that **an entry can't be published unless its file is `ready`**.

For #3 and #6, the storage bucket must be **private** (never public), limited to
the agreed file types and size, and only let people read files they're
allowed to see.

### 3. Remaining #7 work once those are ready

- [ ] Install the Supabase libraries and write the "real" versions of the
  interfaces in `ports.ts` (storage, file records, permissions).
- [ ] Add the web address that opens or downloads a file (for example,
  `/library/<id>/file`).
- [ ] Add the upload button and progress/error display (shared with issue #8's
  entry form).
- [ ] Show a PDF preview with a download button on the entry page.
- [ ] Schedule the cleanup job that deletes abandoned uploads.
- [ ] Test against a real development Supabase: signed-in readers, editors,
  people without access, and signed-out visitors.
- [ ] Update `.env.example` and the main README with any new setup steps.

## Files in this folder

| File | What it does |
| --- | --- |
| `formats.ts` | Allowed file types and size limit (**placeholders**) |
| `validation.ts` | Checks a file's name, type, size and contents |
| `filename.ts` | Cleans up file names for display |
| `storage-key.ts` | Makes the private storage location for each file |
| `service.ts` | The upload, open/download and cleanup steps |
| `ports.ts` | What the real storage, database and sign-in code must provide |
| `messages.ts` | Error messages people see |
| `types.ts` | Shared definitions |

Tests are in `tests/files-*.test.ts`. The pretend storage and users used by the
tests are in `tests/fakes/files.ts`, and **must never be used by the real app**.

## Rules for anyone working here

- Never add real Second Harvest documents, staff details, or passwords/keys,
  including in tests or screenshots.
- Hiding a button is not security. Every check must also happen on the server
  and in the database/storage rules.
- Secret Supabase keys must never be in browser code or in a `NEXT_PUBLIC_`
  variable.
- Change allowed types or sizes only in `formats.ts`, and update the storage
  bucket settings to match.
