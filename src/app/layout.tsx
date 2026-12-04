import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { BottomNav, DesktopNav } from "@/components/Nav";
import { SaveSwitcher } from "@/components/SaveSwitcher";
import { Toaster } from "@/components/Toaster";
import { pageContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Pokédex",
  description: "Pokédex, Living Dex tracker, team builder and card collection for Pokémon Y, Sword and Shield",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e3350d",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const ctx = await pageContext();
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2">
            <Link href="/" className="flex shrink-0 items-center gap-1.5 font-bold">
              <span className="inline-block h-6 w-6 rounded-full border-[3px] border-gray-900 bg-[linear-gradient(#e3350d_45%,#111_45%,#111_55%,#fff_55%)]" aria-hidden />
              <span className="hidden sm:inline">Live Pokédex</span>
            </Link>
            <DesktopNav />
            <form action="/pokedex" className="ml-auto min-w-0 flex-1 lg:max-w-56">
              <input name="q" type="search" placeholder="Search Pokémon…" aria-label="Search Pokémon" className="input min-h-9 py-1.5" />
            </form>
            <SaveSwitcher saves={ctx.saveOptions} activeId={ctx.active?.id ?? null} />
          </div>
          {!ctx.canWrite && (
            <div className="bg-amber-100 px-3 py-1 text-center text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              Read-only.{" "}
              {ctx.passwordConfigured ? (
                <Link href="/login" className="underline">
                  Sign in
                </Link>
              ) : (
                "Set APP_PASSWORD to enable editing in production."
              )}
            </div>
          )}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-24 pt-4 lg:pb-10">{children}</main>
        <BottomNav />
        <Toaster />
      </body>
    </html>
  );
}
