import type { Metadata } from "next";

import "./globals.css";
import "leaflet/dist/leaflet.css";
import Provider from "@/provider";
import CartSyncAgent from "@/components/CartSyncAgent";
import ThemeRouteGuard from "@/components/ThemeRouteGuard";
import AppToaster from "@/components/AppToaster";
import StoreProvider from "@/redux/StoreProvider";
import DeferredChatWidget from "@/components/DeferredChatWidget";
import Footer from "@/components/Footer";
import PerformanceVitals from "@/components/PerformanceVitals";

export const metadata: Metadata = {
  title: "FRESHIBY | Ultra-fast grocery delivery",
  description: "Premium grocery discovery, instant cart interactions, and same-day delivery built for speed.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="freshiby-page-shell">
        <Provider>
          <ThemeRouteGuard />
          <AppToaster />
          <PerformanceVitals />
          <StoreProvider>
            <CartSyncAgent />
            {children}
            <Footer />
            <DeferredChatWidget />
          </StoreProvider>
        </Provider>
      </body>
    </html>
  );
}
