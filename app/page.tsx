import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { getPublishedData } from "@/lib/site-content";
import pkg from "../package.json";

export async function generateMetadata(): Promise<Metadata> {
  const { portfolio } = await getPublishedData();
  const title = "Tanish Misra", description = portfolio.heroSubtitle.replace(/\n+/g, " ");
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: "https://tanishmisra.com",
      type: "website",
      images: [{ url: "/home-preview.jpg", width: 1200, height: 630, alt: "Tanish Misra, in letters as wide as the page" }],
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function Page() {
  return <HomePage data={await getPublishedData()} version={pkg.version} />;
}
