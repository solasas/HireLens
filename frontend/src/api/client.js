import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
});

/**
 * User-facing copy per HTTP status. Backend `detail` strings are written
 * for developers, so the UI never shows them raw: every error is mapped
 * through here instead.
 */
const COPY_BY_STATUS = {
  400: {
    title: "That file can't be used",
    message: "One of the files isn't a valid PDF, or it's empty.",
  },
  404: {
    title: "Not found",
    message: "We couldn't find that. It may have been deleted.",
  },
  413: {
    title: "A resume is too large",
    message: "A resume is too large. Keep files under 10 MB and about 6 pages.",
  },
  422: {
    title: "One resume couldn't be read",
    message:
      "It may be scanned or image-only. Nothing in this batch was saved. Remove scanned files and try again.",
  },
  502: {
    title: "The scoring service is busy",
    message: "The scoring service is busy. Nothing was saved, so try again in a minute.",
  },
};

const FALLBACK_COPY = {
  title: "Something went wrong",
  message: "Something went wrong on our side. Try again shortly.",
};

const UNREACHABLE_COPY = {
  title: "Can't reach the service",
  message: "The service can't be reached right now.",
};

/**
 * Normalises any thrown request error into
 * { status, title, message, fileName, fieldErrors }.
 *
 * `fieldErrors` is only filled for FastAPI request-validation 422s, whose
 * `detail` is a list of { loc, msg } objects rather than a string.
 * Those messages are about a form field, so forms show them inline.
 */
export function getErrorInfo(error) {
  const response = error?.response;
  if (!response) {
    return { status: null, ...UNREACHABLE_COPY, fileName: null, fieldErrors: [] };
  }

  const { status, data } = response;
  const detail = data?.detail;

  if (status === 422 && Array.isArray(detail)) {
    const fieldErrors = detail.map((item) => ({
      field: Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : null,
      message: cleanValidationMessage(item?.msg),
    }));
    return {
      status,
      title: "Check the form",
      message: fieldErrors.map((e) => e.message).join(" "),
      fileName: null,
      fieldErrors,
    };
  }

  const copy = COPY_BY_STATUS[status] || FALLBACK_COPY;
  // Batch uploads name the file that failed (backend adds `file_name`).
  const fileName = typeof data?.file_name === "string" ? data.file_name : null;
  return { status, ...copy, fileName, fieldErrors: [] };
}

/** Short message for places that only need one line of text. */
export function getErrorMessage(error) {
  return getErrorInfo(error).message;
}

function cleanValidationMessage(msg) {
  if (typeof msg !== "string" || !msg) return "This value isn't valid.";
  // Pydantic prefixes custom validator errors with "Value error, ".
  return msg.replace(/^Value error,\s*/i, "");
}
