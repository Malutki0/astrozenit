/*
 * Wczytanie obrazu z listy adresów, po kolei, do pierwszego, który się uda.
 *
 * Tekstury leżą w dwóch formatach: WebP, mniejszy, pobierany w pierwszej kolejności,
 * i JPEG jako zapas. Zapas jest na wypadek przeglądarki bez WebP albo serwera, który
 * poda plik z błędem. Wtedy zamiast pustej warstwy dostajemy ten sam obraz, tylko większy.
 */
export function loadImage(urls: string[]): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const tryAt = (index: number) => {
      if (index >= urls.length) {
        resolve(null);
        return;
      }
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => tryAt(index + 1);
      image.src = urls[index];
    };
    tryAt(0);
  });
}
