import type { Metadata, Viewport } from "next";
import { WorkspaceProvider } from "@/components/workspace-provider";
import { AppShell } from "@/components/app-shell";
import "./globals.css";
import localFont from "next/font/local";
const geist = localFont({
  src: "../../public/geist-latin.woff2",
  display: "swap",
  variable: "--font-geist",
});
export const metadata: Metadata = {
  title: { default: "JP Glass Manager", template: "%s · JP Glass Manager" },
  description:
    "Quotations, invoices and customers. A clearer view of your glass business.",
  robots: { index: false, follow: false },
  applicationName: "JP Glass Manager",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F8FAFC",
  interactiveWidget: "resizes-content",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-NZ" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('jpglass-theme');document.documentElement.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}})();`,
          }}
        />
      </head>
      <body className={`${geist.className} ${geist.variable}`}>
        <WorkspaceProvider>
          <AppShell>{children}</AppShell>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
