import { defaultFilePolicy, type FilePolicy } from "./formats";
import type { FileErrorCode } from "./types";

export interface FileErrorMessage {
  title: string;
  message: string;
  /** HTTP status for routes that return this error. */
  status: number;
}

/**
 * Plain-language messages for every file error. They never include storage
 * keys, internal IDs or backend error text.
 *
 * `entry_not_found` deliberately covers both "does not exist" and "you cannot
 * see it", so staff cannot probe for hidden documents. Whether denied staff
 * should instead see an explicit "no access" message is an open decision (#1).
 */
export function describeFileError(code: FileErrorCode, policy: FilePolicy = defaultFilePolicy): FileErrorMessage {
  const allowed = policy.formats.map((format) => format.label).join(" or ");
  const maxSize = formatMegabytes(policy.maxBytes);

  switch (code) {
    case "unauthenticated":
      return { status: 401, title: "Please sign in", message: "Sign in with your staff account to open library files." };
    case "forbidden":
      return { status: 403, title: "You don't have access", message: "Your account doesn't have permission to do this. Ask a library administrator if you think it should." };
    case "entry_not_found":
      return { status: 404, title: "Document not found", message: "This library entry doesn't exist or isn't available to your account." };
    case "file_not_found":
      return { status: 404, title: "File unavailable", message: "This entry has no file available right now. Try again later or contact the document's owner." };
    case "invalid_request":
      return { status: 400, title: "Something went wrong", message: "The upload request wasn't valid. Refresh the page and try again." };
    case "invalid_filename":
      return { status: 400, title: "File name not usable", message: "Rename the file using ordinary letters and numbers, then try again." };
    case "unsupported_type":
      return { status: 415, title: "File type not allowed", message: `Only ${allowed} files can be uploaded.` };
    case "type_mismatch":
      return { status: 415, title: "File doesn't match its type", message: `The file's contents don't match its name. Upload a genuine ${allowed} file.` };
    case "empty_file":
      return { status: 400, title: "File is empty", message: "The selected file has no content. Choose a different file." };
    case "file_too_large":
      return { status: 413, title: "File too large", message: `Files must be ${maxSize} or smaller.` };
    case "size_mismatch":
    case "upload_missing":
      return { status: 409, title: "Upload didn't finish", message: "The file didn't upload completely. Please upload it again." };
    case "upload_closed":
      return { status: 409, title: "Upload no longer active", message: "This upload has already finished or was cancelled. Start a new upload if needed." };
    case "storage_error":
      return { status: 503, title: "File service unavailable", message: "We couldn't reach file storage. Nothing was published; please try again shortly." };
  }
}

function formatMegabytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  return `${Number.isInteger(megabytes) ? megabytes : megabytes.toFixed(1)} MB`;
}
