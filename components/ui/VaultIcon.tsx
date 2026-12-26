import { VAULT_SIGNS } from "@/components/ui/vault-signs";

/** Znak sekcji. Stoi zawsze obok jej nazwy, więc czytnik ekranu go pomija. */
export function VaultIcon({
  name,
  className = "w-5 h-5",
}: {
  name: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden>
      <path d={VAULT_SIGNS[name] ?? VAULT_SIGNS.BookOpen} />
    </svg>
  );
}
