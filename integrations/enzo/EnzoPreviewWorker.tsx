import {
  getSharedHighlighter,
  registerCustomLanguage,
  registerCustomTheme,
} from "@pierre/diffs";
import { WorkerPoolContext } from "@pierre/diffs/react";
import { WorkerPoolManager } from "@pierre/diffs/worker";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import { useEffect, useState, type ReactNode } from "react";

import { getRenderedAppearance, subscribeRenderedAppearance } from "../../hooks/useTheme";
import { resolveDiffThemeName } from "../../lib/diffRendering";
import { PREFERRED_HIGHLIGHTER } from "../../lib/syntaxHighlighting";
import { subscribeToThemeSyntax } from "../../themePalette";
import { loadEnzoTextMateTheme } from "./enzoTextMateTheme";
import { FileSurfaceLoading } from "./fileSurfaceChrome";

const registeredThemes = new Set<string>();

function resolveEnzoTheme() {
  const name = resolveDiffThemeName(getRenderedAppearance());
  if (!registeredThemes.has(name)) {
    registeredThemes.add(name);
    registerCustomTheme(
      name,
      () => loadEnzoTextMateTheme(name),
      "textmate",
    );
  }
  return name;
}

export function isEnzoSource(path: string | undefined): boolean {
  return path?.toLowerCase().endsWith(".enzo") ?? false;
}

registerCustomLanguage(
  "enzo",
  async () => {
    const { default: grammar } = await import("./enzo.tmLanguage.json");
    return { default: [{ ...grammar, name: "enzo" }] };
  },
  ["enzo", "ENZO"],
);
export function EnzoPreviewWorker({ children }: { children?: ReactNode }) {
  const [readyPool, setReadyPool] = useState<WorkerPoolManager | null>();
  useEffect(() => {
    let disposed = false;
    let pool: WorkerPoolManager | undefined;
    let unsubscribeAppearance: (() => void) | undefined;
    let unsubscribeSyntax: (() => void) | undefined;

    void (async () => {
      // Pierre keeps one highlighter per execution context. Use T3's highlighter on the renderer and TextMate in the Enzo worker.
      await getSharedHighlighter({
        themes: [resolveEnzoTheme()],
        langs: [],
        preferredHighlighter: PREFERRED_HIGHLIGHTER,
      });
      if (disposed) return;
      pool = new WorkerPoolManager(
        { workerFactory: () => new DiffsWorker(), poolSize: 1 },
        {
          theme: resolveEnzoTheme(),
          langs: ["enzo"],
          preferredHighlighter: "shiki-wasm",
          useTokenTransformer: true,
          tokenizeMaxLineLength: 1_000,
        },
      );
      await pool.initialize(["enzo"]);
      if (disposed) return;

      const activePool = pool;
      const applyTheme = () => {
        const theme = resolveEnzoTheme();
        void activePool.setRenderOptions({ theme }).catch((error: unknown) => {
          console.error("Could not update the Enzo preview theme.", error);
        });
      };
      unsubscribeAppearance = subscribeRenderedAppearance(applyTheme);
      unsubscribeSyntax = subscribeToThemeSyntax(applyTheme);
      applyTheme();
      setReadyPool(pool);
    })().catch((error: unknown) => {
      if (disposed) return;
      console.error("Could not start the Enzo preview highlighter.", error);
      setReadyPool(null);
    });

    return () => {
      disposed = true;
      unsubscribeAppearance?.();
      unsubscribeSyntax?.();
      pool?.terminate();
    };
  }, []);

  if (readyPool === undefined) return <FileSurfaceLoading />;
  return <WorkerPoolContext value={readyPool ?? undefined}>{children}</WorkerPoolContext>;
}
