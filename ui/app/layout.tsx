import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { connection } from "next/server";
import { AuthGate } from "@/components/AuthGate";
import { AuthProvider } from "@/components/AuthProvider";
import { ConfigProvider } from "@/components/ConfigProvider";
import { readPublicRuntimeConfig } from "@/lib/config";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "TGMon",
  description: "TGMon media library",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  const config = readPublicRuntimeConfig();

  return (
    <html
      lang="en"
      className={`${archivo.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <ConfigProvider config={config}>
          <AuthProvider>
            <AuthGate>{children}</AuthGate>
          </AuthProvider>
        </ConfigProvider>
      </body>
    </html>
  );
}
