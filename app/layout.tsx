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
const description = "Crypto market radar for BTC and ETH: tested 24-hour direction odds with reasons, expected price range, macro calendar, and sector rotation.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.URL || "https://halver.netlify.app"),
  title,
  description,
  appleWebApp: { capable: true, title: "HALVER", statusBarStyle: "black" },
  icons: { apple: "/apple-touch-icon.png" },
  openGraph: { title, description, siteName: "HALVER", type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "HALVER — Cut through the noise. Find what matters." }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#070706" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <PreferencesProvider>
          <LanguageCompleteness />
          {children}
        </PreferencesProvider>
      </body>
    </html>
  );
}
