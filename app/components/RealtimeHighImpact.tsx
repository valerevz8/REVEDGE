"use client";

import { useCallback, useEffect, useState } from "react";
import { sharedFetch } from "../lib/shared-fetch";
import DirectionForecast from "./DirectionForecast";
import HighImpact from "./HighImpact";
import PredictiveDecision from "./PredictiveDecision";
import HalverBrainLive from "./HalverBrainLive";
import HalverIntelligenceSuite from "./HalverIntelligenceSuite";

type IntelligenceEvent = {
  eventId?: string;
  lifecycle?: string;
  stateChange?: string;
  priority?: number;
  publishedAt?: string;
  bias?: string;
};

/**
 * Lightweight browser watcher over the cached intelligence snapshot.
 * External feeds are still ingested server-side once per minute; this 15s
 * browser poll only checks the cached snapshot and never fans out to sources.
 */
export default function RealtimeHighImpact() {
  const [tick, setTick] = useState(0);
  const [bias, setBias] = useState("neutral");

  const poll = useCallback(async () => {
    try {
      const response = await sharedFetch("/api/intelligence");
      if (!response.ok) return;
      const data = await response.json();
      const top: IntelligenceEvent | undefined = data.events?.[0];
      const signature = top
        ? `${top.eventId}|${top.lifecycle}|${top.stateChange}|${top.priority}|${top.publishedAt}|${top.bias}`
        : "none";
      const previous = window.sessionStorage.getItem("revedge:intelligence-signature");
      const normalizedBias = String(top?.bias ?? "Neutral").toLowerCase();
      const nextBias = normalizedBias.includes("bear") ? "bearish" : normalizedBias.includes("bull") ? "bullish" : "caution";
      setBias(nextBias);
      if (previous !== signature) {
        window.sessionStorage.setItem("revedge:intelligence-signature", signature);
        setTick((value) => value + 1);
      }
    } catch {
      // Never let the watcher break the homepage.
    }
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      const delay = document.visibilityState === "visible" ? 15000 : 60000;
      timer = window.setTimeout(async () => {
        await poll();
        schedule();
      }, delay);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void poll();
      schedule();
    };
    void poll();
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    const minuteRefresh = window.setInterval(() => setTick((value) => value + 1), 60000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer) window.clearTimeout(timer);
      window.clearInterval(minuteRefresh);
    };
  }, [poll]);

  return (
    <div className={`revedge-bias revedge-bias-${bias} revedge-efficient-home`}>
      <style>{`
        /* Home decision hierarchy: one signal, one location. */
        .revedge-efficient-home .decisionstatus,
        .revedge-efficient-home .decisioncall { display:none !important; }
        .revedge-efficient-home .impactscoreline span { display:none !important; }
        .revedge-efficient-home .decisionstrip { grid-template-columns:repeat(3,1fr); }
        .revedge-efficient-home .decisionstrip span:last-child { display:none !important; }
        .revedge-efficient-home .grid > .card:nth-child(2) .meta .chip:first-child { display:none !important; }
        .revedge-efficient-home .highdetail > .card:first-child .detail:first-child { display:none !important; }
        .revedge-efficient-home .highdetail > .card:first-child .detail:nth-child(5) { display:none !important; }
        @media(max-width:800px){
          .revedge-efficient-home .decisionstrip { grid-template-columns:1fr 1fr; }
        }
      `}</style>
      <PredictiveDecision />
      <DirectionForecast />
      <HighImpact key={tick} />
      <HalverBrainLive />
      <HalverIntelligenceSuite />
    </div>
  );
}
