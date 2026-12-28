export async function compressProductImage(
  file: File,
  maxSize = 320,
  quality = 0.72,
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please select an image file.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image file.'));
      el.src = url;
    });

    const maxDim = Math.max(img.naturalWidth, img.naturalHeight, 1);
    const scale = maxDim > maxSize ? maxSize / maxDim : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas is unavailable.');
    }
    // White fill prevents black backgrounds when converting transparent PNGs to JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
