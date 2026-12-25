import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { slowJson } from "@/lib/slow-json";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("odpowiedź, na którą długo się czeka", () => {
  it("odzywa się od razu i nie milknie na dłużej niż 10 sekund", async () => {
    let finish = (_: object) => {};
    const res = slowJson(() => new Promise<object>((done) => (finish = done)));
    const reader = res.body!.getReader();
    const next = async () => new TextDecoder().decode((await reader.read()).value);

    expect(await next()).toBe("\n");
    for (let i = 0; i < 8; i++) {
      const beat = next();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await beat).toBe("\n");
    }
    finish({ suggestion: "gotowe" });
    expect(await next()).toBe('{"suggestion":"gotowe"}');
    expect((await reader.read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("całość z pustymi liniami nadal jest poprawnym JSON-em", async () => {
    const res = slowJson(async () => {
      await vi.advanceTimersByTimeAsync(35_000);
      return { code: "timeout" };
    });
    const text = await res.text();
    expect(text).toMatch(/^\n{4}\{/);
    expect(JSON.parse(text)).toEqual({ code: "timeout" });
  });

  it("gdy przeglądarka odejdzie, przerywa pracę i milknie, nawet jeśli praca trwa dalej", async () => {
    let signal: AbortSignal | undefined;
    const res = slowJson((s) => {
      signal = s;
      return new Promise<object>(() => {});
    });
    await res.body!.cancel();
    expect(signal?.aborted).toBe(true);
    // Pusta linia wysłana do zamkniętej odpowiedzi wywróciłaby cały serwer.
    expect(vi.getTimerCount()).toBe(0);
  });
});
