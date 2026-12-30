import type { Metadata } from "next";
import Guide from "../components/home/Guide";
import "../home.css";
import "../look.css";

export const metadata: Metadata = { title: "HALVER Guide", description: "How to read HALVER: stop risk, direction, breakouts, releases, track record, data sources and terms." };
export default function Page() { return <Guide />; }
