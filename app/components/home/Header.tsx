"use client";

import { useEffect, useState } from "react";
import { HeaderPreferences } from "../Preferences";
import AccountDialog, { AccountButton } from "./Account";
import { useIndonesian } from "./ui";

export type Page = "data" | "guide" | "pro";
/** Same header on every page except the calendar, which keeps its own. Phones get the links behind a menu button. */
export default function Header({ page }: { page: Page }) {
  const id = useIndonesian(), [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  const links: Array<[string, string, Page | null]> = [["/", "Data", "data"], ["/calendar", id ? "Kalender Event" : "Event Calendar", null], ["/guide", id ? "Panduan" : "Guide", "guide"], ["/pro", "Pro", "pro"]];
  const list = links.map(([href, name, key]) => <a key={href} href={href} className={key === page ? "active-nav" : ""} aria-current={key === page ? "page" : undefined}>{name}</a>);
  return (
    <header className="shell nav hv-nav">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <a className="brand" href="/" aria-label="HALVER"><img src="/halver-logo.png" alt="HALVER" width="138" height="39" /></a>
      <nav className="navlinks">{list}</nav>
      <div className="navright"><HeaderPreferences /><AccountButton />
        <button type="button" className="hv-menu" aria-expanded={open} aria-controls="hv-menu" aria-label="Menu" onClick={() => setOpen(!open)}><i /><i /></button></div>
      {open && <nav className="hv-menu-list" id="hv-menu">{list}</nav>}
      <AccountDialog />
    </header>
  );
}
