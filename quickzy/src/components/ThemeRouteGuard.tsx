"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const isThemeExcludedRoute = (pathname: string) => {
  return (
    pathname === "/" ||
    pathname.startsWith("/welcome") ||
    pathname.startsWith("/signin") ||
    pathname.startsWith("/register")
  );
};

export default function ThemeRouteGuard() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const storedTheme = localStorage.getItem("theme");
    const wantsDark = storedTheme === "dark";

    if (isThemeExcludedRoute(pathname)) {
      root.classList.remove("dark");
      return;
    }

    root.classList.toggle("dark", wantsDark);
  }, [pathname]);

  return null;
}
