"use client";

import { Toaster } from "sonner";
import { useTheme } from "./theme-provider";

/** Keeps notification colours in step with the saved application theme. */
export function AppToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="top-right" />;
}
