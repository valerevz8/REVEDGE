"use client";

import { useEffect } from "react";
import { toIndonesian } from "../lib/indonesian";
import { usePreferences } from "./Preferences";

/**
 * Shows English source text in Indonesian. The English original of every translated text node is
 * kept, so switching back restores it exactly instead of guessing it from the translation.
 * Replaces two overlapping translators and a brand rewriter that edited each other's output.
 */
export default function LanguageCompleteness() {
  const { language } = usePreferences();
  useEffect(() => {
    if (language !== "id") return;
    const originals = new Map<Text, { source: string; shown: string }>();
    const translate = (node: Text) => {
      if (node.parentElement?.closest("script,style,svg,[data-no-translate]")) return;
      const value = node.nodeValue ?? "";
      if (originals.get(node)?.shown === value) return;
      const shown = toIndonesian(value);
      if (shown === value) return void originals.delete(node);
      originals.set(node, { source: value, shown });
      node.nodeValue = shown;
    };
    const visit = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) return translate(root as Text);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) translate(walker.currentNode as Text);
    };
    visit(document.body);
    const observer = new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === "characterData") translate(change.target as Text);
        else change.addedNodes.forEach(visit);
      }
      if (originals.size > 2000) for (const node of originals.keys()) if (!node.isConnected) originals.delete(node);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      for (const [node, { source, shown }] of originals) if (node.nodeValue === shown) node.nodeValue = source;
    };
  }, [language]);
  return null;
}
