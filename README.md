# JSON Playground

A small desktop app (Tauri 2 + React + TypeScript) for playing with an **array of JSON objects**.

## Get it
- **Use it in the browser:** https://xorrier.github.io/json-playground
- **Download for Windows / macOS:** [latest release](https://github.com/xorrier/json-playground/releases/latest). The installers are not code-signed. On Windows choose *More info → Run anyway*; on macOS right-click the app and choose *Open* the first time.

### Publishing
- The website deploys automatically on every push to `main` (`.github/workflows/pages.yml`).
- To release installers, bump `version` in `package.json` and `src-tauri/tauri.conf.json`, then push a matching tag: `git tag v0.2.0 && git push origin v0.2.0` (`.github/workflows/release.yml`).

## Features
- **Editable JSON:** type or paste straight into the editor. It's parsed as you type and the applied steps re-run automatically. Invalid JSON is marked inline, and the last valid data stays on screen. Format with the *Format* button (Shift+Alt+F).
- **Load:** open a `.json` file (Ctrl+O) or drag & drop a file anywhere. If the JSON is an object (e.g. `{ "data": [...] }`), you pick which inner array to use.
- **Search:** search the whole JSON (Ctrl+F). It shows the match count (`3 of 42`) and highlights every match. Use Enter / Shift+Enter for next / previous and *Aa* for match case. Esc clears the search.
- **Filter:** pick a key, an operator (equals, contains, >, is empty, exists…), and a value. Combine conditions with ALL / ANY and see a live match count before you apply. Applied filters are listed at the top of the Filter tab, where you can edit or remove them at any time.
- **Fields:** every field starts checked; uncheck the ones you don't need. *All*, *None*, *Invert*, and *Only* (on hover, keeps just that field) speed things up. The step is saved in its shortest form, as "Keep keys: …" or "Remove keys: …".
- **Sort:** sort by one or more keys, ascending or descending. Empty values always go last.
- **Nested keys:** dot paths like `address.city` work everywhere.
- **Steps:** every action is listed under *Applied steps*. Remove any step, Undo the last one (Ctrl+Z), or Reset to the original (Ctrl+R).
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
src/core/        pure logic + tests (paths, filter, sort, steps, parse)
src/state/       Zustand store (original, steps, current)
src/components/  UI
src/lib/         platform helpers (file dialogs, clipboard, drag & drop), shared actions, search highlighting
src-tauri/       Rust shell (read/write file commands, dialog + clipboard plugins)
```

Keep the npm `@tauri-apps/*` packages and the Rust crates on the same major.minor version. `tauri build` fails if they differ.
