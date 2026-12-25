import type { SocialLink } from "@/types/content";

const ORDER = ["LinkedIn", "GitHub", "Instagram", "Resume", "Email"];

/** Always in the footer, so it needs no admin entry; a link labelled "Instagram" added in /admin/portfolio/social replaces it. */
const INSTAGRAM: SocialLink = { id: "social-instagram", label: "Instagram", href: "https://www.instagram.com/tanishtakespics/", display: "Instagram" };

const rank = (l: SocialLink) => {
  const i = ORDER.indexOf(l.label);
  return i === -1 ? ORDER.length : i;
};

/** The links both footers show, in the order they show them. */
export function footerLinks(social: SocialLink[]): SocialLink[] {
  return [...(social.some((l) => l.label === "Instagram") ? social : [...social, INSTAGRAM])].sort((a, b) => rank(a) - rank(b));
}

/** The real address from a mailto: link, or null for any other link. */
export function emailOf(link: SocialLink): string | null {
  if (!/^mailto:/i.test(link.href)) return null;
  const address = link.href.slice("mailto:".length).split("?")[0];
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}
