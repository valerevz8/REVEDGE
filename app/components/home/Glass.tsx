"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

const PHONE = "(max-width:760px) and (prefers-reduced-transparency:no-preference)", EDGE = 19, RADIUS = 24;

/** How far each point of the glass bends what lies behind it: nothing in the middle, more towards the rim. Red is sideways, green is up and down. */
function lensMap(width: number, height: number) {
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
  if (!pen) return null;
  canvas.width = width; canvas.height = height;
  const image = pen.createImageData(width, height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const px = x + 0.5 - width / 2, py = y + 0.5 - height / 2, qx = Math.abs(px) - (width / 2 - RADIUS), qy = Math.abs(py) - (height / 2 - RADIUS), ox = Math.max(qx, 0), oy = Math.max(qy, 0), corner = Math.hypot(ox, oy);
    const inside = RADIUS - corner - Math.min(Math.max(qx, qy), 0), much = Math.max(0, 1 - inside / EDGE) ** 2, i = (y * width + x) * 4;
    const nx = corner > 0 ? (ox / corner) * Math.sign(px) : qx > qy ? Math.sign(px) : 0, ny = corner > 0 ? (oy / corner) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
    // Pointing inwards, so the rim shows what lies further in, turned over like in a drop of water.
    image.data[i] = 128 - nx * much * 127; image.data[i + 1] = 128 - ny * much * 127; image.data[i + 2] = 128; image.data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/**
 * Liquid glass for the bar that stays on top of a phone. Safari cannot bend what lies behind an element, so the bar carries a
 * silent copy of the panel, moves it along with the page and bends that instead. Without it the bar is plain clear glass.
 */
export default function GlassBar({ panel, children }: { panel: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null), lens = useRef<HTMLDivElement>(null), map = useRef<SVGFEImageElement>(null);
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    let stop = () => {};
    const start = () => {
      stop(); stop = () => {};
      const box = bar.current, glass = lens.current, source = panel.current;
      if (!phone.matches || !box || !glass || !source) return;
      let copy: HTMLElement | null = null, stale = true, frame = 0, timer = 0, size = "";
      const drop = () => { glass.replaceChildren(); copy = null; stale = true; box.classList.remove("live"); };
      const take = () => {
        const next = source.cloneNode(true) as HTMLElement;
        // A picture only: nothing in it may be found, focused or read out.
        for (const node of [next, ...next.querySelectorAll<HTMLElement>("[id],[name],[role],[aria-live]")]) for (const key of ["id", "name", "role", "aria-live", "aria-labelledby"]) node.removeAttribute(key);
        next.classList.add("hv-copy"); glass.replaceChildren(next); copy = next; stale = false;
      };
      const place = () => {
        frame = 0;
        const a = box.getBoundingClientRect(), b = source.getBoundingClientRect(), over = b.top < a.bottom - 1 && b.bottom > a.top;
        if (!over) { if (copy) drop(); return; }
        const now = `${Math.round(a.width)}x${Math.round(a.height)}`;
        if (now !== size) { const [w, h] = now.split("x").map(Number), url = lensMap(w, h); size = now; stale = true; if (map.current && url) { map.current.setAttribute("href", url); map.current.setAttribute("width", `${w}`); map.current.setAttribute("height", `${h}`); } }
        if (stale || !copy) take();
        copy!.style.width = `${b.width}px`; copy!.style.transform = `translate3d(${b.left - a.left}px,${b.top - a.top}px,0)`;
        box.classList.add("live");
      };
      const ask = () => { frame ||= requestAnimationFrame(place); };
      // Prices and tabs change what lies behind; several changes in a row make one new copy.
      const watch = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(() => { stale = true; if (copy) ask(); }, 160); });
      watch.observe(source, { childList: true, subtree: true, characterData: true, attributes: true });
      const sized = new ResizeObserver(ask); sized.observe(box); sized.observe(source);
      window.addEventListener("scroll", ask, { passive: true }); ask();
      stop = () => { watch.disconnect(); sized.disconnect(); window.removeEventListener("scroll", ask); window.clearTimeout(timer); cancelAnimationFrame(frame); drop(); };
    };
    start(); phone.addEventListener("change", start);
    return () => { stop(); phone.removeEventListener("change", start); };
  }, [panel]);
  return (
    <div className="hv-glass" ref={bar}>
      <svg className="hv-glass-map" aria-hidden="true" width="0" height="0"><filter id="hv-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB"><feImage ref={map} x="0" y="0" preserveAspectRatio="none" result="map" /><feGaussianBlur in="SourceGraphic" stdDeviation="1.5" result="soft" /><feDisplacementMap in="soft" in2="map" scale="34" xChannelSelector="R" yChannelSelector="G" /></filter></svg>
      <div className="hv-lens" aria-hidden="true" inert><div ref={lens} /></div>
      {children}
    </div>
  );
}
