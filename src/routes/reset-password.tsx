import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const ResetPassword = lazy(() => import("@/features/auth/ResetPassword"));

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe | Épicerie" },
      { name: "description", content: "Choisissez un nouveau mot de passe pour votre compte Épicerie." },
      { property: "og:title", content: "Nouveau mot de passe | Épicerie" },
      { property: "og:description", content: "Choisissez un nouveau mot de passe pour votre compte Épicerie." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = Route.useNavigate();
  return (
    <ClientOnly>
      <Suspense fallback={null}>
        <ResetPassword onDone={() => void navigate({ to: "/", replace: true })} />
      </Suspense>
    </ClientOnly>
  );
}
