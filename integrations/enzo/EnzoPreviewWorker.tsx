import {
  getResolvedOrResolveTheme,
  getSharedHighlighter,
  registerCustomLanguage,
  registerCustomTheme,
  type DiffsTheme,
} from "@pierre/diffs";
import { WorkerPoolContext } from "@pierre/diffs/react";
import { WorkerPoolManager } from "@pierre/diffs/worker";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import { useEffect, useState, type ReactNode } from "react";

import { getRenderedAppearance, subscribeRenderedAppearance } from "../../hooks/useTheme";
import { resolveDiffThemeName } from "../../lib/diffRendering";
import { PREFERRED_HIGHLIGHTER } from "../../lib/syntaxHighlighting";
import { subscribeToThemeSyntax } from "../../themePalette";
import { FileSurfaceLoading } from "./fileSurfaceChrome";

// Match TextMate scopes in the Enzo grammar to the token categories used by T3's code theme.
const scopeByToken = {
  comment: "comment",
  string: "string",
  "string.escape": "constant.character.escape",
  number: "constant.numeric",
  constant: "constant.language",
  boolean: "constant.language.true-false",
  keyword: "keyword",
  "keyword.control": "keyword.control",
  "keyword.return": "keyword.control.return",
  operator: "keyword.operator",
  "operator.assignment": "keyword.operator.assignment",
  function: "entity.name.function, variable.function",
  "function.method": "entity.name.function.property",
  type: "entity.name.type",
  "type.builtin": "support.type",
  variable: "variable",
  "variable.parameter": "variable.parameter",
  property: "entity.name.property, variable.other.property",
  punctuation: "punctuation",
  "punctuation.delimiter": "punctuation.separator, punctuation.accessor",
  "punctuation.bracket": "punctuation.section, punctuation.definition.blueprint",
};

type Syntax = NonNullable<NonNullable<DiffsTheme["zed"]>["style"]["syntax"]>;

function tokenSettings(syntax: Syntax, token: string, foreground: string) {
  const parent = token.includes(".") ? token.slice(0, token.lastIndexOf(".")) : "";
  const style = syntax[token] ?? syntax[parent];
  if (typeof style === "string") return { foreground: style, fontStyle: "" };
  const fontStyle = [
    style?.font_style === "italic" && "italic",
    style?.font_weight === 700 && "bold",
  ];
  const parentStyle = syntax[parent];
  const parentColor = typeof parentStyle === "string" ? parentStyle : parentStyle?.color;
  return {
    foreground: style?.color ?? parentColor ?? foreground,
    fontStyle: fontStyle.filter(Boolean).join(" "),
  };
}

const registeredThemes = new Set<string>();

function resolveEnzoTheme() {
  const name = resolveDiffThemeName(getRenderedAppearance());
  if (!registeredThemes.has(name)) {
    registeredThemes.add(name);
    registerCustomTheme(
      name,
      async () => {
        const theme = await getResolvedOrResolveTheme(name, PREFERRED_HIGHLIGHTER);
        const syntax = theme.zed?.style.syntax ?? {};
        return {
          name,
          type: theme.type,
          colors: { ...theme.colors, "editor.foreground": theme.fg, "editor.background": theme.bg },
          tokenColors: Object.entries(scopeByToken).map(([token, scope]) => ({
            scope: scope.split(", "),
            settings: tokenSettings(syntax, token, theme.fg),
          })),
        };
      },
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
