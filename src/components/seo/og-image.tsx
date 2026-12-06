import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";

/**
 * Images de partage (FA-216) : 1200 × 630, fond noir, logo officiel et slogan aux couleurs de
 * src/lib/brand.ts. Le logo complet exige un fond clair : il est posé sur une carte blanche,
 * comme dans le pied de page. Une variante affiche en plus le titre de la page.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";
export const OG_ALT = `${businessDefaults.name} – ${businessDefaults.slogan}`;

async function logoDataUri(): Promise<string> {
  const file = await readFile(join(process.cwd(), "public/logos/fortuna-auto-logo-complet.jpg"));
  return `data:image/jpeg;base64,${file.toString("base64")}`;
}

export async function renderOgImage(title?: string): Promise<ImageResponse> {
  const logo = await logoDataUri();
  const withTitle = Boolean(title);
  // Logo 1080 × 718 : proportions conservées.
  const logoWidth = withTitle ? 340 : 560;
  const logoHeight = Math.round((logoWidth * 718) / 1080);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: withTitle ? "row" : "column",
        alignItems: "center",
        justifyContent: "center",
        gap: withTitle ? 64 : 36,
        padding: 72,
        background: brandColors.black,
        backgroundImage: `radial-gradient(circle at 85% 15%, ${brandColors.goldDeep}55, transparent 55%)`,
      }}
    >
      <div
        style={{
          display: "flex",
          padding: 20,
          borderRadius: 28,
          background: brandColors.white,
          boxShadow: `0 0 0 2px ${brandColors.gold}55`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendu par next/og, pas par le navigateur */}
        <img src={logo} width={logoWidth} height={logoHeight} alt="" />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: withTitle ? "flex-start" : "center",
          // Satori refuse les valeurs `undefined` : la propriété n'est ajoutée qu'au besoin.
          ...(withTitle ? { flex: 1 } : {}),
        }}
      >
        {title && (
          <div
            style={{
              display: "flex",
              color: brandColors.white,
              fontSize: title.length > 40 ? 52 : 62,
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: -1,
            }}
          >
            {title}
          </div>
        )}
        <div
          style={{
            display: "flex",
            width: 120,
            height: 4,
            marginTop: withTitle ? 28 : 0,
            background: brandColors.gold,
          }}
        />
        <div
          style={{
            display: "flex",
            marginTop: 20,
            color: brandColors.champagne,
            fontSize: withTitle ? 30 : 40,
            fontStyle: "italic",
          }}
        >
          {businessDefaults.slogan}
        </div>
      </div>
    </div>,
    OG_SIZE,
  );
}
