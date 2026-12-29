/**
 * HEIC/HEIF decoding, shared by image/heic-to-jpg and pdf/jpg-to-pdf.
 *
 * The decoder (libheif compiled to WebAssembly, ~3 MB) is imported only when a HEIC file
 * actually needs decoding, so no other page pays for it.
 */
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'];

/** Detect HEIC by content. File.type is empty for .heic on Windows and most Android browsers. */
export async function isHeicFile(file) {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const text = String.fromCharCode(...head);
  if (text.slice(4, 8) !== 'ftyp') return false;
  // AVIF shares the container and may list mif1 as a compatible brand.
  if (/avi[fs]/.test(text.slice(8))) return false;
  return HEIC_BRANDS.some((brand) => text.slice(8).includes(brand));
}

/** Decode a HEIC file to a JPEG, PNG or WebP blob, with its rotation already applied. */
export async function convertHeic(file, type = 'image/jpeg', quality = 0.92) {
  const { heicTo } = await import('heic-to');
  const blob = await heicTo({ blob: file, type, quality });
  if (!blob?.size) throw new Error('the photo could not be decoded');
  return blob;
}
