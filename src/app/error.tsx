"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/i18n/client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center text-white">
      <div className="text-7xl" aria-hidden>
        ☃️
      </div>
      <h1 className="mt-4 font-display text-4xl drop-shadow">{t.errors.unknown}</h1>
      <Button variant="gold" className="mt-6" onClick={() => reset()}>
        {t.errors.retry}
      </Button>
    </main>
  );
}
