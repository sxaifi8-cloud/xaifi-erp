// components/ProductImageUpload.tsx
"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ProductImageUpload({
  productId,
  currentUrl,
  onUploaded,
}: {
  productId: string;
  currentUrl?: string | null;
  onUploaded?: (url: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Image must be under 2 MB.");
      return;
    }
    setUploading(true);

    const ext = file.name.split(".").pop() || "jpg";
    const path = `${productId}/${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("product-images")
      .upload(path, file, { cacheControl: "3600", upsert: false });

    if (upErr) {
      setUploading(false);
      alert(`Upload failed: ${upErr.message}`);
      return;
    }

    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    const url = data.publicUrl;

    const { error: dbErr } = await supabase
      .from("products")
      .update({ image_url: url })
      .eq("id", productId);

    setUploading(false);
    if (dbErr) {
      alert(`Could not save image link: ${dbErr.message}`);
      return;
    }
    setPreview(url);
    onUploaded?.(url);
  };

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-[10px] text-slate-400">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Product" className="h-full w-full object-cover" />
        ) : (
          "No image"
        )}
      </div>
      <label className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700">
        {uploading ? "Uploading..." : preview ? "Change" : "Upload"}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFile}
          disabled={uploading}
        />
      </label>
    </div>
  );
}