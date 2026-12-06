# JSON Playground

A small desktop app (Tauri 2 + React + TypeScript) for working with JSON: edit and search any JSON, filter, pick fields and sort **lists of objects**, and compare two JSON documents.

## Get it
- **Use it in the browser:** https://xorrier.github.io/json-playground
- **Download for Windows / macOS:** [latest release](https://github.com/xorrier/json-playground/releases/latest). The installers are not code-signed. On Windows choose *More info → Run anyway*; on macOS right-click the app and choose *Open* the first time.

### Publishing
- The website deploys automatically on every push to `main` (`.github/workflows/pages.yml`).
- To release installers, bump `version` in `package.json` and `src-tauri/tauri.conf.json`, then push a matching tag: `git tag v0.2.0 && git push origin v0.2.0` (`.github/workflows/release.yml`).

## Features
- **Editable JSON:** type or paste straight into the editor. Pasted JSON is formatted automatically. It's parsed as you type and the applied steps re-run automatically. Invalid JSON is marked inline, and the last valid data stays on screen. Re-format any time with *Format* (Shift+Alt+F).
- **Load:** open a `.json` file (Ctrl+O) or drag & drop a file anywhere.
- **Any JSON:** objects, plain arrays and values open as a normal editable document. The tools panel only appears for lists of objects.
- **Find:** press Ctrl+F (or *Find*) to open a find box over the editor. It searches the whole JSON, shows the match count (`3 of 42`) and highlights every match. Use Enter / Shift+Enter for next / previous and *Aa* for match case. Esc closes it and clears the highlights.
- **Filter:** pick a key, an operator (equals, contains, >, is empty, exists…), and a value. Combine conditions with ALL / ANY and see a live match count before you apply. Applied filters are listed at the top of the Filter tab, where you can edit or remove them at any time.
- **Fields:** every field starts checked; uncheck the ones you don't need and the change applies right away. Removed fields stay in the list, unchecked, so you can check them again. *All*, *None*, *Invert*, and *Only* (on hover, keeps just that field) speed things up. All field changes share one step, saved in its shortest form as "Keep keys: …" or "Remove keys: …".
- **Sort:** sort by one or more keys, ascending or descending. Empty values always go last.
- **Nested keys:** dot paths like `address.city` work everywhere.
- **Steps:** every action is listed under *Applied steps*. Remove any step, Undo the last one (Ctrl+Z), or Reset to the original (Ctrl+R).
- **Tools panel:** show or hide it with the panel button in the top left (Ctrl+B).
- **Compare:** switch to *Compare* to diff two JSON documents side by side. Paste, open or drop a file on each side, or use *From editor*. Both sides are formatted with keys sorted, so key order and whitespace never show up as differences. It shows the number of changed, added and removed values, highlights them in both editors, and the arrows jump between them. Ctrl+F searches the focused side. *Original vs result* compares your data before and after the applied steps.
- **View:** syntax-highlighted, foldable JSON. *Result* shows the output: it's editable while no steps are applied, and read-only once steps are applied. *Original* is always editable.
- **Export:** Copy (Ctrl+Shift+C) or Save as `.json` (Ctrl+S).
- Dark and light themes.

### Filter rules
- Text comparisons ignore case.
- `"30"` equals `30`, and `"true"` equals `true`.
- On an array value (e.g. `tags`), *equals* / *contains* match if **any** element matches.

## Develop
Requires Node, Rust (`rustup`), and the MSVC C++ Build Tools.

```powershell
npm install
npm run tauri dev     # run the desktop app
npm test              # unit tests for src/core
npm run tauri build   # installer in src-tauri/target/release/bundle
```

`npm run dev` also runs the UI in a plain browser. File dialogs fall back to browser equivalents there.

## Structure
```
src/core/        pure logic + tests (paths, filter, sort, steps, parse, diff)
src/state/       Zustand store (original, steps, current)
src/components/  UI
src/lib/         platform helpers (file dialogs, clipboard, drag & drop), shared actions, search highlighting
src-tauri/       Rust shell (read/write file commands, dialog + clipboard plugins)
```

Keep the npm `@tauri-apps/*` packages and the Rust crates on the same major.minor version. `tauri build` fails if they differ.
