/**
 * A photo file as a small JPEG data URL, ready to keep in a trip's memory.
 * Moved out of PastTripForm (K1 trip overview phase 4) so the trip's Foto's
 * tab can read photos without loading the whole past trip form.
 */
const MAX_PHOTO_EDGE = 1000;
const PHOTO_QUALITY = 0.72;

// Downscale in the browser: a phone photo is 4 MB of pixels nobody needs in a
// 320px card, and the memory has to survive being stored.
export function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
