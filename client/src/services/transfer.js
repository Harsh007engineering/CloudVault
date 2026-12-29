import api from './api';
import axios from 'axios';
export async function transfer(file, { name, folderId, mode, signal, progress }) {
  // Let initiation finish even on cancel so we can release its reservation.
  const {
    data: { uploadId, url, mimeType },
  } = await api.post('/files/uploads', { name, folderId, mode, type: file.type, size: file.size });
  const path = '/files/uploads/' + uploadId;
  try {
    signal.throwIfAborted();
    const local = url.startsWith('/api/');
    await axios.put(url, file, {
      signal,
      withCredentials: local,
      headers: { 'Content-Type': mimeType, ...(local ? { 'X-Requested-With': 'CloudVault' } : {}) },
      onUploadProgress: (e) => progress(Math.min(99, Math.round((e.loaded / file.size) * 100))),
    });
    signal.throwIfAborted();
    progress(100);
    return (await api.post(path + '/complete')).data;
  } catch (error) {
    await api.delete(path).catch(() => {}); // server also expires abandoned reservations
    throw error;
  }
}
