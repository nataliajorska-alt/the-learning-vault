import {
  AlertTriangle,
  GraduationCap,
  LayoutGrid,
  Library,
  LineChart,
  Sparkles,
  UserRound,
  Wine,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_TOP: NavItem[] = [
  { href: "/", label: "Dziś", icon: LayoutGrid },
  { href: "/vaults", label: "Sekcje", icon: Library },
  { href: "/study", label: "Ucz mnie", icon: GraduationCap },
  { href: "/errors", label: "Errata", icon: AlertTriangle },
  { href: "/salon", label: "Salon", icon: Wine },
  { href: "/stats", label: "Statystyki", icon: LineChart },
  { href: "/admin", label: "Admin", icon: Sparkles },
];

export const NAV_BOTTOM: NavItem[] = [
  { href: "/", label: "Dziś", icon: LayoutGrid },
  { href: "/vaults", label: "Sekcje", icon: Library },
  { href: "/study", label: "Ucz mnie", icon: GraduationCap },
  { href: "/errors", label: "Errata", icon: AlertTriangle },
  { href: "/salon", label: "Salon", icon: Wine },
  { href: "/more", label: "Więcej", icon: UserRound },
];

/** Strony schowane na telefonie pod „Więcej". */
const UNDER_MORE = ["/stats", "/admin"];

export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (pathname === href || pathname.startsWith(`${href}/`)) return true;
  if (href === "/vaults") return pathname.startsWith("/czytelnia/");
  return href === "/more" && UNDER_MORE.some((p) => pathname.startsWith(p));
}

/** Sesja i powtórka Erraty mają własny pasek i zero menu: jedno zadanie naraz. */
export function isFocusRoute(pathname: string): boolean {
  return pathname.startsWith("/study/session/") || pathname === "/errors/quiz";
}
