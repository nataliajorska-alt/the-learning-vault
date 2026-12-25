"use client";

import "./editor.css";

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronDown, Plus, Trash2, Undo2, X } from "lucide-react";
import { plPlural } from "@/lib/plural";
import { isClosed, OPTION_LETTERS, QUESTION_TYPE_LABEL } from "@/lib/question-format";
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  newQuestion,
  questionProblem,
  type QuestionDraft,
  type TopicDraft,
} from "@/lib/topic-draft";
import type { QuestionType } from "@/lib/types";

/** Pole z etykietą i podpowiedzią, spięte dla czytnika ekranu. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (ids: FieldProps) => ReactNode;
}) {
  const id = useId();
  const described = [hint ? `${id}-h` : "", error ? `${id}-e` : ""].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {error && (
        <span className="field-error" id={`${id}-e`}>
          {error}
        </span>
      )}
      {children({
        id,
        ...(described ? { "aria-describedby": described } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {hint && (
        <span className="field-hint" id={`${id}-h`}>
          {hint}
        </span>
      )}
    </div>
  );
}

type FieldProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/** Pole na dłuższy tekst: zaczyna od podanej liczby linii i rośnie razem z treścią. */
const Area = forwardRef<
  HTMLTextAreaElement,
  { field: FieldProps; rows: number; value: string; onText: (text: string) => void }
>(function Area({ field, rows, value, onText }, ref) {
  return (
    <textarea
      {...field}
      ref={ref}
      className="input"
      rows={rows}
      style={{ "--rows": rows } as CSSProperties}
      value={value}
      onChange={(e) => onText(e.target.value)}
    />
  );
});

/** Wspólny formularz tematu: nowego, zaproponowanego przez AI i poprawianego. */
export function TopicForm({
  draft,
  onChange,
  showProblems,
  focusOn,
  before,
}: {
  draft: TopicDraft;
  onChange: (next: TopicDraft) => void;
  /** braki pokazujemy dopiero po pierwszej próbie zapisu */
  showProblems: boolean;
  /** „title", „questions" albo klucz pytania, do którego trzeba przejść;
   *  `n` pozwala wskazać to samo miejsce drugi raz */
  focusOn: { where: string; n: number } | null;
  /** pola na samym początku, np. wybór sekcji nowego tematu */
  before?: ReactNode;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<TopicDraft>) => onChange({ ...draft, ...patch });
  const titleMissing = showProblems && !draft.title.trim();

  useEffect(() => {
    if (focusOn?.where === "title") titleRef.current?.focus();
  }, [focusOn]);

  return (
    <div className="editor-form">
      <section className="slip editor-part" id="tresc">
        <h2 className="section-title">Treść</h2>
        {before}
        <Field label="Tytuł" error={titleMissing ? "Nadaj tematowi tytuł." : null}>
          {(f) => (
            <input
              {...f}
              ref={titleRef}
              className="input editor-title-input"
              value={draft.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          )}
        </Field>
        <Field
          label="W skrócie"
          hint="Dwa lub trzy zdania. Widać je na karcie tematu i na początku teorii."
        >
          {(f) => (
            <Area field={f} rows={3} value={draft.summary} onText={(text) => set({ summary: text })} />
          )}
        </Field>
        <Field
          label="Teoria"
          hint="Pusta linia zaczyna nowy akapit, myślnik na początku linii tworzy listę, a krótka linia zakończona dwukropkiem staje się śródtytułem."
        >
          {(f) => (
            <Area field={f} rows={14} value={draft.theory} onText={(text) => set({ theory: text })} />
          )}
        </Field>
        <Field
          label="Pojęcia (opcjonalnie)"
          hint="Po jednym w linii, najwyżej sześć. Pomagają znaleźć temat w wyszukiwarce."
        >
          {(f) => (
            <Area field={f} rows={3} value={draft.concepts} onText={(text) => set({ concepts: text })} />
          )}
        </Field>
        <ImageFields draft={draft} set={set} />
      </section>

      <Questions
        questions={draft.questions}
        onChange={(questions) => set({ questions })}
        showProblems={showProblems}
        focusOn={focusOn}
      />

      <section className="slip editor-part" id="salon">
        <h2 className="section-title">Zdania do Salonu</h2>
        <Field
          label="Na start"
          hint="Dwa lub trzy zdania, którymi da się otworzyć temat w rozmowie. Puste pole trzyma temat z dala od Salonu."
        >
          {(f) => (
            <Area field={f} rows={3} value={draft.salon.short} onText={(text) => set({ salon: { ...draft.salon, short: text } })} />
          )}
        </Field>
        <Field label="Rozwinięcie" hint="Co dodać, gdy ktoś dopyta.">
          {(f) => (
            <Area field={f} rows={4} value={draft.salon.expand} onText={(text) => set({ salon: { ...draft.salon, expand: text } })} />
          )}
        </Field>
        <Field label="Pułapka" hint="Czego lepiej nie mówić.">
          {(f) => (
            <Area field={f} rows={2} value={draft.salon.trap} onText={(text) => set({ salon: { ...draft.salon, trap: text } })} />
          )}
        </Field>
      </section>
    </div>
  );
}

function ImageFields({
  draft,
  set,
}: {
  draft: TopicDraft;
  set: (patch: Partial<TopicDraft>) => void;
}) {
  const url = draft.imageUrl.trim();
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <>
      <Field
        label="Adres ilustracji (opcjonalnie)"
        hint="Adres zaczynający się od https:// albo plik z folderu public/art, na przykład /art/leonardo-mona-lisa.jpg."
        error={url && broken === url ? "Pod tym adresem nie ma obrazu." : null}
      >
        {(f) => (
          <input
            {...f}
            className="input"
            inputMode="url"
            value={draft.imageUrl}
            onChange={(e) => set({ imageUrl: e.target.value })}
          />
        )}
      </Field>
      {url && (
        <>
          <Field label="Podpis ilustracji" hint="Autor, tytuł, rok, miejsce.">
            {(f) => (
              <input
                {...f}
                className="input"
                value={draft.imageCaption}
                onChange={(e) => set({ imageCaption: e.target.value })}
              />
            )}
          </Field>
          {broken !== url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={draft.imageCaption || "Podgląd ilustracji"}
              className="editor-image"
              onError={() => setBroken(url)}
            />
          )}
        </>
      )}
    </>
  );
}

