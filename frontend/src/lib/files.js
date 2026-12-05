/** Mirrors the backend's upload limits (app/services/pdf_parser.py). */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/**
 * Checks what the browser can know before upload. Scanned (image-only)
 * PDFs can only be detected by the server, after upload.
 * Returns null for a file that's ready, otherwise
 * { code, label, detail, reason }, where `reason` completes the sentence
 * "a single … would cause the whole batch to fail".
 */
export function validateResumeFile(file) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    return {
      code: "type",
      label: "Not a PDF",
      detail: "Only PDF files can be scored",
      reason: "file that isn't a PDF",
    };
  }
  if (file.size === 0) {
    return { code: "empty", label: "Empty file", detail: "This file is empty", reason: "empty file" };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      code: "size",
      label: "Over 10 MB",
      detail: "Too large to upload",
      reason: "file over 10 MB",
    };
  }
  return null;
}

export function fileKey(file) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}
