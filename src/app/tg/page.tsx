import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { safeNext } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { botLink } from "@/lib/telegram/links";
import { TelegramEntry } from "./entry";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).telegram.entryTitle };
}

/** Mini App entry point: the bot's buttons open /tg?next=<app route>. */
export default async function TelegramPage({ searchParams }: PageProps<"/tg">) {
  const t = await getT();
  const { next } = await searchParams;
  const telegram = serverEnv.telegram();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <p className="mb-6 text-center text-2xl font-extrabold tracking-tight text-pine-900">
        {t.brand.toLowerCase()}
        <span className="text-berry-500">.</span>
      </p>
      <TelegramEntry next={safeNext(next)} botUrl={telegram ? botLink(telegram.username) : null} />
    </main>
  );
}
