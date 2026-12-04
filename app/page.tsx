import type { Metadata } from "next";
import { HomeView } from "@/components/landing/home-view";

export const metadata: Metadata = { title: "From predicting failures to preventing them" };

export default function Page() {
  return <HomeView />;
}
