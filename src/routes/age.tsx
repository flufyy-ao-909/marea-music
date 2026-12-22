import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";
import ageEn from "../../docs/legal/age.en.md?raw";
import ageEs from "../../docs/legal/age.es.md?raw";

export const Route = createFileRoute("/age")({
  head: () => ({
    meta: [
      { title: "Política de edad — Marea" },
      {
        name: "description",
        content:
          "Edad mínima de Marea: música para todas las edades y funciones sociales según la edad mínima de cada país.",
      },
      { property: "og:title", content: "Política de edad — Marea" },
      {
        property: "og:description",
        content: "Música para todas las edades; funciones sociales según tu país.",
      },
    ],
  }),
  component: AgePage,
});

function AgePage() {
  return <LegalPage doc="age" es={ageEs} en={ageEn} />;
}
