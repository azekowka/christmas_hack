"use client";

import { PackageX } from "lucide-react";
import { useEffect } from "react";
import { PaperSheet } from "@/components/landing/sheet";
import { Button, Sticker } from "@/components/ui";
import { landingExtra } from "@/i18n/extra/landing";
import { useT } from "@/i18n/client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t, locale } = useT();
  const x = landingExtra[locale];
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <PaperSheet label={x.errorLabel} className="w-full">
        <Sticker color="var(--color-berry-500)" rotate={-8} className="mx-auto mt-2 size-20">
          <PackageX className="size-9" strokeWidth={2.2} aria-hidden />
        </Sticker>
        <h1 className="mt-6 font-display text-3xl leading-tight font-black text-pine-950">{t.errors.unknown}</h1>
        <Button variant="gold" size="lg" className="mt-6" onClick={() => reset()}>
          {t.errors.retry}
        </Button>
      </PaperSheet>
    </main>
  );
}
