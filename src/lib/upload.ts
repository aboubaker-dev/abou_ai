/** Sends a video to the site's server, which stores it with Gemini. Returns the file's address. */
export function uploadVideo(file: File, progress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files');
    xhr.setRequestHeader('content-type', file.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) progress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => reject(new Error('The upload was interrupted.'));
    xhr.onload = () => {
      let body: { uri?: string; error?: { message?: string } } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON: reported below */ }
      if (xhr.status === 200 && body.uri) resolve(body.uri);
      else reject(new Error(body.error?.message ?? `Upload failed (${xhr.status}).`));
    };
    progress(0);
    xhr.send(file);
  });
}
