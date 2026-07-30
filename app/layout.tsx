import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "The Alibi — Party Game Prototype",
  description: "An offline pass-the-device mystery with linked alibis, secret culprits, and a detective hunt mode.",
  openGraph: {
    title: "The Alibi",
    description: "Whose story breaks first?",
    images: [{ url: "/og.png", width: 1733, height: 908 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Alibi",
    description: "Whose story breaks first?",
    images: ["/og.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
