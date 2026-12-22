import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";
import termsEn from "../../docs/legal/terms.en.md?raw";
import termsEs from "../../docs/legal/terms.es.md?raw";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Términos y condiciones — Marea" },
      {
        name: "description",
        content:
          "Términos y condiciones de uso de Marea: cuenta, uso aceptable, contenido, música de terceros y responsabilidad.",
      },
      { property: "og:title", content: "Términos y condiciones — Marea" },
      { property: "og:description", content: "Condiciones de uso de Marea." },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage doc="terms" es={termsEs} en={termsEn} />;
}
