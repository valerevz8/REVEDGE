"use client";

import Header from "./Header";
import { useIndonesian } from "./ui";

/** Shown when a page does not exist, or when drawing it went wrong. */
export default function Lost({ onRetry }: { onRetry?: () => void }) {
  const id = useIndonesian();
  return (
    <main className="hv" data-no-translate>
      <Header page="data" />
      <section className="shell hv-lost">
        <h1>{onRetry ? (id ? "Halaman ini berhenti di tengah jalan" : "This page stopped halfway") : id ? "Halaman ini tidak ada" : "This page does not exist"}</h1>
        <p>{onRetry ? (id ? "Datamu di browser ini aman. Coba muat lagi." : "Your data in this browser is safe. Try loading it again.") : id ? "Alamatnya mungkin salah atau sudah pindah." : "The address may be wrong, or the page has moved."}</p>
        <div>{onRetry && <button type="button" className="hv-btn solid" onClick={onRetry}>{id ? "Coba lagi" : "Try again"}</button>}<a className={`hv-btn${onRetry ? "" : " solid"}`} href="/">{id ? "Buka halaman Data" : "Open the Data page"}</a></div>
      </section>
    </main>
  );
}
