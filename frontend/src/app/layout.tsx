import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "./globals.css";
import StoreProvider from "../store/StoreProvider";
import Toaster from "../components/Toaster";

export const metadata: Metadata = {
  title: "Sasto Bazaar",
  description: "Everyday things, picked with care and delivered to your door.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>
          {children}
          <Toaster />
        </StoreProvider>
      </body>
    </html>
  );
}
