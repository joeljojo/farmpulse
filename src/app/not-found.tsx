// Unknown pages and areas (e.g. a mistyped /advice/{county}/{sub-county} link).
import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { strings } from "@/lib/strings";

const t = strings.notFound;

export const metadata: Metadata = { title: `${t.title} · ${strings.app.name}`, robots: { index: false } };

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-3 px-4 py-12">
        <h1 className="text-[22px] font-semibold tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground">{t.body}</p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <MapPin className="size-4" aria-hidden />
          {t.action}
        </Link>
      </main>
    </div>
  );
}
