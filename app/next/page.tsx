import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { getPublishedData } from "@/lib/site-content";
import pkg from "../../package.json";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function NextHome() {
  return <HomePage data={await getPublishedData()} version={pkg.version} />;
}
