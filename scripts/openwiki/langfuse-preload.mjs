// Ładowany przez NODE_OPTIONS="--import …" przed OpenWiki w workflow openwiki.
// Każde wywołanie LangChain z OpenWiki trafia do Langfuse jako ślad (OTLP HTTP).
// Zmienne: LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_HOST (domyślnie https://cloud.langfuse.com).
// Bez kluczy nic nie włącza – OpenWiki działa bez śledzenia.
// Wzorzec z yo (runtime/openwiki/trace-preload.mjs).
import { createRequire } from "node:module";

const env = process.env;

if (env.LANGFUSE_PUBLIC_KEY && env.LANGFUSE_SECRET_KEY) {
  // Z tego pliku, żeby pakiety były tymi samymi instancjami, które ładuje openwiki.
  const require = createRequire(import.meta.url);
  const { NodeSDK } = require("@opentelemetry/sdk-node");
  const { LangfuseSpanProcessor } = require("@langfuse/otel");

  const sdk = new NodeSDK({
    spanProcessors: [
      new LangfuseSpanProcessor({
        baseUrl: (env.LANGFUSE_HOST || "https://cloud.langfuse.com").replace(/\/$/, ""),
        // Osobny proces generowania: zostaw spany LangGraph, które domyślny filtr odrzuca.
        shouldExportSpan: () => true,
        exportMode: "immediate",
      }),
    ],
  });
  sdk.start();

  // LangChain sam nie tworzy spanów OTel, a hook konfiguracji (registerConfigureHook) żyje
  // w AsyncLocalStorage i nie sięga modułu głównego z preloadu. Dlatego handler Langfuse
  // dokładamy do każdego CallbackManagera. Importy ESM muszą być tymi samymi instancjami co w openwiki.
  const { CallbackManager } = await import("@langchain/core/callbacks/manager");
  const { CallbackHandler } = await import("@langfuse/langchain");
  // Sesja = przebieg workflow, więc wszystkie strony jednej generacji są razem.
  const handler = new CallbackHandler({
    tags: ["openwiki"],
    sessionId: env.GITHUB_RUN_ID ? `openwiki-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT ?? 1}` : undefined,
    traceMetadata: { ref: env.GITHUB_REF_NAME, head_sha: env.GITHUB_SHA, run_id: env.GITHUB_RUN_ID },
  });
  const configureSync = CallbackManager._configureSync.bind(CallbackManager);
  CallbackManager._configureSync = (...args) => {
    const manager = configureSync(...args) ?? new CallbackManager();
    if (!manager.handlers.includes(handler)) manager.addHandler(handler, true);
    return manager;
  };

  let done = false;
  process.on("beforeExit", async () => {
    if (done) return;
    done = true;
    await sdk.shutdown();
  });
}
