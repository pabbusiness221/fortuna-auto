import Image from "next/image";

import { Button } from "@/components/ui/button";
import { businessDefaults } from "@/lib/business-defaults";
import { formatSenegalDisplay, telLink, whatsappLink } from "@/utils/phone";

// Page provisoire du Sprint 0 : remplacée par la page d'accueil au Sprint 5 (FA-022).
export default function HomePage() {
  const { name, slogan, activities, phoneE164 } = businessDefaults;

  return (
    <main className="dark bg-brand-black flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center text-white">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white">
        <Image
          src="/logos/fortuna-auto-logo-complet.jpg"
          alt={`Logo ${name}`}
          width={1080}
          height={719}
          priority
          sizes="(max-width: 480px) 100vw, 448px"
          className="h-auto w-full"
        />
      </div>

      <h1 className="mt-10 text-3xl font-extrabold tracking-wide sm:text-4xl">{name}</h1>
      <p className="text-brand-champagne mt-2 text-lg italic">{slogan}</p>
      <p className="mt-4 text-sm tracking-[0.25em] text-white/70 uppercase">
        {activities.join(" · ")}
      </p>

      <p className="mt-10 max-w-sm text-white/80">
        Notre nouveau site arrive bientôt. En attendant, contactez-nous directement.
      </p>

      <div className="mt-6 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="flex-1">
          <a href={whatsappLink(phoneE164, `Bonjour ${name}, je souhaite des informations.`)}>
            WhatsApp
          </a>
        </Button>
        <Button asChild size="lg" variant="outline" className="flex-1">
          <a href={telLink(phoneE164)}>Appeler le {formatSenegalDisplay(phoneE164)}</a>
        </Button>
      </div>
    </main>
  );
}
