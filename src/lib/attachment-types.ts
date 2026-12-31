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

// Some browsers leave the MIME type blank for local Office files.
export function normalizeAttachmentFile(file: File): File {
  if (attachmentTypes.includes(file.type)) return file;
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !Object.prototype.hasOwnProperty.call(officeTypes, extension)) return file;
  const mime = officeTypes[extension as keyof typeof officeTypes];
  return new File([file], file.name, { type: mime, lastModified: file.lastModified });
}
