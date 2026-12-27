import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Lumina — your photo already knows its song",
  description: "Add a photo. Lumina reads the place, the light and the feeling — privately, on your device — and finds the song and caption that belong with it.",
  openGraph: {
    title: "Lumina — your photo already knows its song",
    description: "Private, on-device photo reading that finds the song and caption for your story or reel.",
    type: "website",
    siteName: "Lumina",
  },
  twitter: { card: "summary", title: "Lumina", description: "Your photo already knows its song. Lumina finds it." },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f7f3ec" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
