import {
  getResolvedOrResolveTheme,
  getSharedHighlighter,
  registerCustomLanguage,
  registerCustomTheme,
} from "@pierre/diffs";
import { WorkerPoolContext } from "@pierre/diffs/react";
import { WorkerPoolManager } from "@pierre/diffs/worker";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import { useEffect, useState, type ReactNode } from "react";

import enzoTheme from "./enzo-theme.json";
import { FileSurfaceLoading } from "./fileSurfaceChrome";

export const ENZO_THEME_NAME = "t3-enzo-preview";
const enzoColors = enzoTheme.colors;

export const ENZO_PREVIEW_CSS = `
[data-file], [data-virtualizer-buffer] {
  --code-background: ${enzoColors["editor.background"]};
  --code-foreground: ${enzoColors["editor.foreground"]};
  color-scheme: dark;
}
`;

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
registerCustomTheme(ENZO_THEME_NAME, async () => ({
  ...enzoTheme,
  name: ENZO_THEME_NAME,
  type: "dark",
}));

// Pierre keeps a single highlighter per execution context. The worker uses TextMate, while the renderer can still draw plain code with the right colors before or without a worker result.
registerCustomTheme(
  ENZO_THEME_NAME,
  async () => {
    const base = await getResolvedOrResolveTheme("pierre-dark", "highlights");
    if (!base.zed) throw new Error("Pierre dark has no Highlights palette.");
    return { ...base.zed, style: { ...base.zed.style, ...enzoColors } };
  },
  "zed",
);

export function EnzoPreviewWorker({ children }: { children?: ReactNode }) {
  const [readyPool, setReadyPool] = useState<WorkerPoolManager | null>();
  useEffect(() => {
    let disposed = false;
    let pool: WorkerPoolManager | undefined;

    void (async () => {
      await getSharedHighlighter({
        themes: [ENZO_THEME_NAME],
        langs: [],
        preferredHighlighter: "highlights",
      });
      if (disposed) return;
      pool = new WorkerPoolManager(
        { workerFactory: () => new DiffsWorker(), poolSize: 1 },
        {
          theme: ENZO_THEME_NAME,
          langs: ["enzo"],
          preferredHighlighter: "shiki-wasm",
          useTokenTransformer: true,
          tokenizeMaxLineLength: 1_000,
        },
      );
      await pool.initialize(["enzo"]);
      if (!disposed) setReadyPool(pool);
    })().catch((error: unknown) => {
      if (disposed) return;
      console.error("Could not start the Enzo preview highlighter.", error);
      setReadyPool(null);
    });

    return () => {
      disposed = true;
      pool?.terminate();
    };
  }, []);

  if (readyPool === undefined) return <FileSurfaceLoading />;
  return <WorkerPoolContext value={readyPool ?? undefined}>{children}</WorkerPoolContext>;
}
