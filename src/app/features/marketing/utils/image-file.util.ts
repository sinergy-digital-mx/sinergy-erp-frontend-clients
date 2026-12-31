import { MAX_IMAGE_BYTES } from '../config/bulk-email.config';

/** Un correo mide 600px de ancho; 1600 alcanza para pantallas finas. */
const MAX_SIDE = 1600;

/** Foto lista para subir: las del celular pesan varios MB y aquí se achican. null = no se pudo leer o sigue pesando mucho. */
export async function prepareImage(file: File): Promise<File | null> {
  if (file.type === 'image/gif') return file.size <= MAX_IMAGE_BYTES ? file : null;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_IMAGE_BYTES && /^image\/(jpeg|png)$/.test(file.type)) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  const draw = (type: string, quality?: number): Promise<Blob | null> => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (type === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  };
  // Un logo conserva su fondo transparente mientras quepa.
  let blob = file.type === 'image/png' ? await draw('image/png') : null;
  if (!blob || blob.size > MAX_IMAGE_BYTES) blob = await draw('image/jpeg', 0.86);
  bitmap.close();
  return blob && blob.size <= MAX_IMAGE_BYTES ? new File([blob], 'image', { type: blob.type }) : null;
}
