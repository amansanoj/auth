import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { Alert, Button, Label, Modal } from "./ui";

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
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceUrl) {
      setLoadedImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLoadedImg(img);
    img.onerror = () => {
      setError("Could not decode the selected image.");
      setSourceUrl(null);
    };
    img.src = sourceUrl;
    return () => {
      URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 256;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    const minSide = Math.min(loadedImg.naturalWidth, loadedImg.naturalHeight);
    const cropSize = minSide / zoom;
    const sx = (loadedImg.naturalWidth - cropSize) / 2;
    const sy = (loadedImg.naturalHeight - cropSize) / 2;
    ctx.drawImage(loadedImg, sx, sy, cropSize, cropSize, 0, 0, size, size);
  }, [loadedImg, zoom]);

  const onFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }
    setZoom(1);
    setSourceUrl(URL.createObjectURL(file));
  };

  const handleUpload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.9),
      );
      if (!blob) throw new Error("Failed to process image.");
      const formData = new FormData();
      formData.append("file", blob, "avatar.webp");
      const res = await fetch("/api/account/avatar", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to upload avatar.");
        return;
      }
      setSourceUrl(null);
      onChanged();
    } catch {
      setError("Could not upload profile picture. Try again.");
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
        const json = (await res.json()) as { error?: string };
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
      {error && !sourceUrl && <Alert variant="destructive">{error}</Alert>}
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
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Choose profile picture"
              onChange={onFileSelect}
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
                onClick={handleRemove}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(sourceUrl)}
        onClose={() => {
          if (!busy) setSourceUrl(null);
        }}
        title="Crop profile picture"
        description="Adjust zoom to frame your photo."
      >
        <div className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="size-44 rounded-full border border-[var(--hairline)] bg-[var(--muted)]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="avatar-zoom">Zoom</Label>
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
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setSourceUrl(null)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy || !loadedImg} onClick={handleUpload}>
              {busy ? "Saving…" : "Save picture"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
