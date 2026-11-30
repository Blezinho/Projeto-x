import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface ExtractedEbookMetadata {
  pageCount?: number;
  coverBlob?: Blob;
  coverDataUrl?: string;
}

export function extractTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.(pdf|epub)$/i, '');
  return withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

async function canvasToJpegResult(
  canvas: HTMLCanvasElement,
  initialQuality = 0.84
): Promise<{ blob: Blob; dataUrl: string }> {
  let quality = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 270000 && quality > 0.35) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Falha ao gerar imagem da capa.'));
      },
      'image/jpeg',
      quality
    );
  });
  return { blob, dataUrl };
}

export async function renderTypographicCover(
  title: string
): Promise<{ coverBlob: Blob; coverDataUrl: string }> {
  const w = 480;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível.');
  }

  // Fundo limpo estilo Pagefy
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#006C98');
  grad.addColorStop(1, '#0F2537');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Detalhe lateral suave
  ctx.fillStyle = 'rgba(37, 167, 224, 0.22)';
  ctx.fillRect(0, 0, 24, h);

  ctx.fillStyle = '#E6F5FC';
  ctx.font = 'bold 16px Inter, sans-serif';
  ctx.fillText('PAGEFY MOÇAMBIQUE', 52, 86);

  // Título centrado em linhas
  const words = (title.trim() || 'E-book Pagefy').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  ctx.font = 'bold 34px Inter, sans-serif';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 104 && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  ctx.fillStyle = '#FFFFFF';
  let y = 260;
  for (const l of lines.slice(0, 6)) {
    ctx.fillText(l, 52, y);
    y += 46;
  }

  ctx.fillStyle = '#9EDCF5';
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('Edição Digital', 52, h - 72);

  const { blob, dataUrl } = await canvasToJpegResult(canvas, 0.85);
  return { coverBlob: blob, coverDataUrl: dataUrl };
}

export async function analyzePdfFile(
  file: File
): Promise<ExtractedEbookMetadata> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages || undefined;

    try {
      const page = await pdf.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetW = 480;
      const targetH = 720;

      // Renderiza a primeira página com boa nitidez e enquadra num cartão 2:3 (480x720)
      const renderScale = Math.max(
        targetW / baseViewport.width,
        targetH / baseViewport.height
      );
      const viewport = page.getViewport({ scale: renderScale });

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = Math.max(1, Math.floor(viewport.width));
      tempCanvas.height = Math.max(1, Math.floor(viewport.height));
      const tempCtx = tempCanvas.getContext('2d');
      if (!tempCtx) {
        return { pageCount };
      }

      tempCtx.fillStyle = '#FFFFFF';
      tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);

      await page.render({
        canvasContext: tempCtx,
        viewport,
        canvas: tempCanvas,
      }).promise;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        return { pageCount };
      }

      outCtx.fillStyle = '#FFFFFF';
      outCtx.fillRect(0, 0, targetW, targetH);

      const scaleContain = Math.min(
        targetW / tempCanvas.width,
        targetH / tempCanvas.height
      );
      const ratioDiff = Math.abs(
        tempCanvas.width / tempCanvas.height - targetW / targetH
      );

      if (ratioDiff < 0.25) {
        // Proporção próxima de 2:3: preenche todo o cartão sem margens
        const scaleCover = Math.max(
          targetW / tempCanvas.width,
          targetH / tempCanvas.height
        );
        const dw = tempCanvas.width * scaleCover;
        const dh = tempCanvas.height * scaleCover;
        outCtx.drawImage(
          tempCanvas,
          (targetW - dw) / 2,
          (targetH - dh) / 2,
          dw,
          dh
        );
      } else {
        // Proporção diferente (ex.: A4 ou paisagem): ajusta mantendo todo o conteúdo visível
        const dw = tempCanvas.width * scaleContain;
        const dh = tempCanvas.height * scaleContain;
        outCtx.drawImage(
          tempCanvas,
          (targetW - dw) / 2,
          (targetH - dh) / 2,
          dw,
          dh
        );
      }

      const { blob, dataUrl } = await canvasToJpegResult(outCanvas, 0.82);
      return {
        pageCount,
        coverBlob: blob,
        coverDataUrl: dataUrl,
      };
    } catch {
      return { pageCount };
    }
  } finally {
    await loadingTask.destroy();
  }
}

