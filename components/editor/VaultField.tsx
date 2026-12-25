"use client";

import { Field } from "./TopicForm";
import { VaultIcon } from "@/components/ui/VaultIcon";
import { slugify } from "@/lib/topic-draft";
import type { NewVault } from "@/lib/topic-store";
import type { Vault } from "@/lib/types";

/** Wybór sekcji: jedna z istniejących albo nowa, zakładana razem z tematem. */
export interface VaultChoice {
  /** id sekcji, „new" dla nowej, pusty = jeszcze nie wybrana */
  id: string;
  name: string;
  level: string;
  icon: string;
}

export const NO_VAULT: VaultChoice = { id: "", name: "", level: "", icon: "BookOpen" };

const ICONS: Array<[icon: string, label: string]> = [
  ["BookOpen", "Księga"],
  ["Globe", "Globus"],
  ["Languages", "Pióro"],
  ["Brain", "Sowa"],
  ["Compass", "Róża wiatrów"],
  ["Palette", "Paleta"],
  ["Music", "Lira"],
  ["Landmark", "Świątynia"],
  ["Crown", "Korona"],
  ["Wine", "Winogrona"],
  ["TrendingUp", "Monety"],
  ["FileSpreadsheet", "Liczydło"],
  ["Trophy", "Puchar"],
  ["Plane", "Samolot"],
  ["Spade", "Pik"],
];

const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pl") === b.trim().toLocaleLowerCase("pl");

export function vaultProblem(c: VaultChoice, vaults: readonly Vault[]): string | null {
  if (!c.id) return "Wybierz sekcję.";
  if (c.id !== "new") return null;
  if (!c.name.trim()) return "Nazwij nową sekcję.";
  return vaults.some((v) => same(v.name, c.name)) ? "Taka sekcja już jest na liście." : null;
}

export function vaultName(c: VaultChoice, vaults: readonly Vault[]): string {
  return c.id === "new" ? c.name.trim() : vaults.find((v) => v.id === c.id)?.name ?? "";
}

/** Wybór w postaci, którą przyjmuje zapis tematu. */
export function vaultTarget(c: VaultChoice, vaults: readonly Vault[]): string | NewVault {
  if (c.id !== "new") return c.id;
  return {
    slug: slugify(c.name, vaults.map((v) => v.slug)),
    name: c.name.trim(),
    level: c.level.trim(),
    icon: c.icon,
    color: "gold",
    order: Math.max(0, ...vaults.map((v) => v.order ?? 0)) + 1,
  };
}

export function VaultField({
  vaults,
  value,
  onChange,
  problem,
}: {
  vaults: readonly Vault[];
  value: VaultChoice;
  onChange: (next: VaultChoice) => void;
  problem: string | null;
}) {
  const fresh = value.id === "new";
  return (
    <>
      <Field label="Sekcja" error={fresh ? null : problem}>
        {(f) => (
          <select
            {...f}
            className="input"
            value={value.id}
            onChange={(e) => onChange({ ...value, id: e.target.value })}
          >
            <option value="">Wybierz z listy</option>
            {vaults.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
            <option value="new">Nowa sekcja</option>
          </select>
        )}
      </Field>
      {fresh && (
        <>
          <Field label="Nazwa sekcji" error={problem}>
            {(f) => (
              <input
                {...f}
                className="input"
                value={value.name}
                onChange={(e) => onChange({ ...value, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Dopisek (opcjonalnie)" hint="Poziom albo cel, na przykład B1+ lub Obycie.">
            {(f) => (
              <input
                {...f}
                className="input"
                value={value.level}
                onChange={(e) => onChange({ ...value, level: e.target.value })}
              />
            )}
          </Field>
          <fieldset>
            <legend className="field-label">Znak na grzbiecie</legend>
            <div className="icon-pick">
              {ICONS.map(([icon, label]) => (
                <label key={icon} title={label}>
                  <input
                    type="radio"
                    name="vault-icon"
                    className="sr-only"
                    checked={value.icon === icon}
                    onChange={() => onChange({ ...value, icon })}
                  />
                  <VaultIcon name={icon} className="w-6 h-6" />
                  <span className="sr-only">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </>
  );
}