const TYPES = Object.keys(QUESTION_TYPE_LABEL) as QuestionType[];

function Questions({
  questions,
  onChange,
  showProblems,
  focusOn,
}: {
  questions: QuestionDraft[];
  onChange: (next: QuestionDraft[]) => void;
  showProblems: boolean;
  focusOn: { where: string; n: number } | null;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const active = questions.filter((q) => !q.removed).length;
  const patch = (key: string, change: Partial<QuestionDraft>) =>
    onChange(questions.map((q) => (q.key === key ? { ...q, ...change } : q)));

  useEffect(() => {
    if (!focusOn || focusOn.where === "title") return;
    if (focusOn.where === "questions") {
      addRef.current?.focus();
      addRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    setOpen((o) => new Set(o).add(focusOn.where));
    setJustAdded(focusOn.where);
  }, [focusOn]);

  function add() {
    const q = newQuestion();
    onChange([...questions, q]);
    setOpen((o) => new Set(o).add(q.key));
    setJustAdded(q.key);
  }

  let n = 0;
  return (
    <section className="slip editor-part" id="pytania">
      <h2 className="section-title">
        {active === 0
          ? "Pytania"
          : `${active} ${plPlural(active, "pytanie", "pytania", "pytań")}`}
      </h2>
      {active === 0 && (
        <p className="editor-note">
          Od czterech do ośmiu wystarczy na dobrą powtórkę. Bez pytań temat da się tylko czytać.
        </p>
      )}
      <ul className="rows">
        {questions.map((q) => {
          if (!q.removed) n += 1;
          return (
            <li key={q.key}>
              {q.removed ? (
                <div className="editor-removed">
                  <span>Usunięte: {q.text.trim() || "puste pytanie"}</span>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => patch(q.key, { removed: false })}
                  >
                    <Undo2 className="w-4 h-4" aria-hidden /> Przywróć
                  </button>
                </div>
              ) : (
                <QuestionItem
                  q={q}
                  n={n}
                  open={open.has(q.key)}
                  onToggle={(isOpen) =>
                    setOpen((o) => {
                      const next = new Set(o);
                      if (isOpen) next.add(q.key);
                      else next.delete(q.key);
                      return next;
                    })
                  }
                  autoFocus={justAdded === q.key}
                  problem={showProblems ? questionProblem(q) : null}
                  patch={(change) => patch(q.key, change)}
                  remove={() =>
                    // Puste, dopiero co dodane pytanie znika od razu: nie ma czego przywracać.
                    !q.id && !q.text.trim()
                      ? onChange(questions.filter((x) => x.key !== q.key))
                      : patch(q.key, { removed: true })
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" ref={addRef} className="btn-paper justify-self-start" onClick={add}>
        <Plus className="w-4 h-4" aria-hidden /> Dodaj pytanie
      </button>
    </section>
  );
}

function QuestionItem({
  q,
  n,
  open,
  onToggle,
  autoFocus,
  problem,
  patch,
  remove,
}: {
  q: QuestionDraft;
  n: number;
  open: boolean;
  onToggle: (open: boolean) => void;
  autoFocus: boolean;
  problem: string | null;
  patch: (change: Partial<QuestionDraft>) => void;
  remove: () => void;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!autoFocus || !open) return;
    textRef.current?.focus();
    textRef.current?.scrollIntoView({ block: "center" });
  }, [autoFocus, open]);

  return (
    <details
      className="editor-q"
      open={open}
      onToggle={(e) => {
        const now = (e.target as HTMLDetailsElement).open;
        if (now !== open) onToggle(now);
      }}
    >
      <summary>
        <ChevronDown className="editor-q-chevron w-5 h-5" aria-hidden />
        <span className="editor-q-text">
          <b>{q.text.trim() || "Nowe pytanie"}</b>
          <span className="meta">
            Pytanie {n}, {QUESTION_TYPE_LABEL[q.type].toLowerCase()}
          </span>
          {problem && !open && <span className="field-error">{problem}</span>}
        </span>
      </summary>
      {open && (
        <div className="editor-q-body">
          {problem && <p className="field-error">{problem}</p>}
          <Field label="Rodzaj pytania">
            {(f) => (
              <select
                {...f}
                className="input"
                value={q.type}
                onChange={(e) => patch({ type: e.target.value as QuestionType })}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {QUESTION_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            label="Treść pytania"
            hint={q.type === "fill" ? "Lukę zaznacz podkreśleniem: ___" : undefined}
          >
            {(f) => (
              <Area ref={textRef} field={f} rows={2} value={q.text} onText={(text) => patch({ text })} />
            )}
          </Field>
          {isClosed(q) ? (
            <Options q={q} n={n} patch={patch} />
          ) : (
            <Field
              label="Wzorcowa odpowiedź"
              hint={
                q.type === "open"
                  ? "AI porówna z nią odpowiedź pisaną własnymi słowami."
                  : "Kilka dobrych wariantów rozdziel ukośnikiem ze spacjami: hacia / para"
              }
            >
              {(f) =>
                q.type === "open" ? (
                  <Area field={f} rows={3} value={q.answer} onText={(text) => patch({ answer: text })} />
                ) : (
                  <input
                    {...f}
                    className="input"
                    value={q.answer}
                    onChange={(e) => patch({ answer: e.target.value })}
                  />
                )
              }
            </Field>
          )}
          <Field label="Wyjaśnienie" hint="Pokazuje się zaraz po odpowiedzi.">
            {(f) => (
              <Area field={f} rows={2} value={q.explanation} onText={(text) => patch({ explanation: text })} />
            )}
          </Field>
          <Field
            label="Ćwiczona umiejętność (opcjonalnie)"
            hint="Ta sama nazwa przy kilku pytaniach pozwala Statystykom wskazać słabe miejsce."
          >
            {(f) => (
              <input
                {...f}
                className="input"
                value={q.skill}
                onChange={(e) => patch({ skill: e.target.value })}
              />
            )}
          </Field>
          <button type="button" className="text-link justify-self-start" onClick={remove}>
            <Trash2 className="w-4 h-4" aria-hidden /> Usuń pytanie
          </button>
        </div>
      )}
    </details>
  );
}

function Options({
  q,
  n,
  patch,
}: {
  q: QuestionDraft;
  n: number;
  patch: (change: Partial<QuestionDraft>) => void;
}) {
  const spot = q.type === "spot_error";
  return (
    <fieldset className="editor-options">
      <legend className="field-label">
        {spot ? "Fragmenty (zaznacz ten z błędem)" : "Odpowiedzi (zaznacz dobrą)"}
      </legend>
      {q.options.map((o, i) => {
        const letter = OPTION_LETTERS[i];
        return (
          <div key={i} className="editor-option">
            <label className="editor-option-pick">
              <input
                type="radio"
                name={`right-${q.key}`}
                checked={q.right === i}
                onChange={() => patch({ right: i })}
              />
              <span className="sr-only">
                {spot ? `Błąd jest we fragmencie ${letter}` : `Dobra odpowiedź to ${letter}`}
              </span>
            </label>
            <input
              className="input"
              value={o}
              aria-label={`${spot ? "Fragment" : "Odpowiedź"} ${letter} w pytaniu ${n}`}
              onChange={(e) =>
                patch({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) })
              }
            />
            {q.options.length > MIN_OPTIONS && (
              <button
                type="button"
                className="editor-option-remove"
                aria-label={`Usuń ${spot ? "fragment" : "odpowiedź"} ${letter}`}
                onClick={() =>
                  patch({
                    options: q.options.filter((_, j) => j !== i),
                    right: q.right === i ? -1 : q.right > i ? q.right - 1 : q.right,
                  })
                }
              >
                <X className="w-5 h-5" aria-hidden />
              </button>
            )}
          </div>
        );
      })}
      {q.options.length < MAX_OPTIONS && (
        <button
          type="button"
          className="text-link justify-self-start"
          onClick={() => patch({ options: [...q.options, ""] })}
        >
          <Plus className="w-4 h-4" aria-hidden /> Dodaj {spot ? "fragment" : "odpowiedź"}
        </button>
      )}
    </fieldset>
  );
}
