import type { Metadata } from "next";
import ProPage from "../components/home/ProPage";
import "../home.css";
import "../look.css";

export const metadata: Metadata = { title: "HALVER Pro", description: "What HALVER Pro will add." };
export default function Page() { return <ProPage />; }
