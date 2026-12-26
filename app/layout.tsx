import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";
import "@/components/page.css";
import { AuthProvider } from "@/lib/auth-context";
import { AppShell } from "@/components/AppShell";

// Czcionki idą z tej samej domeny co aplikacja: bez drugiego połączenia,
// bez skoku tekstu i dostępne także bez internetu.
const cormorant = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});
const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: "The Learning Vault",
  description: "Osobista biblioteka: krótkie sesje z pytaniami i powtórki w dobrym momencie.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/keyhole.svg", type: "image/svg+xml" },
      { url: "/icons/keyhole-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/keyhole-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#140B04",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={`${cormorant.variable} ${manrope.variable}`}>
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
