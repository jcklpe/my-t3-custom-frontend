import { registerBracketLanguage } from "../scopefold/languages";
import type { BracketPair, CodeToken } from "../scopefold/model";
import { getEnzoChatHighlighter } from "./enzoChatHighlighting";

const functionBlue = "#5b8dff";
const blueprintViolet = "#9687ff";
const fieldRose = "#cb76a2";
const referenceBlue = "#469dff";
const accessDot = "#ff6870";
const variableColon = "#ff7845";

function hasScope(token: CodeToken | undefined, ...scopes: string[]) {
  return Boolean(token?.scopes?.some(scope => scopes.some(prefix =>
    scope === prefix || scope.startsWith(prefix + "."))));
}

function tokenAt(tokens: readonly CodeToken[], offset: number): CodeToken | undefined {
  let low = 0;
  let high = tokens.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (tokens[mid]!.end <= offset) low = mid + 1;
    else high = mid;
  }
  const found = tokens[low];
  return found && found.start <= offset ? found : undefined;
}

function decorate(source: string, tokens: readonly CodeToken[], pairs: readonly BracketPair[]) {
  const styles = new Map<number, CodeToken>();
  const set = (start: number, end: number, color: string) => styles.set(start, { start, end, color });
  const pairColor = new Map(pairs.map(pair => [pair.open.start, pair.color]));

  for (const token of tokens) {
    const value = source.slice(token.start, token.end);
    if (hasScope(token, "entity.name.property.blueprint")) set(token.start, token.end, fieldRose);
    if (hasScope(token, "punctuation.accessor") && value === ".") set(token.start, token.end, accessDot);
  }

  for (const match of source.matchAll(/([@$]?[A-Za-z_][\w-]*)([ \t]*):(?=[ \t]|[\[(<]|$)/gm)) {
    const [, name, whitespace] = match;
    if (!name || whitespace === undefined) continue;
    const start = match.index;
    const colon = start + name.length + whitespace.length;
    const token = tokenAt(tokens, start);
    if (hasScope(token, "string", "comment")) continue;
    if (hasScope(token, "entity.name.property.blueprint")) {
      const rest = source.slice(colon + 1).match(/^[ \t]*/)?.[0].length ?? 0;
      const valueAt = colon + 1 + rest;
      const target = pairColor.get(valueAt) ?? tokenAt(tokens, valueAt)?.color;
      const color = target && source[valueAt] !== "\n"
        ? `color-mix(in oklch, ${fieldRose} 80%, ${target})` : fieldRose;
      set(colon, colon + 1, color);
    } else if (hasScope(token, "entity.name.function.definition")) {
      const opening = colon + 1 + (source.slice(colon + 1).match(/^[ \t]*/)?.[0].length ?? 0);
      const color = pairColor.get(opening) ?? token?.color ?? functionBlue;
      set(start, start + name.length, color);
      set(colon, colon + 1, color);
    } else if (hasScope(token, "entity.name.type.blueprint")) {
      set(colon, colon + 1, token?.color ?? blueprintViolet);
    } else if (name.startsWith("$") && hasScope(token, "variable")) {
      set(colon, colon + 1, variableColon);
    }
  }

  for (const match of source.matchAll(/@[A-Za-z_][\w-]*/g)) {
    const token = tokenAt(tokens, match.index);
    if (hasScope(token, "variable.other.reference", "keyword.operator.function-reference", "keyword.operator.reference")) {
      set(match.index, match.index + match[0].length, referenceBlue);
    }
  }

  for (const pair of pairs) {
    if (source[pair.open.start] !== "(") continue;
    const open = pair.open.start;
    if (source[open - 1] === "@") {
      set(open - 1, open, pair.color);
      continue;
    }
    const lineStart = source.lastIndexOf("\n", open - 1) + 1;
    const call = /([A-Za-z_][\w-]*)[ \t]*$/.exec(source.slice(lineStart, open));
    if (!call?.[1]) continue;
    const name = call[1];
    const start = lineStart + call.index;
    const token = tokenAt(tokens, start);
    if (name === "return" || hasScope(token, "entity.name.function", "variable.function")) {
      set(start, start + name.length, pair.color);
    }
  }
  return [...styles.values()].sort((left, right) => left.start - right.start);
}

registerBracketLanguage("enzo", {
  rules: [
    { open: "(", close: ")", colors: [functionBlue, "#4cbdcd", "#42dcc4", "#5ee6a3", "#7aed82", "#96f461"] },
    { open: "[", close: "]", colors: ["#4cbdcd", "#4cbdcd", "#42dcc4", "#5ee6a3", "#7aed82", "#96f461"] },
    { open: "<[", close: "]>", colors: [blueprintViolet, "#be93ff", "#ad9aff"] },
  ],
  async load(theme) {
    const highlighter = await getEnzoChatHighlighter(theme);
    if (!("getLoadedLanguages" in highlighter)) throw new Error("Enzo's TextMate grammar is unavailable");
    return source => highlighter.codeToTokens(source, {
      lang: "enzo", theme, includeExplanation: true, tokenizeMaxLineLength: 1_000,
    }).tokens.flatMap(line => line.flatMap(token => {
      let offset = token.offset;
      return token.explanation?.length ? token.explanation.map(part => {
        const start = offset;
        offset += part.content.length;
        return { start, end: offset, color: token.color, fontStyle: token.fontStyle,
          scopes: part.scopes.map(scope => scope.scopeName) };
      }) : [{ start: offset, end: offset + token.content.length, color: token.color, fontStyle: token.fontStyle }];
    }));
  },
  ignore(_source, tokens) {
    return tokens.filter(token => hasScope(token, "comment") ||
      (hasScope(token, "string") && !hasScope(token, "meta.embedded")));
  },
  decorate,
});
