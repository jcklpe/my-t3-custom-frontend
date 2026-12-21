import type { DiffsHighlighter } from "@pierre/diffs";
import type { HighlighterCore } from "shiki/core";

import { getSyntaxHighlighterPromise } from "../../lib/syntaxHighlighting";
import { loadEnzoTextMateTheme } from "./enzoTextMateTheme";

let corePromise: Promise<HighlighterCore> | undefined;
const themedHighlighters = new Map<string, Promise<HighlighterCore | DiffsHighlighter>>();

async function createEnzoHighlighter() {
  const [{ createHighlighterCore }, { createOnigurumaEngine }, { default: grammar }] =
    await Promise.all([
      import("shiki/core"),
      import("shiki/engine/oniguruma"),
      import("./enzo.tmLanguage.json"),
    ]);
  // Pierre allows one backend per thread. Keep this Shiki instance independent of T3's Highlights instance.
  return createHighlighterCore({
    engine: createOnigurumaEngine(import("shiki/wasm")),
    langs: [{ ...grammar, name: "enzo" }],
    themes: [],
  });
}

export function getEnzoChatHighlighter(themeName: string) {
  const cached = themedHighlighters.get(themeName);
  if (cached) return cached;
  corePromise ??= createEnzoHighlighter().catch((error: unknown) => {
    corePromise = undefined;
    throw error;
  });
  const promise = Promise.all([corePromise, loadEnzoTextMateTheme(themeName)])
    .then(([core, theme]) => {
      core.loadThemeSync(theme);
      return core;
    })
    .catch((error: unknown) => {
      console.warn("Could not load Enzo highlighting in chat.", error);
      return getSyntaxHighlighterPromise("text");
    });
  themedHighlighters.set(themeName, promise);
  return promise;
}
