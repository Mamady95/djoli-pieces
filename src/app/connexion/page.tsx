import { redirect } from "next/navigation";
import { currentUser, signIn } from "@/lib/auth";

export const metadata = { title: "Connexion" };

async function loginAction(formData: FormData) {
  "use server";
  const suite = String(formData.get("suite") ?? "");
  const result = await signIn(
    String(formData.get("identifier") ?? ""),
    String(formData.get("password") ?? ""),
  );
  if (!result.ok) {
    redirect(`/connexion?erreur=${encodeURIComponent(result.message)}`);
  }
  redirect(
    suite && suite.startsWith("/")
      ? suite
      : result.user.role === "ADMIN"
        ? "/admin"
        : "/vendeur",
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string; suite?: string }>;
}) {
  const { erreur, suite } = await searchParams;
  const user = await currentUser();
  if (user) redirect(user.role === "ADMIN" ? "/admin" : "/vendeur");

  const field =
    "mt-1 w-full rounded-lg bg-white px-3 py-2.5 text-sm text-nuit-900 ring-1 ring-nuit-200 focus:ring-2 focus:ring-ambre-400";

  return (
    <main className="flex min-h-screen items-center justify-center bg-nuit-900 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg">
        <p className="flex items-center gap-2 text-lg font-semibold text-nuit-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ambre-400 font-bold">
            DP
          </span>
          Back-office
        </p>
        <p className="mt-2 text-sm text-nuit-600">
          Espace réservé à l&apos;administration et aux vendeurs partenaires.
        </p>

        {erreur && (
          <p className="mt-4 rounded-lg bg-brique-50 px-3 py-2 text-sm text-brique-600">
            {erreur === "acces"
              ? "Votre compte n'a pas accès à cette partie du back-office."
              : erreur}
          </p>
        )}

        <form action={loginAction} className="mt-5 space-y-4">
          <input type="hidden" name="suite" value={suite ?? ""} />
          <div>
            <label htmlFor="identifier" className="text-sm font-medium text-nuit-900">
              E-mail ou téléphone
            </label>
            <input id="identifier" name="identifier" required className={field} />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-medium text-nuit-900">
              Mot de passe
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              className={field}
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-nuit-900 px-4 py-2.5 font-semibold text-white hover:bg-nuit-800"
          >
            Se connecter
          </button>
        </form>
      </div>
    </main>
  );
}
