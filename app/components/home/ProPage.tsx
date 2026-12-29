"use client";

import Header from "./Header";
import Pro from "./Pro";
import { useIndonesian } from "./ui";

export default function ProPage() {
  return <main className="hv hv-pro-page" data-no-translate><Header page="pro" /><Pro id={useIndonesian()} /></main>;
}
