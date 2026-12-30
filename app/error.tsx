"use client";

import { useEffect } from "react";
import Lost from "./components/home/Lost";
import "./home.css";
import "./look.css";

export default function Failed({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error("HALVER page error", error), [error]);
  return <Lost onRetry={reset} />;
}
