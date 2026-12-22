import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";
import privacyEn from "../../docs/legal/privacy.en.md?raw";
import privacyEs from "../../docs/legal/privacy.es.md?raw";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Política de privacidad — Marea" },
      {
        name: "description",
        content:
          "Política de privacidad de Marea: datos que tratamos, finalidades, terceros, conservación, cookies y tus derechos.",
      },
      { property: "og:title", content: "Política de privacidad — Marea" },
      { property: "og:description", content: "Cómo tratamos y protegemos tus datos en Marea." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalPage doc="privacy" es={privacyEs} en={privacyEn} />;
}