export async function analyzeEpubFile(
  file: File,
  fallbackTitle: string
): Promise<ExtractedEbookMetadata> {
  try {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    let opfPath = '';
    const containerXml = await zip.file('META-INF/container.xml')?.async('text');
    if (containerXml) {
      const match = containerXml.match(/full-path=["']([^"']+)["']/i);
      if (match?.[1]) opfPath = match[1];
    }

    let opfText = '';
    if (opfPath && zip.file(opfPath)) {
      opfText = (await zip.file(opfPath)?.async('text')) || '';
    } else {
      const opfKey = Object.keys(zip.files).find((k) =>
        k.toLowerCase().endsWith('.opf')
      );
      if (opfKey) {
        opfPath = opfKey;
        opfText = (await zip.file(opfKey)?.async('text')) || '';
      }
    }

    // Estima capítulos / páginas a partir do spine ou ficheiros xhtml
    let pageCount: number | undefined;
    if (opfText) {
      const spineMatches = opfText.match(/<itemref\b/gi);
      if (spineMatches && spineMatches.length > 0) {
        pageCount = spineMatches.length;
      }
    }
    if (!pageCount) {
      const xhtmlCount = Object.keys(zip.files).filter(
        (k) =>
          !zip.files[k].dir &&
          /\.(xhtml|html|htm)$/i.test(k) &&
          !/nav\.xhtml$/i.test(k)
      ).length;
      if (xhtmlCount > 0) pageCount = xhtmlCount;
    }

    // Tenta extrair imagem de capa declarada no EPUB
    if (opfText) {
      const coverItemMatch =
        opfText.match(
          /<item[^>]*properties=["'][^"']*cover-image[^"']*["'][^>]*href=["']([^"']+)["']/i
        ) ||
        opfText.match(
          /<item[^>]*href=["']([^"']+)["'][^>]*properties=["'][^"']*cover-image[^"']*["']/i
        ) ||
        opfText.match(
          /<item[^>]*id=["'][^"']*cover[^"']*["'][^>]*media-type=["']image\/(jpeg|png|webp)["'][^>]*href=["']([^"']+)["']/i
        );

      const rawHref = coverItemMatch?.[2] || coverItemMatch?.[1];
      if (rawHref) {
        const baseDir = opfPath.includes('/')
          ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1)
          : '';
        const candidatePath = decodeURIComponent(
          `${baseDir}${rawHref.replace(/^\/+/, '')}`
        );
        const imgEntry =
          zip.file(candidatePath) ||
          zip.file(rawHref) ||
          Object.values(zip.files).find(
            (f) => !f.dir && f.name.toLowerCase().endsWith(rawHref.toLowerCase())
          );

        if (imgEntry) {
          const imgBlob = await imgEntry.async('blob');
          const imgUrl = URL.createObjectURL(imgBlob);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Capa EPUB inválida'));
              el.src = imgUrl;
            });
            const out = document.createElement('canvas');
            out.width = 480;
            out.height = 720;
            const ctx = out.getContext('2d');
            if (ctx) {
              const scale = Math.max(480 / img.width, 720 / img.height);
              const dw = img.width * scale;
              const dh = img.height * scale;
              ctx.drawImage(img, (480 - dw) / 2, (720 - dh) / 2, dw, dh);
              const { blob, dataUrl } = await canvasToJpegResult(out, 0.82);
              return { pageCount, coverBlob: blob, coverDataUrl: dataUrl };
            }
          } finally {
            URL.revokeObjectURL(imgUrl);
          }
        }
      }
    }

    const fallback = await renderTypographicCover(fallbackTitle);
    return { pageCount, ...fallback };
  } catch {
    const fallback = await renderTypographicCover(fallbackTitle);
    return { ...fallback };
  }
}
