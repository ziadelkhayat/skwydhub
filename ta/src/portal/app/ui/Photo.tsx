// Photo picker (portal copy of skwyd/ui/ImageField): shrinks the photo in the browser, uploads it to the public "menu" storage bucket and keeps its link (same as the portal's uploadImage)
import { RiCameraLine } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { sb } from "@/lib/supabase";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { useRef, useState } from "react";

async function uploadImage(file: File, max = 800) {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
  const g = c.getContext("2d")!; g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
  // a picture with see-through parts (a PNG logo) keeps them: WebP (or PNG where the browser can't make WebP); photos stay JPEG
  const px = file.type === "image/jpeg" ? null : g.getImageData(0, 0, c.width, c.height).data;
  let clear = false; if (px) for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { clear = true; break; }
  const blob = await new Promise<Blob>(r => c.toBlob(b => r(b!), clear ? "image/webp" : "image/jpeg", 0.85));
  const ext = ({ "image/webp": "webp", "image/png": "png" } as Record<string, string>)[blob.type] || "jpg";
  const path = "products/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "." + ext;
  const { error } = await sb.storage.from("menu").upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: false }); if (error) throw error;
  return sb.storage.from("menu").getPublicUrl(path).data.publicUrl;
}

export function Photo({ value, onChange, wide, hint = "JPG or PNG. It's resized automatically for the POS, call center and web menu." }: { value: string; onChange: (url: string) => void; wide?: boolean; hint?: string }) {
  const inp = useRef<HTMLInputElement>(null), [st, setSt] = useState(""), [drag, setDrag] = useState(false);
  const take = async (f?: File | null) => { if (!f) return; setSt("Uploading photo…"); try { onChange(await uploadImage(f, wide ? 1600 : 800)); setSt("Photo ready. Save to keep it."); } catch (e: any) { setSt("Couldn't upload the photo: " + (e?.message || "try again")); } };
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Card asChild className={cx("flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed bg-gray-50 p-0 text-gray-500 dark:text-gray-400 shadow-none transition-colors dark:bg-gray-900", wide ? "h-24 w-full sm:w-56" : "size-24",
          drag ? "border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10" : "border-gray-300 hover:border-blue-500 dark:border-gray-700")}><button type="button" onClick={() => inp.current?.click()} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void take(e.dataTransfer.files?.[0]); }}
        aria-label="Choose photo">
        {value ? <img src={value} alt="" className="size-full object-cover" /> : <RiCameraLine className="size-7" aria-hidden="true" />}</button></Card>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2"><Button variant="secondary" type="button" onClick={() => inp.current?.click()} className="gap-1.5 px-2.5 py-1.5">{value ? "Change photo" : "Choose photo"}</Button>
          {value && <Button variant="secondary" type="button" onClick={() => { onChange(""); setSt(""); }} className="gap-1.5 px-2.5 py-1.5">Remove photo</Button>}</div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{st || hint}</p>
      </div>
      <input ref={inp} type="file" accept="image/*" hidden onChange={e => { void take(e.target.files?.[0]); e.target.value = ""; }} />
    </div>);
}

/** a small photo (shown beside a name), the item's or category's photo a grey square when there is none */
export const Thumb = ({ url, className = "size-10" }: { url?: string; className?: string }) => url ? <img src={url} alt="" loading="lazy" className={className + " shrink-0 rounded-md object-cover ring-1 ring-gray-200 dark:ring-gray-800"} />
  : <span className={className + " block shrink-0 rounded-md bg-gray-100 dark:bg-gray-800"} aria-hidden="true" />;
