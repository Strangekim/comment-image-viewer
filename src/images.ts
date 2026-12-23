import { open, realpath, stat } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { MAX_BYTES, isImagePath, resolveLocalPath, within } from './directives';

export type ImageInfo = { filename: string; width: number; height: number; modified: number };
export type ImageResult = ImageInfo | { error: string };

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
      const buffer = Buffer.alloc(Math.min(info.size, 256 * 1024));
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      const data = buffer.subarray(0, bytesRead);
      if (![0x89, 0xff, 0x47, 0x52].includes(data[0])) { throw new Error(); }
      const { width, height, type } = imageSize(data);
      if (!type || !['png', 'jpg', 'gif', 'webp'].includes(type) ||
        !(width > 0 && height > 0) || width * height > 32_000_000) {
        throw new Error();
      }
      return { filename, width, height, modified: info.mtimeMs };
    } catch {
      return { error: 'Cannot preview this image. Check the format and dimensions.' };
    } finally {
      await file.close();
    }
  } catch {
    return { error: 'Image not found or not readable.' };
  }
}
