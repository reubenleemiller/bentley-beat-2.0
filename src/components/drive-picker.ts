import { attachmentTypes, officeTypes } from '@/lib/attachment-types';

// Google Picker and Google Identity Services are loaded only when requested.
type DriveFile = { id: string; name: string; mimeType: string; webViewLink?: string; size?: string; capabilities?: { canDownload?: boolean } };
type PickerWindow = Window & { gapi?: any; google?: any };
const scripts = new Map<string, Promise<void>>();

function loadScript(url: string) {
  let promise = scripts.get(url);
  if (!promise) {
    promise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => resolve();
      script.onerror = () => { script.remove(); scripts.delete(url); reject(new Error('Could not load Google Drive.')); };
      document.head.appendChild(script);
    });
    scripts.set(url, promise);
  }
  return promise;
}

export const driveConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && process.env.NEXT_PUBLIC_GOOGLE_API_KEY && process.env.NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER);

export async function pickDriveFiles(onPickerVisible?: () => void): Promise<{ files: DriveFile[]; token: string } | null> {
  if (!driveConfigured) throw new Error('Google Drive is not configured for this site.');
  const win = window as PickerWindow;
  // Keep the button's loading animation visible before opening Google.
  await Promise.all([
    loadScript('https://apis.google.com/js/api.js'),
    loadScript('https://accounts.google.com/gsi/client'),
    new Promise<void>(resolve => window.setTimeout(resolve, 1000))
  ]);
  await new Promise<void>((resolve, reject) => win.gapi.load('picker', { callback: resolve, onerror: () => reject(new Error('Could not open Google Picker.')) }));
  const token = await new Promise<string>((resolve, reject) => {
    const client = win.google.accounts.oauth2.initTokenClient({
      client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (response: { access_token?: string; error?: string }) => response.access_token ? resolve(response.access_token) : reject(new Error('Google Drive connection was cancelled.')),
      error_callback: () => reject(new Error('Google Drive connection was cancelled.'))
    });
    client.requestAccessToken();
  });
  const picker = win.google.picker;
  const ids = await new Promise<string[] | null>((resolve) => {
    const view = new picker.DocsView().setMode(picker.DocsViewMode.LIST);
    const instance = new picker.PickerBuilder().addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token).setDeveloperKey(process.env.NEXT_PUBLIC_GOOGLE_API_KEY)
      .setAppId(process.env.NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER)
      .setOrigin(window.location.origin)
      .setCallback((data: any) => {
        if (data.action === picker.Action.PICKED) { instance.setVisible(false); resolve(data.docs.map((doc: { id: string }) => doc.id)); }
        else if (data.action === picker.Action.CANCEL) { instance.setVisible(false); resolve(null); }
      }).build();
    instance.setVisible(true);
    onPickerVisible?.();
  });
  if (!ids) return null;
  const files = await Promise.all(ids.map(async id => {
    const response = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=id,name,mimeType,webViewLink,size,capabilities(canDownload)&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
    if (!response.ok) throw new Error('Could not read a selected Drive file.');
    return await response.json() as DriveFile;
  }));
  return { files, token };
}

export type GoogleExportFormat = 'office' | 'pdf';

export async function driveFileToAttachment(file: DriveFile, token: string, format: GoogleExportFormat = 'office'): Promise<File | null> {
  const exports: Record<string, { mime: string; extension: string }> = {
    'application/vnd.google-apps.document': { mime: officeTypes.docx, extension: 'docx' },
    'application/vnd.google-apps.spreadsheet': { mime: officeTypes.xlsx, extension: 'xlsx' },
    'application/vnd.google-apps.presentation': { mime: officeTypes.pptx, extension: 'pptx' }
  };
  const officeExport = exports[file.mimeType];
  const exportType = officeExport && (format === 'pdf' ? { mime: 'application/pdf', extension: 'pdf' } : officeExport);
  if (file.capabilities?.canDownload === false || (Number(file.size) > 15 * 1024 * 1024) || (!exportType && !attachmentTypes.includes(file.mimeType))) return null;
  const base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id);
  const response = await fetch(exportType ? base + '/export?mimeType=' + encodeURIComponent(exportType.mime) : base + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
  if (!response.ok) return null;
  const blob = await response.blob();
  if (blob.size > 15 * 1024 * 1024 || !blob.size) return null;
  const suffix = exportType && '.' + exportType.extension;
  const name = suffix && !file.name.toLowerCase().endsWith(suffix) ? file.name + suffix : file.name;
  return new File([blob], name, { type: exportType?.mime || file.mimeType });
}

export type { DriveFile };
