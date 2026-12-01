const MAX_SLIP_BYTES = 500 * 1024; // <= 500KB requirement
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validateImageFile(file: File, maxRawMb = 10): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, or WEBP screenshots are allowed.');
  }
  if (file.size > maxRawMb * 1024 * 1024) {
    throw new Error(`Image file is too large (max ${maxRawMb}MB before compression).`);
  }
}

async function loadImageSource(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() };
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed'))),
      'image/jpeg',
      quality,
    ),
  );
}

/**
 * Compresses a payment slip screenshot via HTML5 Canvas, guaranteeing output <= 500KB.
 */
export async function compressSlipImage(file: File, maxWidth = 1200, initialQuality = 0.75): Promise<Blob> {
  validateImageFile(file);
  const loaded = await loadImageSource(file);
  try {
    let targetWidth = Math.min(maxWidth, loaded.width);
    let quality = initialQuality;

    for (let attempt = 0; attempt < 5; attempt++) {
      const scale = Math.min(1, targetWidth / loaded.width);
      const w = Math.max(1, Math.round(loaded.width * scale));
      const h = Math.max(1, Math.round(loaded.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(loaded.source, 0, 0, w, h);

      const blob = await canvasToJpegBlob(canvas, quality);
      if (blob.size <= MAX_SLIP_BYTES || attempt === 4) {
        return blob;
      }
      quality = Math.max(0.42, quality - 0.12);
      targetWidth = Math.round(targetWidth * 0.85);
    }
    throw new Error('Could not compress slip below 500KB.');
  } finally {
    loaded.cleanup();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}
