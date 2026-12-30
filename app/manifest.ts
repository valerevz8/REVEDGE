import type { MetadataRoute } from "next";

/** Lets phones keep HALVER on the home screen. iPhone and iPad only allow alerts from there. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "HALVER", short_name: "HALVER", start_url: "/", scope: "/", display: "standalone", background_color: "#0b0b0a", theme_color: "#070706",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
