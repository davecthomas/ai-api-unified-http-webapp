// Reading a picked file into what the gateway takes: base64 with a MIME type.

import type { FileData } from "@/endpoints/types";

const MIME: Record<string, string> = {
  md: "text/markdown",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
  xml: "application/xml",
  pdf: "application/pdf",
};

// Browsers leave the type empty for some text files, and the gateway needs one.
export function mimeOf(file: File): string {
  return file.type || MIME[file.name.toLowerCase().split(".").pop() || ""] || "application/octet-stream";
}

export function readFile(file: File): Promise<FileData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ mime_type: mimeOf(file), data: String(reader.result).split(",", 2)[1] ?? "", filename: file.name, size: file.size });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const readFiles = (files: FileList | null) => Promise.all([...(files || [])].map(readFile));
