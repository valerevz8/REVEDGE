"use client";

import { useEffect, useRef, useState } from "react";
import type { Asset } from "../../../lib/assets";
import type { HorizonKey } from "../../../lib/risk/math";
import type { Span } from "../../lib/chart";
import { nameOf, spanOf } from "../../lib/copy";
import { Choice } from "./ui";

type Size = "story" | "post" | "wide";

/** Shows the image exactly as it will be posted, then hands it to the phone's share sheet or saves it. */
export default function ShareDialog({ asset, horizon, span, calls = false, week, id, onClose }: { asset: Asset; horizon: HorizonKey; span: Span; /** Past predictions and their results instead of the odds. */ calls?: boolean; /** Someone's own week, as counts. */ week?: Record<string, number>; id: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState<Size>("story");
  const [file, setFile] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => { const node = dialog.current; node?.showModal(); node?.focus(); return () => node?.close(); }, []);
  useEffect(() => {
    let url = "", active = true;
    setFile(null); setFailed(false);
    const own = week && new URLSearchParams(Object.entries(week).map(([k, v]) => [k, String(v)]));
    fetch(own ? `/api/card/week?${own}&size=${size}&lang=${id ? "id" : "en"}` : `/api/card${calls ? "/calls" : ""}?asset=${asset}&size=${size}&lang=${id ? "id" : "en"}&hold=${horizon}${calls ? "" : `&span=${span}`}`, { signal: AbortSignal.timeout(25_000) })
      .then(async (response) => {
        if (!response.ok) throw new Error("card");
        const blob = await response.blob();
        if (!active) return;
        const image = new File([blob], week ? `halver-week-${new Date().toISOString().slice(0, 10)}-${size}.png` : `halver-${calls ? "results-" : ""}${asset.toLowerCase()}-${spanOf(asset, horizon, id, true).toLowerCase()}-${new Date().toISOString().slice(0, 10)}-${size}.png`, { type: "image/png" });
        url = URL.createObjectURL(blob);
        setFile({ url, file: image });
        setCanShare(Boolean(navigator.canShare?.({ files: [image] })));
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [asset, size, id, horizon, span, calls, week]);

  const title = week ? (id ? "Bagikan review mingguan" : "Share your week") : calls ? (id ? "Bagikan hasil prediksi" : "Share the results") : id ? "Bagikan peluang" : "Share these odds";
  // Closing the share sheet rejects the promise. That is the person's choice, not an error.
  const share = () => file && navigator.share({ files: [file.file] }).catch(() => undefined);

  return (
    <dialog className="hv-share" ref={dialog} tabIndex={-1} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }} aria-label={title}>
      <div className="hv-share-in">
        <div className="hv-share-head"><h2>{title}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={id ? "Tutup" : "Close"}>×</button></div>
        <Choice<Size> label={id ? "Ukuran gambar" : "Image size"} value={size} onChange={setSize} options={[{ value: "story", label: "Story" }, { value: "post", label: id ? "Feed" : "Post" }, { value: "wide", label: "X" }]} />
        <div className={`hv-share-view ${size}`}>
          {file ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={file.url} alt={`${title}, ${nameOf(asset, id)}`} /> : <p>{failed ? (id ? "Gambarnya gagal dibuat. Pilih ukurannya lagi untuk mencoba ulang." : "The image could not be made. Pick a size to try again.") : id ? "Menyiapkan gambar" : "Preparing the image"}</p>}
        </div>
        <div className="hv-share-do">
          {canShare && <button type="button" className="hv-btn solid" disabled={!file} onClick={share}>{id ? "Bagikan" : "Share"}</button>}
          <a className={`hv-btn${canShare ? "" : " solid"}`} aria-disabled={!file} href={file?.url} download={file?.file.name}>{id ? "Simpan gambar" : "Save image"}</a>
        </div>
      </div>
    </dialog>
  );
}
