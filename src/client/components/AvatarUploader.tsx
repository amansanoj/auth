import {
  type ChangeEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Avatar } from "./Avatar";
import { Alert, Button, Label, Modal } from "./ui";

const MAX_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 1024 * 1024;
const OUTPUT_SIZE = 256;

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to FileReader + HTMLImageElement for browsers without options support
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode image."));
    el.src = dataUrl;
  });

  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    close: () => {},
  };
}

async function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
): Promise<{ blob: Blob; filename: string }> {
  const candidates: Array<{ type: string; quality?: number; ext: string }> = [
    { type: "image/webp", quality: 0.9, ext: "webp" },
    { type: "image/jpeg", quality: 0.9, ext: "jpg" },
    { type: "image/png", ext: "png" },
  ];

  for (const c of candidates) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), c.type, c.quality),
    );
    if (blob && blob.type === c.type && blob.size > 0 && blob.size <= MAX_UPLOAD_BYTES) {
      return { blob, filename: `avatar.${c.ext}` };
    }
  }

  // Fallback with lower quality JPEG if high-detail PNG/WebP exceeded 1 MB
  const compressed = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.78),
  );
  if (compressed && compressed.size > 0 && compressed.size <= MAX_UPLOAD_BYTES) {
    return { blob: compressed, filename: "avatar.jpg" };
  }

  throw new Error("Cropped image exceeds the 1 MB upload limit. Try another image.");
}

function clampOffset(value: number, maxShift: number): number {
  if (maxShift <= 0) return 0;
  return Math.max(-maxShift, Math.min(maxShift, value));
}

export function AvatarUploader({
  name,
  email,
  image,
  privileged,
  onChanged,
}: {
  name: string;
  email: string;
  image?: string | null;
  privileged?: boolean;
  onChanged: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const closeDecoded = useCallback(() => {
    setDecoded((prev) => {
      prev?.close();
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      decoded?.close();
    };
  }, [decoded]);

  const computeCrop = useCallback(
    (img: DecodedImage, currentZoom: number, currentPan: { x: number; y: number }) => {
      const minSide = Math.min(img.width, img.height);
      const cropSize = minSide / currentZoom;
      const maxShiftX = Math.max(0, (img.width - cropSize) / 2);
      const maxShiftY = Math.max(0, (img.height - cropSize) / 2);
      const clampedX = clampOffset(currentPan.x, maxShiftX);
      const clampedY = clampOffset(currentPan.y, maxShiftY);
      const sx = (img.width - cropSize) / 2 - clampedX;
      const sy = (img.height - cropSize) / 2 - clampedY;
      return { sx, sy, cropSize, clampedX, clampedY, maxShiftX, maxShiftY };
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    const { sx, sy, cropSize } = computeCrop(decoded, zoom, pan);
    ctx.drawImage(decoded.source, sx, sy, cropSize, cropSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  }, [decoded, zoom, pan, computeCrop]);

  const onFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const allowedMime = ["image/png", "image/jpeg", "image/webp"].includes(file.type);
    const allowedExt = ["png", "jpg", "jpeg", "webp"].includes(ext);
    if (!allowedMime && !allowedExt) {
      setError("Unsupported image format. Choose a PNG, JPEG, or WebP file.");
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setError("Image is too large (max 10 MB before cropping).");
      return;
    }

    try {
      const next = await decodeImageFile(file);
      if (next.width < 1 || next.height < 1) {
        next.close();
        setError("Selected image has invalid dimensions.");
        return;
      }
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setDecoded((prev) => {
        prev?.close();
        return next;
      });
    } catch {
      setError(
        "Unable to decode this image in your browser. Try exporting it as PNG, JPEG, or WebP.",
      );
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!decoded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
    setDragging(true);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !decoded) return;
    const minSide = Math.min(decoded.width, decoded.height);
    const cropSize = minSide / zoom;
    const previewPx = e.currentTarget.clientWidth || 176;
    const scale = cropSize / previewPx;
    const dx = (e.clientX - dragRef.current.startX) * scale;
    const dy = (e.clientY - dragRef.current.startY) * scale;
    const maxShiftX = Math.max(0, (decoded.width - cropSize) / 2);
    const maxShiftY = Math.max(0, (decoded.height - cropSize) / 2);
    setPan({
      x: clampOffset(dragRef.current.origX + dx, maxShiftX),
      y: clampOffset(dragRef.current.origY + dy, maxShiftY),
    });
  };

  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
      setDragging(false);
    }
  };

  const handleUpload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setError(null);
    try {
      const { blob, filename } = await encodeCanvasBlob(canvas);
      const formData = new FormData();
      formData.append("file", blob, filename);
      const res = await fetch("/api/account/avatar", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to upload profile picture.");
        return;
      }
      closeDecoded();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload profile picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/avatar", { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error ?? "Could not remove profile picture.");
        return;
      }
      onChanged();
    } catch {
      setError("Could not remove profile picture.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && !decoded && <Alert variant="destructive">{error}</Alert>}
      <div className="panel">
        <div className="panel-row flex-wrap">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar name={name} email={email} image={image} size="lg" privileged={privileged} />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text)]">Profile picture</p>
              <p className="meta">PNG, JPEG, or WebP. Cropped to 256×256 px.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              aria-label="Choose profile picture"
              onChange={(e) => void onFileSelect(e)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              {image ? "Replace" : "Upload"}
            </Button>
            {image && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void handleRemove()}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(decoded)}
        onClose={() => {
          if (!busy) closeDecoded();
        }}
        title="Crop profile picture"
        description="Drag to reposition and adjust zoom to frame your photo."
      >
        <div className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              aria-label="Profile picture crop preview"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{ touchAction: "none" }}
              className={`size-44 rounded-full border border-[var(--hairline)] bg-[var(--muted)] ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="avatar-zoom">Zoom</Label>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  className="form-link text-xs"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            <input
              id="avatar-zoom"
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={closeDecoded}>
              Cancel
            </Button>
            <Button type="button" disabled={busy || !decoded} onClick={() => void handleUpload()}>
              {busy ? "Saving…" : "Save picture"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
