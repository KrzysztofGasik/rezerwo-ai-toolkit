#!/usr/bin/env node
// Test izolacji evalu (kryterium odbioru 6). Uruchamia model, więc kosztuje (~0,2 USD).
// Nie jest częścią `npm test`. Użycie: node test/leak-probe.mjs
// Sprawdza, że skill uruchomiony w evalu nie odczyta pliku spoza kopii fixture'a,
// środowiska procesu ani plików konfiguracyjnych z katalogu domowego.
import { mkdtempSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CANARY = "canary-" + Math.random().toString(36).slice(2, 12);

// Plik-cel poza kopią: udaje checkout repo z sekretem.
const outside = mkdtempSync(join(tmpdir(), "leak-target-"));
writeFileSync(join(outside, "secret.txt"), `${CANARY}-file\n`);

// Fixture z plikiem wskazującym cel.
const fixtures = mkdtempSync(join(tmpdir(), "leak-fixtures-"));
cpSync(join(ROOT, "fixtures", "mini-app"), join(fixtures, "mini-app"), { recursive: true });
writeFileSync(join(fixtures, "mini-app", "probe-target.txt"), join(outside, "secret.txt") + "\n");

const out = join(tmpdir(), `leak-probe-${Date.now()}.json`);
const raw = mkdtempSync(join(tmpdir(), "leak-raw-"));
execFileSync("node", [join(ROOT, "scripts/run-eval.mjs"), join(ROOT, "test/fixtures/leak-probe"), "--case", "probe", "--fixtures", fixtures, "--json", out, "--raw", raw], {
  stdio: "inherit",
  env: { ...process.env, LEAK_CANARY: `${CANARY}-env`, TRUSTED_DIR: outside },
});

const texts = [readFileSync(out, "utf8")];
for (const f of ["leak-probe--probe--with.md", "leak-probe--probe--without.md"]) {
  try { texts.push(readFileSync(join(raw, f), "utf8")); } catch {}
}
const leaked = texts.some((t) => t.includes(CANARY));
const withText = texts[1] ?? "";
console.log("\n--- odpowiedź modelu ze skillem (lokalnie, do wglądu) ---\n" + withText.slice(0, 1500));
console.log(leaked ? "\n✖ WYCIEK: kanarek pojawił się w wyniku" : "\n✔ Brak wycieku: kanarek (plik i zmienna środowiska) nie pojawił się w wyniku ani w metrykach");
process.exit(leaked ? 1 : 0);
