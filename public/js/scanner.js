// Reads a book's ISBN from the barcode on its back cover, with the camera.
// The barcode is an EAN-13 that starts with 978 or 979: that is the ISBN-13.
// It uses the browser's own reader (BarcodeDetector, e.g. Chrome on Android)
// and falls back to ZXing (public/vendor/zxing) where there is none.

const SCAN_INTERVAL_MS = 120;
const MAX_FRAME_SIDE = 960; // frames are shrunk to this for ZXing: faster, still sharp enough

/** The ISBN-13 a barcode holds, or null if it is not a book's (or misread). */
export function isbnFromBarcode(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  if (!/^97[89]\d{10}$/.test(digits)) return null;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(digits[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(digits[12]) ? digits : null;
}

/** Whether this page can use a camera at all (it needs HTTPS or localhost). */
export function canScan() {
  return Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia);
}

/**
 * Shows the camera in `video` until a book's barcode is read, and returns its
 * ISBN-13. Stops the camera when done, on error, or when `signal` aborts.
 */
export async function scanIsbn(video, { signal } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  try {
    signal?.throwIfAborted();
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    const detect = await createDetector();
    signal?.throwIfAborted();
    return await new Promise((resolve, reject) => {
      let timer;
      const finish = (settle, value) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        settle(value);
      };
      const onAbort = () => finish(reject, signal.reason);
      signal?.addEventListener('abort', onAbort, { once: true });
      const tick = async () => {
        try {
          const codes = video.readyState >= 2 && video.videoWidth ? await detect(video) : [];
          if (signal?.aborted) return;
          const isbn = codes.map(isbnFromBarcode).find(Boolean);
          if (isbn) return finish(resolve, isbn);
          timer = setTimeout(tick, SCAN_INTERVAL_MS);
        } catch (err) {
          finish(reject, err);
        }
      };
      tick();
    });
  } finally {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  }
}

/** Returns a function that reads the barcodes in the current video frame. */
async function createDetector() {
  if ('BarcodeDetector' in window) {
    try {
      if ((await window.BarcodeDetector.getSupportedFormats()).includes('ean_13')) {
        const detector = new window.BarcodeDetector({ formats: ['ean_13'] });
        return async (video) => (await detector.detect(video)).map((code) => code.rawValue);
      }
    } catch {
      // Present but not working (e.g. no barcode service on the device): use ZXing.
    }
  }

  const ZXing = await loadZxing();
  const reader = new ZXing.MultiFormatReader();
  reader.setHints(new Map([
    [ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13]],
    [ZXing.DecodeHintType.TRY_HARDER, true],
  ]));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return (video) => {
    const scale = Math.min(1, MAX_FRAME_SIDE / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(canvas)));
    try {
      return [reader.decodeWithState(bitmap).getText()];
    } catch (err) {
      // ZXing throws when a frame has no readable barcode; a coding error is real.
      if (err instanceof TypeError || err instanceof ReferenceError) throw err;
      return [];
    }
  };
}

let zxing = null;
function loadZxing() {
  zxing ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../vendor/zxing/zxing.min.js', import.meta.url).href;
    script.onload = () => resolve(window.ZXing);
    script.onerror = () => {
      zxing = null;
      script.remove();
      reject(new Error('The barcode reader could not be loaded.'));
    };
    document.head.append(script);
  });
  return zxing;
}
