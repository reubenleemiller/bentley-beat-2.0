export const officeTypes = {
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
} as const;

export const attachmentTypes: readonly string[] = [
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf', ...Object.values(officeTypes)
];

// Browsers can leave the MIME type blank or generic for local files.
export function normalizeAttachmentFile(file: File): File {
  if (attachmentTypes.includes(file.type)) return file;
  if (file.type && !['application/octet-stream', 'application/x-pdf', 'application/acrobat', 'application/vnd.pdf'].includes(file.type)) return file;
  const extension = file.name.split('.').pop()?.toLowerCase();
  const byExtension: Record<string, string> = {
    ...officeTypes,
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
  };
  const mime = extension && Object.prototype.hasOwnProperty.call(byExtension, extension)
    ? byExtension[extension] : undefined;
  if (!mime) return file;
  return new File([file], file.name, { type: mime, lastModified: file.lastModified });
}
