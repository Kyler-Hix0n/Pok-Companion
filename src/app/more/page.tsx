import Link from "next/link";
import { pageContext } from "@/lib/session";
import { LogoutButton } from "./LogoutButton";

export const dynamic = "force-dynamic";

const LINKS = [
  { href: "/trade", label: "Trade List", desc: "Missing version exclusives and duplicates to offer" },
  { href: "/cards", label: "Cards", desc: "Physical Pokémon TCG collection" },
  { href: "/share", label: "Share", desc: "Google Sheets sync and CSV export" },
  { href: "/saves", label: "Saves", desc: "Create, rename, DLC and switch saves" },
];

export default async function MorePage() {
  const ctx = await pageContext();
  return (
    <div className="space-y-3">
      <h1 className="h1">More</h1>
      <ul className="space-y-2">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="card block hover:border-accent">
              <div className="font-semibold">{l.label}</div>
              <div className="muted">{l.desc}</div>
            </Link>
          </li>
        ))}
      </ul>
      {ctx.passwordConfigured && (ctx.canWrite ? <LogoutButton /> : <Link href="/login" className="btn w-full">Sign in to edit</Link>)}
    </div>
  );
}
