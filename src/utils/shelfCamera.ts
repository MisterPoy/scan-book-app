/**
 * Appareil photo intégré de l'import d'étagère : flux en haute résolution,
 * vraie photo du capteur quand le navigateur le permet (ImageCapture, Chrome
 * Android), sinon image du flux vidéo, et flash (torche) quand il existe.
 */

/** Sous-ensemble de l'API ImageCapture, absente des types DOM standard. */
interface ImageCaptureLike {
  getPhotoCapabilities(): Promise<{
    imageWidth?: { max?: number };
    imageHeight?: { max?: number };
  }>;
  takePhoto(settings?: { imageWidth?: number; imageHeight?: number }): Promise<Blob>;
}

type ImageCaptureConstructor = new (track: MediaStreamTrack) => ImageCaptureLike;

type ExtendedCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
};

export type ShelfCaptureMode = "photo" | "video";

const PHOTO_TIMEOUT_MS = 8000;

function imageCaptureConstructor(): ImageCaptureConstructor | undefined {
  const candidate = (globalThis as { ImageCapture?: ImageCaptureConstructor }).ImageCapture;
  return typeof candidate === "function" ? candidate : undefined;
}

/** Mode de capture disponible : vraie photo du capteur ou image du flux vidéo. */
export function shelfCaptureMode(): ShelfCaptureMode {
  return imageCaptureConstructor() ? "photo" : "video";
}

/**
 * Ouvre la caméra arrière à la plus haute résolution que le téléphone accepte.
 * Les valeurs « ideal » laissent le navigateur choisir la plus proche.
 */
export async function openShelfCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("La caméra intégrée n'est pas prise en charge par ce navigateur.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 4096 },
      height: { ideal: 3072 },
    },
  });
  const track = stream.getVideoTracks()[0];
  const capabilities = readCapabilities(track);
  if (track && capabilities?.focusMode?.includes("continuous")) {
    // Mise au point automatique continue quand le téléphone la propose.
    await track
      .applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] })
      .catch(() => undefined);
  }
  return stream;
}

function readCapabilities(track: MediaStreamTrack | undefined): ExtendedCapabilities | undefined {
  if (!track || typeof track.getCapabilities !== "function") return undefined;
  try {
    return track.getCapabilities() as ExtendedCapabilities;
  } catch {
    return undefined;
  }
}

export function supportsTorch(track: MediaStreamTrack | undefined): boolean {
  return readCapabilities(track)?.torch === true;
}

export async function setTorch(track: MediaStreamTrack | undefined, enabled: boolean): Promise<boolean> {
  if (!track || !supportsTorch(track)) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: enabled } as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => reject(new Error("timeout")), milliseconds);
    promise.then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        globalThis.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function shotName(): string {
  return `etagere-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`;
}

function captureVideoFrame(video: HTMLVideoElement): Promise<File> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (width < 1 || height < 1) {
    return Promise.reject(new Error("La caméra n'est pas encore prête. Patientez un instant."));
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return Promise.reject(new Error("La capture photo n'est pas disponible sur ce navigateur."));
  }
  context.drawImage(video, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("La photo n'a pas pu être créée. Réessayez."));
          return;
        }
        resolve(new File([blob], shotName(), { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.95,
    );
  });
}

/**
 * Prend la photo. Essaie d'abord une vraie photo à la résolution maximale du
 * capteur ; en cas d'échec ou de lenteur, reprend l'image du flux vidéo.
 */
export async function captureShelfShot(
  video: HTMLVideoElement,
  track: MediaStreamTrack | undefined,
): Promise<{ file: File; mode: ShelfCaptureMode }> {
  const ImageCapture = imageCaptureConstructor();
  if (ImageCapture && track && track.readyState === "live") {
    try {
      const capture = new ImageCapture(track);
      const capabilities = await withTimeout(capture.getPhotoCapabilities(), PHOTO_TIMEOUT_MS).catch(() => undefined);
      const settings =
        capabilities?.imageWidth?.max && capabilities.imageHeight?.max
          ? { imageWidth: capabilities.imageWidth.max, imageHeight: capabilities.imageHeight.max }
          : undefined;
      const blob = await withTimeout(capture.takePhoto(settings), PHOTO_TIMEOUT_MS);
      if (blob.size > 0) {
        return { file: new File([blob], shotName(), { type: blob.type || "image/jpeg" }), mode: "photo" };
      }
    } catch {
      // Certains téléphones refusent takePhoto : on garde l'image du flux.
    }
  }
  return { file: await captureVideoFrame(video), mode: "video" };
}
