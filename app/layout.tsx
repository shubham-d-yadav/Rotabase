import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rotabase - Workforce Scheduling & Operations",
  description:
    "Enterprise workforce scheduling, coverage validation, and operational roster management for D2C teams.",
  icons: {
    icon: "/rotabase-logo.jpg?v=2",
    apple: "/rotabase-logo.jpg?v=2",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&family=Figtree:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F7F7F4] text-[#202522] antialiased">
        {children}
      </body>
    </html>
  );
}
