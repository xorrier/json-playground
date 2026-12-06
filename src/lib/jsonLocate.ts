/**
 * Finds where the value at `keys` sits in JSON text, so the UI can jump to it.
 * For object members the range starts at the key. Returns null if the path or the text doesn't match.
 */
export function locateJsonPath(text: string, keys: (string | number)[]): { from: number; to: number } | null {
  let i = 0;
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  const skipString = () => {
    i++;
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i++;
  };
  const skipValue = (): void => {
    ws();
    const c = text[i];
    if (c === '"') return skipString();
    if (c === "{" || c === "[") {
      const close = c === "{" ? "}" : "]";
      i++;
      ws();
      if (text[i] === close) {
        i++;
        return;
      }
      for (;;) {
        ws();
        if (c === "{") {
          skipString();
          ws();
          i++; // ":"
        }
        skipValue();
        ws();
        if (text[i] !== ",") break;
        i++;
      }
      i++;
      return;
    }
    while (i < text.length && !/[\s,\]}]/.test(text[i])) i++;
  };

  const find = (depth: number): { from: number; to: number } | null => {
    ws();
    if (depth === keys.length) {
      const from = i;
      skipValue();
      return { from, to: i };
    }
    const key = keys[depth];
    if (text[i] === "{" && typeof key === "string") {
      i++;
      ws();
      if (text[i] === "}") return null;
      for (;;) {
        ws();
        const keyStart = i;
        skipString();
        const name = JSON.parse(text.slice(keyStart, i)) as string;
        ws();
        i++; // ":"
        if (name === key) {
          const found = find(depth + 1);
          return found && depth + 1 === keys.length ? { from: keyStart, to: found.to } : found;
        }
        skipValue();
        ws();
        if (text[i] !== ",") return null;
        i++;
      }
    }
    if (text[i] === "[" && typeof key === "number") {
      i++;
      ws();
      if (text[i] === "]") return null;
      for (let n = 0; ; n++) {
        if (n === key) return find(depth + 1);
        skipValue();
        ws();
        if (text[i] !== ",") return null;
        i++;
      }
    }
    return null;
  };

  try {
    return find(0);
  } catch {
    return null;
  }
}
