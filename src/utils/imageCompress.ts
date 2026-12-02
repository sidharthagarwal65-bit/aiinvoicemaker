export interface PreparedMediaPayload {
  dataUrl: string;
  mimeType: string;
  isPdf: boolean;
}

function extractDataUrlMimeType(dataUrl: string): string {
  const match = /^data:([^;,]+)[;,]/i.exec(dataUrl);
  return match ? match[1].toLowerCase() : '';
}

export async function compressImageDataUrl(rawDataUrl: string): Promise<PreparedMediaPayload> {
  const detectedMime = extractDataUrlMimeType(rawDataUrl);

  if (detectedMime === 'application/pdf') {
    return {
      dataUrl: rawDataUrl,
      mimeType: 'application/pdf',
      isPdf: true,
    };
  }

  const MAX_IMAGE_DIMENSION = 1600;
  const JPEG_QUALITY = 0.86;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve({
          dataUrl: rawDataUrl,
          mimeType: detectedMime.startsWith('image/') ? detectedMime : 'image/jpeg',
          isPdf: false,
        });
        return;
      }
      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(w, h));
      const targetW = Math.round(w * scale);
      const targetH = Math.round(h * scale);

      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: rawDataUrl,
            mimeType: detectedMime.startsWith('image/') ? detectedMime : 'image/jpeg',
            isPdf: false,
          });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        resolve({ dataUrl: compressed, mimeType: 'image/jpeg', isPdf: false });
      } catch {
        resolve({
          dataUrl: rawDataUrl,
          mimeType: detectedMime.startsWith('image/') ? detectedMime : 'image/jpeg',
          isPdf: false,
        });
      }
    };
    img.onerror = () => {
      resolve({
        dataUrl: rawDataUrl,
        mimeType: detectedMime.startsWith('image/') ? detectedMime : 'image/jpeg',
        isPdf: false,
      });
    };
    img.src = rawDataUrl;
  });
}
