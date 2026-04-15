'use client';

import { QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import React, { useState } from "react";

import { createFreshibyQueryClient } from "@/features/freshiby/queryClient";

function Provider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createFreshibyQueryClient);

  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionProvider>
  );
}

export default Provider;
