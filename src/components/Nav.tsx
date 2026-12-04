"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  { href: "/pokedex", label: "Pokédex", icon: "🔎" },
  { href: "/dex", label: "Living Dex", icon: "📦" },
  { href: "/catch", label: "Catch Next", icon: "🎯" },
  { href: "/teams", label: "Teams", icon: "⚔️" },
  { href: "/more", label: "More", icon: "☰" },
];
const EXTRA = [
  { href: "/trade", label: "Trade List" },
  { href: "/cards", label: "Cards" },
  { href: "/share", label: "Share" },
  { href: "/saves", label: "Saves" },
];

const isActive = (path: string, href: string) => path === href || path.startsWith(href + "/");

export function DesktopNav() {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
      {[...MAIN.slice(0, 4), ...EXTRA].map((l) => (
        <Link key={l.href} href={l.href} className={`rounded-lg px-2.5 py-1.5 text-sm ${isActive(path, l.href) ? "bg-accent text-white" : "hover:bg-border"}`}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  const moreActive = EXTRA.some((l) => isActive(path, l.href)) || path === "/more";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Main">
      <ul className="grid grid-cols-5">
        {MAIN.map((l) => {
          const active = l.href === "/more" ? moreActive : isActive(path, l.href);
          return (
            <li key={l.href}>
              <Link href={l.href} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? "font-semibold text-accent" : "text-muted"}`}>
                <span className="text-lg leading-none" aria-hidden>
                  {l.icon}
                </span>
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { EXTRA as MORE_LINKS };
