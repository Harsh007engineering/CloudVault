import { Zip, ZipPassThrough, strToU8 } from 'fflate';
import { getFileDownloadUrl } from './api';
export function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Direct cross-origin requests use no CloudVault cookie. B2 has no documented
// response-content-disposition override, so apply the original name locally.
export async function saveDownload(url, name, size) {
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
  });
  if (!res.ok) throw Error('Download failed. Please retry.');
  const blob = await res.blob();
  if (blob.size !== size) throw Error('Incomplete download. Please retry.');
  save(blob.slice(0, blob.size, 'application/octet-stream'), name);
}
export async function archive(files, manifest) {
  const parts = [];
  const zip = new Zip((error, data) => {
    if (error) throw error;
    parts.push(data);
  });
  if (manifest) {
    const entry = new ZipPassThrough('manifest.json');
    zip.add(entry);
    entry.push(strToU8(JSON.stringify(manifest, null, 2)), true);
  }
  for (const file of files) {
    const url = getFileDownloadUrl(file._id) + (manifest ? '?export=true' : '');
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw Error('Could not download ' + file.originalName);
    const safe = file.originalName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
    const entry = new ZipPassThrough('files/' + file._id + '-' + safe);
    zip.add(entry);
    const reader = res.body.getReader();
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      entry.push(value);
    }
    if (size !== file.size) throw Error('Incomplete download. Please retry.');
    entry.push(new Uint8Array(), true);
  }
  zip.end();
  save(new Blob(parts, { type: 'application/zip' }), 'CloudVault.zip');
}
