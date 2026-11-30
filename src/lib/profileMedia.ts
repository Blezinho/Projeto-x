export interface CoverPreset {
  id: string;
  token: string;
  className: string;
  previewStyle: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'ocean',
    token: 'preset:ocean',
    className: 'bg-[#0B4F6C]',
    previewStyle: 'linear-gradient(135deg, #005676 0%, #0B749B 65%, #1A94C4 100%)',
  },
  {
    id: 'slate',
    token: 'preset:slate',
    className: 'bg-[#152635]',
    previewStyle: 'linear-gradient(135deg, #0F1C28 0%, #1C3144 65%, #2D4A63 100%)',
  },
  {
    id: 'forest',
    token: 'preset:forest',
    className: 'bg-[#1B4332]',
    previewStyle: 'linear-gradient(135deg, #143326 0%, #215740 65%, #2E7456 100%)',
  },
  {
    id: 'terracotta',
    token: 'preset:terracotta',
    className: 'bg-[#6E3B2B]',
    previewStyle: 'linear-gradient(135deg, #542B1E 0%, #7B4331 65%, #9B5A43 100%)',
  },
];

export function resolveCoverPreset(coverPhotoUrl?: string): CoverPreset | null {
  if (!coverPhotoUrl || !coverPhotoUrl.startsWith('preset:')) return null;
  return COVER_PRESETS.find((p) => p.token === coverPhotoUrl) || null;
}

async function loadImageElement(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Falha ao carregar imagem'));
      img.src = objectUrl;
    });
    return img;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressCoverImage(file: File): Promise<string> {
  const img = await loadImageElement(file);
  const targetW = 1200;
  const targetH = 400;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');

  // Corta centrando (object-cover) para garantir proporção editorial limpa
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  if (dataUrl.length > 210_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.6);
  }
  if (dataUrl.length > 240_000) {
    throw new Error('Imagem demasiado pesada após compressão');
  }
  return dataUrl;
}

export async function compressAvatarImage(file: File): Promise<string> {
  const img = await loadImageElement(file);
  const size = 256;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');

  const minSide = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - minSide) / 2;
  const sy = (img.naturalHeight - minSide) / 2;

  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  if (dataUrl.length > 120_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.62);
  }
  if (dataUrl.length > 145_000) {
    throw new Error('Imagem demasiado pesada após compressão');
  }
  return dataUrl;
}
