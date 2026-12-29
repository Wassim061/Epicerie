import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import Logo from "@/components/shop/Logo";
import { listenForInstallPrompt } from "@/lib/installPrompt";

// The shop runs on the phone's own database, so it only exists in the browser.
const EpicerieApp = lazy(() => import("@/features/EpicerieApp"));

const title = "Épicerie | Gestion de magasin";
const description = "Ventes, produits, stock et crédit de votre épicerie, même sans Internet.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Chargement">
      <Logo className="size-10 animate-pulse" />
    </div>
  );
}

function Index() {
  useEffect(() => listenForInstallPrompt(), []);
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <EpicerieApp />
      </Suspense>
    </ClientOnly>
  );
}
