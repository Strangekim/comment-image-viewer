import { open, realpath, stat } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { MAX_BYTES, isImagePath, resolveLocalPath, within } from './directives';

export type ImageInfo = { filename: string; width: number; height: number; modified: number };
export type ImageResult = ImageInfo | { error: string };

const HEADER_BYTES = 256 * 1024;
const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

function rasterType(header: Buffer) {
  if (header.length >= 33 && header.subarray(0, 16).equals(pngHeader)) { return 'png'; }
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) { return 'jpg'; }
  if (header.length >= 13 && /^GIF8[79]a/.test(header.toString('latin1', 0, 6))) { return 'gif'; }
  if (header.length >= 25 && header.toString('latin1', 0, 4) === 'RIFF' &&
    /^WEBPVP8[ LX]$/.test(header.toString('latin1', 8, 16))) { return 'webp'; }
}

export function inspectRaster(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_BYTES) { return; }
  const header = Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, HEADER_BYTES));
  const suffix = rasterType(header);
  if (!suffix) { return; }
  try {
    const { width, height, type, orientation = 1 } = imageSize(header);
    if (type === suffix && width > 0 && height > 0 && width * height <= 32_000_000) {
      if (type === 'jpg' && orientation >= 5 && orientation <= 8) {
        return { width: height, height: width, suffix };
      }
      return { width, height, suffix };
    }
  } catch {
    return;
  }
}

export async function inspectImage(root: string, source: string, reference: string): Promise<ImageResult> {
  const target = resolveLocalPath(source, reference);
  const outside = { error: 'Choose a relative image path inside the workspace.' };
  if (!target || !within(root, target)) { return outside; }

  try {
    const [base, filename] = await Promise.all([realpath(root), realpath(target)]);
    if (!within(base, filename) || !isImagePath(filename)) { return outside; }
    const info = await stat(filename);
    if (!info.isFile() || info.size === 0) { return { error: 'Expected a non-empty image file.' }; }
    if (info.size > MAX_BYTES) { return { error: 'Image is larger than 5 MiB.' }; }

    const file = await open(filename, 'r');
    try {
      const buffer = Buffer.alloc(Math.min(info.size, HEADER_BYTES));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      const image = inspectRaster(buffer.subarray(0, bytesRead));
      if (!image) { return { error: 'Cannot preview this image. Check the format and dimensions.' }; }
      return { filename, width: image.width, height: image.height, modified: info.mtimeMs };
    } finally {
      await file.close();
    }
  } catch {
    return { error: 'Image not found or not readable.' };
  }
}
