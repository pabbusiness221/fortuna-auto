import { ContactButtons } from "@/components/layout/contact-buttons";
import { Logo } from "@/components/layout/logo";
import { businessDefaults } from "@/lib/business-defaults";

// Page provisoire : remplacée par la page d'accueil au Sprint 5 (FA-022).
export default function HomePage() {
  const { name, slogan, activities, phoneE164 } = businessDefaults;

  return (
    <main className="dark bg-brand-black flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center text-white">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white p-3">
        <Logo variant="full" priority />
      </div>

      <h1 className="font-display-wide mt-10 text-3xl font-black tracking-tight italic sm:text-4xl">
        FORTUNA <span className="text-brand-gold">AUTO</span>
      </h1>
      <p className="font-script text-brand-champagne mt-2 text-3xl">{slogan}</p>
      <p className="mt-4 text-xs tracking-[0.3em] text-white/70 uppercase">
        {activities.join(" · ")}
      </p>

      <p className="mt-10 max-w-sm text-white/80">
        Notre nouveau site arrive bientôt. En attendant, contactez-nous directement.
      </p>

      <ContactButtons
        phoneE164={phoneE164}
        whatsappMessage={`Bonjour ${name}, je souhaite des informations.`}
        className="mt-6 w-full max-w-md"
      />
    </main>
  );
}
