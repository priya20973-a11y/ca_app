import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bharatgodam CA Platform | Authentication & Role Management",
  description: "Secure role-based authentication and user management for CA Firms.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
