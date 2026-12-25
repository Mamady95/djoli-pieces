"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Sélecteur de véhicule : marque → modèle → motorisation.
 *
 * C'est le parcours principal d'un particulier qui ne connaît pas la référence
 * de sa pièce. Tant que la motorisation n'est pas choisie, on ne peut pas
 * garantir la compatibilité, donc on ne lance pas la recherche.
 */

export type PickerMake = {
  id: string;
  name: string;
  models: Array<{
    id: string;
    name: string;
    yearFrom: number | null;
    yearTo: number | null;
    engines: Array<{ id: string; name: string; fuel: string; powerHp: number | null }>;
  }>;
};

export function VehiclePicker({ makes }: { makes: PickerMake[] }) {
  const router = useRouter();
  const [makeId, setMakeId] = useState("");
  const [modelId, setModelId] = useState("");
  const [engineId, setEngineId] = useState("");

  const make = makes.find((candidate) => candidate.id === makeId);
  const model = make?.models.find((candidate) => candidate.id === modelId);

  const select =
    "w-full rounded-xl bg-white px-3 py-3 text-sm text-nuit-900 ring-1 ring-nuit-200 focus:ring-2 focus:ring-ambre-400 disabled:bg-nuit-50 disabled:text-nuit-400";

  return (
    <div className="grid gap-2 sm:grid-cols-4">
      <select
        aria-label="Marque"
        className={select}
        value={makeId}
        onChange={(event) => {
          setMakeId(event.target.value);
          setModelId("");
          setEngineId("");
        }}
      >
        <option value="">Marque</option>
        {makes.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name}
          </option>
        ))}
      </select>

      <select
        aria-label="Modèle"
        className={select}
        value={modelId}
        disabled={!make}
        onChange={(event) => {
          setModelId(event.target.value);
          setEngineId("");
        }}
      >
        <option value="">Modèle</option>
        {make?.models.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name}
            {candidate.yearFrom ? ` (${candidate.yearFrom}–${candidate.yearTo ?? "…"})` : ""}
          </option>
        ))}
      </select>

      <select
        aria-label="Motorisation"
        className={select}
        value={engineId}
        disabled={!model}
        onChange={(event) => setEngineId(event.target.value)}
      >
        <option value="">Motorisation</option>
        {model?.engines.map((engine) => (
          <option key={engine.id} value={engine.id}>
            {engine.name} · {engine.fuel}
            {engine.powerHp ? ` · ${engine.powerHp} ch` : ""}
          </option>
        ))}
      </select>

      <button
        type="button"
        disabled={!engineId}
        onClick={() => router.push(`/recherche?moteur=${engineId}`)}
        className="rounded-xl bg-nuit-900 px-4 py-3 text-sm font-semibold text-white hover:bg-nuit-800 disabled:bg-nuit-200 disabled:text-nuit-400"
      >
        Voir les pièces
      </button>
    </div>
  );
}
