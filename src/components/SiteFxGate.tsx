"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const SiteFx = dynamic(() => import("./SiteFx"), { ssr: false });

export default function SiteFxGate() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Always mount SiteFx immediately — it handles low-power fast path internally
    // in initPage(). Delaying the mount left content hidden behind .fx-armed.
    setMounted(true);
  }, []);

  return mounted ? <SiteFx /> : null;
}
