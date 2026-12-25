export function SearchForm({
  defaultQuery = "",
  size = "normal",
}: {
  defaultQuery?: string;
  size?: "normal" | "large";
}) {
  const large = size === "large";
  return (
    <form action="/recherche" className="flex w-full gap-2">
      <input
        type="search"
        name="q"
        defaultValue={defaultQuery}
        placeholder="Référence, nom de pièce ou marque — ex. 90915-YZZE1"
        aria-label="Rechercher une pièce"
        className={`reference w-full rounded-xl bg-white text-nuit-900 ring-1 ring-nuit-200 placeholder:text-nuit-400 focus:ring-2 focus:ring-ambre-400 ${
          large ? "px-4 py-4 text-base" : "px-3 py-2.5 text-sm"
        }`}
      />
      <button
        type="submit"
        className={`shrink-0 rounded-xl bg-ambre-400 font-semibold text-nuit-900 hover:bg-ambre-500 ${
          large ? "px-6 py-4" : "px-4 py-2.5 text-sm"
        }`}
      >
        Chercher
      </button>
    </form>
  );
}
