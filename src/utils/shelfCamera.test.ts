import { afterEach, describe, expect, it, vi } from "vitest";
import { captureShelfShot, setTorch, shelfCaptureMode, supportsTorch } from "./shelfCamera";

function fakeTrack(capabilities: Record<string, unknown>, applyConstraints = vi.fn(async () => undefined)) {
  return {
    readyState: "live",
    getCapabilities: () => capabilities,
    applyConstraints,
  } as unknown as MediaStreamTrack;
}

function fakeVideo(): HTMLVideoElement {
  return { videoWidth: 1920, videoHeight: 1080 } as HTMLVideoElement;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shelf camera", () => {
  it("ne propose le flash que si la caméra l'annonce", async () => {
    expect(supportsTorch(fakeTrack({ torch: true }))).toBe(true);
    expect(supportsTorch(fakeTrack({}))).toBe(false);
    expect(supportsTorch(undefined)).toBe(false);

    const apply = vi.fn(async () => undefined);
    expect(await setTorch(fakeTrack({ torch: true }, apply), true)).toBe(true);
    expect(apply).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(await setTorch(fakeTrack({}), true)).toBe(false);
  });

  it("signale un échec du flash sans planter", async () => {
    const apply = vi.fn(async () => {
      throw new Error("refusé");
    });
    expect(await setTorch(fakeTrack({ torch: true }, apply), true)).toBe(false);
  });

  it("prend une vraie photo à la résolution maximale du capteur", async () => {
    const takePhoto = vi.fn(async () => new Blob(["photo"], { type: "image/jpeg" }));
    class FakeImageCapture {
      getPhotoCapabilities = async () => ({ imageWidth: { max: 4000 }, imageHeight: { max: 3000 } });
      takePhoto = takePhoto;
    }
    vi.stubGlobal("ImageCapture", FakeImageCapture);

    expect(shelfCaptureMode()).toBe("photo");
    const shot = await captureShelfShot(fakeVideo(), fakeTrack({}));
    expect(shot.mode).toBe("photo");
    expect(takePhoto).toHaveBeenCalledWith({ imageWidth: 4000, imageHeight: 3000 });
    expect(shot.file.type).toBe("image/jpeg");
  });

  it("reprend l'image de l'aperçu si la vraie photo échoue", async () => {
    class FailingImageCapture {
      getPhotoCapabilities = async () => ({});
      takePhoto = async () => {
        throw new Error("non pris en charge");
      };
    }
    vi.stubGlobal("ImageCapture", FailingImageCapture);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (callback) {
      callback(new Blob(["frame"], { type: "image/jpeg" }));
    });

    const shot = await captureShelfShot(fakeVideo(), fakeTrack({}));
    expect(shot.mode).toBe("video");
    expect(shot.file.name).toMatch(/^etagere-.*\.jpg$/);
  });
});
