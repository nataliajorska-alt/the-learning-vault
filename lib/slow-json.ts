/** Odpowiedź JSON, na którą czeka się dłużej niż chwilę.
 *
 *  Safari potrafi zerwać połączenie, w którym przez minutę nic nie przyszło.
 *  Dlatego co kilka sekund wychodzi pusta linia, którą `JSON.parse` pomija. Status
 *  200 idzie od razu, zanim wiadomo, czy się udało, więc niepowodzenie opisuje pole
 *  `code`. */

const BEAT_MS = 10_000;

export function slowJson(work: (signal: AbortSignal) => Promise<object>): Response {
  const left = new AbortController();
  const encoder = new TextEncoder();
  let beat: ReturnType<typeof setInterval> | undefined;

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send("\n");
      beat = setInterval(() => send("\n"), BEAT_MS);
      try {
        const result = await work(left.signal);
        if (left.signal.aborted) return;
        send(JSON.stringify(result));
        controller.close();
      } finally {
        clearInterval(beat);
      }
    },
    // Przeglądarka odeszła. Vercel domyślnie o tym nie mówi i tam praca po prostu
    // dobiega końca.
    cancel() {
      clearInterval(beat);
      left.abort();
    },
  });

  return new Response(body, {
    headers: {
      // Nie "application/json", bo ten typ serwery ściskają, a kompresja potrafi
      // przetrzymać pojedyncze puste linie.
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
    },
  });
}
