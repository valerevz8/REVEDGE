import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./position-aware.css";
import "./theme-preferences.css";
import "./visual-fixes.css";
import "./v1-bias.css";
import "./final-fixes.css";
import "./engine-readability.css";
import { PreferencesProvider } from "./components/Preferences";
import LanguageCompleteness from "./components/LanguageCompleteness";

const title = "HALVER — Find what matters. Before the noise.";
const description = "Check the risk before you take a position: the chance your stop is hit, expected price ranges, tested predictions and a macro calendar for crypto, gold, forex and indices.";
const live = process.env.HALVER_CONTEXT === "production";
// Sets the saved theme before anything is drawn, so a light page never flashes dark first.
const first = `try{var t=localStorage.getItem("revedge:theme");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){}`;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.URL || "https://halver.netlify.app"),
  title,
  description,
  ...(live ? {} : { robots: { index: false, follow: false } }),
  appleWebApp: { capable: true, title: "HALVER", statusBarStyle: "black" },
  icons: { apple: "/apple-touch-icon.png" },
  openGraph: { title, description, siteName: "HALVER", type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "HALVER — Cut through the noise. Find what matters." }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#070706" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/inter-latin-1.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/manrope-latin-1.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: first }} />
      </head>
      <body>
        <PreferencesProvider>
          <LanguageCompleteness />
          {children}
        </PreferencesProvider>
      </body>
    </html>
  );
}
