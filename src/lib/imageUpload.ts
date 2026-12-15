export const MAX_PRODUCT_IMAGE_CHARS = 115000;

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Format gambar tidak dapat dibaca.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File yang dipilih bukan gambar yang valid.'));
    img.src = src;
  });
}

function encodeCanvasToJpegUnderLimit(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  sourceWidth: number,
  sourceHeight: number,
  maxChars: number
): string {
  const dimCandidates = [480, 380, 300, 240];
  const qualityCandidates = [0.8, 0.68, 0.56, 0.44];

  for (const maxDim of dimCandidates) {
    const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    draw(ctx, width, height);

    for (const quality of qualityCandidates) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }
    }
  }

  throw new Error('Ukuran foto terlalu besar. Coba ambil ulang atau pilih foto yang lebih ringan.');
}

export async function compressImageFileToDataUrl(
  file: File,
  maxChars = MAX_PRODUCT_IMAGE_CHARS
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Silakan pilih file gambar (JPG, PNG, atau WebP).');
  }
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new Error('Dimensi gambar tidak valid.');
  }
  return encodeCanvasToJpegUnderLimit(
    (ctx, targetW, targetH) => ctx.drawImage(img, 0, 0, targetW, targetH),
    w,
    h,
    maxChars
  );
}

export function captureVideoFrameToDataUrl(
  video: HTMLVideoElement,
  maxChars = MAX_PRODUCT_IMAGE_CHARS
): string {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) {
    throw new Error('Kamera belum siap. Tunggu sebentar lalu coba jepret lagi.');
  }
  return encodeCanvasToJpegUnderLimit(
    (ctx, targetW, targetH) => ctx.drawImage(video, 0, 0, targetW, targetH),
    w,
    h,
    maxChars
  );
}
