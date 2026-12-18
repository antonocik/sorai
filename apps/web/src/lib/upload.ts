'use client';

import { api } from './api';

export const uploadFileWithProgress = async (
  file: File,
  onProgress: (percent: number) => void,
) => {
  const kind = file.type.startsWith('video')
    ? ('VIDEO' as const)
    : file.type.startsWith('audio')
      ? ('AUDIO' as const)
      : ('IMAGE' as const);

  const ticket = await api.createUpload({
    filename: file.name,
    mimeType: file.type,
    kind,
    sizeBytes: file.size,
  });

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', ticket.uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload gagal (${xhr.status})`));
    xhr.onerror = () => reject(new Error('Upload gagal: koneksi terputus'));
    xhr.send(file);
  });

  return api.completeUpload(ticket.media.id);
};

export const fileKindOf = (file: File) =>
  file.type.startsWith('video') ? 'VIDEO' : file.type.startsWith('audio') ? 'AUDIO' : 'IMAGE';
