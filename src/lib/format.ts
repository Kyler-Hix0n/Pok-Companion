// Pure helpers safe for client and server bundles.
export function titleCase(slug: string): string {
  return slug.split("-").map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p)).join(" ");
}
