export function readCompressedImage(file: File, maxWidth = 760): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const tryEncode = (targetWidth: number, quality: number): string => {
          const scale = Math.min(1, targetWidth / Math.max(1, img.width), 1280 / Math.max(1, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas context unavailable');
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', quality);
        };

        try {
          const attempts: Array<[number, number]> = [
            [maxWidth, 0.75],
            [maxWidth, 0.58],
            [Math.min(maxWidth, 560), 0.5],
            [Math.min(maxWidth, 420), 0.42],
          ];
          let result = '';
          for (const [w, q] of attempts) {
            result = tryEncode(w, q);
            if (result.length <= 380000) {
              resolve(result);
              return;
            }
          }
          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to process image'));
        }
      };
      img.src = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function modeToBannerId(mode: string): string {
  return mode.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function makeRefCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'AG';
  for (let i = 0; i < 5; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function formatFirestoreTime(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
