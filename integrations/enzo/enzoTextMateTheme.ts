import { getResolvedOrResolveTheme, type DiffsTheme } from "@pierre/diffs";

import { PREFERRED_HIGHLIGHTER } from "../../lib/syntaxHighlighting";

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

export async function loadEnzoTextMateTheme(name: string) {
  const theme = await getResolvedOrResolveTheme(name, PREFERRED_HIGHLIGHTER);
  const syntax = theme.zed?.style.syntax ?? {};
  return {
    name,
    type: theme.type,
    colors: { ...theme.colors, "editor.foreground": theme.fg, "editor.background": theme.bg },
    tokenColors: [
      ...Object.entries(scopeByToken).map(([token, scope]) => ({
        scope: scope.split(", "),
        settings: tokenSettings(syntax, token, theme.fg),
      })),
      { scope: ["punctuation.section.function.enzo"], settings: { foreground: "#5b8dff" } },
      { scope: ["punctuation.section.brackets.enzo"], settings: { foreground: "#4cbdcd" } },
      { scope: ["punctuation.definition.blueprint"], settings: { foreground: "#9687ff" } },
      { scope: ["entity.name.property.blueprint.enzo"], settings: { foreground: "#cb76a2" } },
      { scope: ["variable.other.reference.enzo"], settings: { foreground: "#469dff" } },
      { scope: ["punctuation.accessor.enzo"], settings: { foreground: "#ff6870" } },
      { scope: ["constant.numeric.enzo"], settings: { foreground: "#ffd479" } },
    ],
  };
}
