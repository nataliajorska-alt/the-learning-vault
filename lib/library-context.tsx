"use client";

/** Wspólne, żywe dane całej aplikacji: sekcje, tematy, Errata i karta konta.
 *  Jeden nasłuch na kolekcję na całą wizytę, więc przejście między ekranami
 *  nie zaczyna się od pustych szkieletów. */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Query,
} from "firebase/firestore";
import { useUser } from "./auth-context";
import { getFirebase } from "./firebase";
import type { UserDoc } from "./firestore-data";
import type { Topic, Vault, VaultError } from "./types";

interface Live<T> {
  data: T[] | null;
  /** pusto, ale tylko według pamięci urządzenia; serwer jeszcze tego nie potwierdził */
  unconfirmedEmpty: boolean;
  failed: boolean;
}

const EMPTY: Live<never> = { data: null, unconfirmedEmpty: false, failed: false };

/** Nasłuch zapytania. Pusty wynik z samej pamięci urządzenia nie udaje pustej
 *  biblioteki: bez internetu znaczyłby „nie wiem", a nie „nic tu nie ma". */
function useLive<T>(make: (() => Query<DocumentData>) | null, key: string): Live<T> {
  const [state, setState] = useState<Live<T>>(EMPTY);

  useEffect(() => {
    if (!make) {
      setState(EMPTY);
      return;
    }
    let first = true;
    return onSnapshot(
      make(),
      { includeMetadataChanges: true },
      (snap) => {
        const unconfirmed = snap.empty && snap.metadata.fromCache;
        const changed = first || snap.docChanges().length > 0;
        first = false;
        setState((prev) => {
          if (unconfirmed && prev.data === null) {
            return prev.unconfirmedEmpty ? prev : { ...EMPTY, unconfirmedEmpty: true };
          }
          if (!changed && prev.data !== null && !prev.failed) {
            // zmieniły się tylko metadane, ekran nie musi się przerysować
            return prev;
          }
          return {
            data: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T),
            unconfirmedEmpty: false,
            failed: false,
          };
        });
      },
      (err) => {
        console.error(`Nasłuch ${key} przerwany`, err);
        setState((prev) => ({ ...prev, failed: true }));
      }
    );
    // `make` powstaje od nowa przy każdym renderze; o wymianie decyduje klucz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}

const VaultsCtx = createContext<Vault[] | null>(null);
const TopicsCtx = createContext<Topic[] | null>(null);
const ErrorsCtx = createContext<VaultError[] | null>(null);
const UserDocCtx = createContext<UserDoc | null>(null);

interface LibraryStatus {
  /** któryś nasłuch padł (uprawnienia, limit, usterka serwera) */
  failed: boolean;
  /** pierwsza wizyta na tym urządzeniu bez internetu: nie ma czego pokazać */
  offlineEmpty: boolean;
  retry: () => void;
}
const StatusCtx = createContext<LibraryStatus>({
  failed: false,
  offlineEmpty: false,
  retry: () => {},
});

export function LibraryProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const uid = user?.uid ?? null;
  const [round, setRound] = useState(0);
  const key = (name: string) => `${name}:${uid ?? "-"}:${round}`;
  const mine = (name: string) => {
    const { db } = getFirebase();
    return query(collection(db, name), where("userId", "==", uid));
  };

  const vaults = useLive<Vault>(uid ? () => mine("vaults") : null, key("vaults"));
  const topics = useLive<Topic>(uid ? () => mine("topics") : null, key("topics"));
  const errors = useLive<VaultError>(
    uid ? () => query(mine("errors"), where("status", "==", "active")) : null,
    key("errors")
  );

  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  useEffect(() => {
    if (!uid) {
      setUserDoc(null);
      return;
    }
    const { db } = getFirebase();
    return onSnapshot(
      doc(db, "users", uid),
      (snap) => setUserDoc(snap.exists() ? (snap.data() as UserDoc) : null),
      (err) => console.error("Nasłuch konta przerwany", err)
    );
  }, [uid, round]);

  const sortedVaults = useMemo(
    () => vaults.data && [...vaults.data].sort((a, b) => a.order - b.order),
    [vaults.data]
  );
  const sortedErrors = useMemo(
    () =>
      errors.data &&
      [...errors.data].sort((a, b) => (b.timesWrong ?? 0) - (a.timesWrong ?? 0)),
    [errors.data]
  );

  const failed = vaults.failed || topics.failed || errors.failed;
  const offlineEmpty = vaults.data === null && vaults.unconfirmedEmpty;
  const status = useMemo(
    () => ({ failed, offlineEmpty, retry: () => setRound((n) => n + 1) }),
    [failed, offlineEmpty]
  );

  return (
    <StatusCtx.Provider value={status}>
      <UserDocCtx.Provider value={userDoc}>
        <VaultsCtx.Provider value={sortedVaults}>
          <ErrorsCtx.Provider value={sortedErrors}>
            <TopicsCtx.Provider value={topics.data}>{children}</TopicsCtx.Provider>
          </ErrorsCtx.Provider>
        </VaultsCtx.Provider>
      </UserDocCtx.Provider>
    </StatusCtx.Provider>
  );
}

/** Sekcje w kolejności regału. null = jeszcze się ładują. */
export function useVaults(): Vault[] | null {
  return useContext(VaultsCtx);
}

export function useVaultBySlug(slug: string): Vault | null | undefined {
  const vaults = useVaults();
  if (!vaults) return undefined;
  return vaults.find((v) => v.slug === slug) ?? null;
}

/** Tematy, wszystkie albo z jednej sekcji. null = jeszcze się ładują. */
export function useTopics(vaultId?: string): Topic[] | null {
  const topics = useContext(TopicsCtx);
  return useMemo(
    () =>
      !topics || !vaultId ? topics : topics.filter((t) => t.vaultId === vaultId),
    [topics, vaultId]
  );
}

/** Aktywne wpisy Erraty, od najczęściej mylonych. null = jeszcze się ładują. */
export function useErrors(): VaultError[] | null {
  return useContext(ErrorsCtx);
}

export function useUserDoc(): UserDoc | null {
  return useContext(UserDocCtx);
}

export function useLibraryStatus(): LibraryStatus {
  return useContext(StatusCtx);
}
