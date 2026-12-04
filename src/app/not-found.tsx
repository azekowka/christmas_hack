import { LinkButton } from "@/components/ui";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center text-white">
      <div className="text-7xl" aria-hidden>
        🧦
      </div>
      <h1 className="mt-4 font-display text-5xl drop-shadow">404</h1>
      <p className="mt-2 text-white/80">{t.errors.notFound}</p>
      <LinkButton href="/groups" variant="gold" className="mt-6">
        {t.nav.groups}
      </LinkButton>
    </main>
  );
}
