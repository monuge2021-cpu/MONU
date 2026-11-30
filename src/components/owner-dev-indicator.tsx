"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function OwnerDevIndicator() {
  const showIndicator = usePathname() === "/owner";

  useEffect(() => {
    if (showIndicator) return;

    let style: HTMLStyleElement | undefined;
    const hideIndicator = () => {
      if (style?.isConnected) return;

      const shadowRoot = document.querySelector("nextjs-portal")?.shadowRoot;
      if (!shadowRoot) return;

      // Hide the badge and its menu while leaving error dialogs visible.
      style = document.createElement("style");
      style.textContent = "#devtools-indicator { display: none !important; }";
      shadowRoot.append(style);
    };

    const observer = new MutationObserver(hideIndicator);
    observer.observe(document.body, { childList: true, subtree: true });
    hideIndicator();

    return () => {
      observer.disconnect();
      style?.remove();
    };
  }, [showIndicator]);

  return null;
}
