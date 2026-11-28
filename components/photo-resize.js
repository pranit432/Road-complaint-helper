// Prepares a chosen photo in the browser: a main JPEG (at most 1280 px, quality 0.8, under 1 MB) and a thumbnail
// (at most 240 px, quality 0.7, under 40 KB). Drawing onto a canvas and re-encoding drops all EXIF data,
// including GPS. Nothing here is stored.

const MAIN = { side: 1280, quality: 0.8, bytes: 1024 * 1024 };
const THUMB = { side: 240, quality: 0.7, bytes: 40 * 1024 };
export const MAX_BYTES = MAIN.bytes;

// Errors carry the key of the line to show: photoNotImage or photoTooBig.
const fail = (code) => Object.assign(new Error(code), { code });

async function decode(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    // Older browsers: fall back to an <img>.
    const url = URL.createObjectURL(file);
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// Draws the image at the given size and re-encodes it as JPEG.
async function encode(image, { side, quality }) {
  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw fail("photoNotImage");
  return blob;
}

// Returns { base64, blob, thumbBase64 }.
export async function resizePhoto(file) {
  if (!file || !file.type.startsWith("image/")) throw fail("photoNotImage");
  const image = await decode(file);
  if (!image) throw fail("photoNotImage");
  try {
    const main = await encode(image, MAIN);
    if (main.size > MAIN.bytes) throw fail("photoTooBig");
    // A busy image can make a larger thumbnail, so lower the quality a little until it fits.
    let thumb = await encode(image, THUMB);
    for (const quality of [0.5, 0.35]) {
      if (thumb.size <= THUMB.bytes) break;
      thumb = await encode(image, { ...THUMB, quality });
    }
    if (thumb.size > THUMB.bytes) throw fail("photoTooBig");
    return { base64: toBase64(await main.arrayBuffer()), blob: main, thumbBase64: toBase64(await thumb.arrayBuffer()) };
  } finally {
    image.close?.();
  }
}
