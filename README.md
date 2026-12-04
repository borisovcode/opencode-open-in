# opencode-open-in

[![CI](https://github.com/borisovcode/opencode-open-in/actions/workflows/ci.yml/badge.svg)](https://github.com/borisovcode/opencode-open-in/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/borisovcode/opencode-open-in?style=social)](https://github.com/borisovcode/opencode-open-in)

[English](README.md) · [Русский](#русский)

> OpenCode Desktop GUI plugin that opens the project, files, lines and terminals in your editor, adds GitHub/GitLab links and supports Remote-SSH — from the session header, project menu and command palette.

[Features](#features) · [Requirements](#requirements) · [Install](#install) · [Usage](#usage) · [Options](#options) · [Settings](#settings) · [Development](#development) · [Roadmap](#roadmap) · [License](#license)

## Why

In OpenCode Desktop V2 the "Open in" split button lives inside the right side panel (the Review tab strip), so it is only visible while that panel is open. This plugin reuses the app's own `file.openInApp` contract and renders the same button in `session.header`, then adds the actions the built-in button does not have: opening a specific file at its line, launching a terminal, following Git hosting links and Remote-SSH.

## Features

- **Session header** — the native Open in split button, next to the review toggle.
- **Project menu** — an **Open in** submenu with the detected editors, **Reveal**, **Open terminal here**, **Open on Git host** and **Copy path**.
- **Review panel** — open the active file at its selected line, copy `file:line`, open every changed file, or open the file on GitHub/GitLab.
- **Command palette** — open a project, a file (fuzzy search), the review file at its line, all changed files, a terminal, or a Git hosting page.
- **Titlebar** — a compact **Open in** pill, available while a session is open.
- **Code blocks** — an **Open in editor** button that writes the snippet to a temporary file and opens it.
- **Remote-SSH** — for remote sessions, open the remote path in your local editor over SSH.
- **Custom editors** — argument templates for PhpStorm, Neovim, Helix, Emacs and any other CLI editor.
- **Automatic detection** — VS Code, VSCodium, Cursor, Windsurf, Zed, Sublime Text and JetBrains IDEs.
- **English and Russian** copy.

## Requirements

- OpenCode Desktop **2.2.x**. The GUI plugin API is experimental and may change between releases.
- A **local** server for editor, terminal and Git actions. Remote sessions work through **Remote-SSH** when the plugin options map the server to an SSH host.
- The local editor's CLI available in `PATH` (for example `code`, `cursor`, `phpstorm`) or a custom command.

## Install

```sh
opencode plugin add opencode-open-in
```

Then open **Settings → Extensions → Plugins** and make sure the plugin is enabled. If the new actions do not appear immediately, reload the window (`Ctrl+R` / `Cmd+R`).

### From configuration

```jsonc title="~/.config/opencode/opencode.json"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-open-in"]
}
```

### From a local checkout

```jsonc title="~/.config/opencode/opencode.json"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/home/me/Projects/opencode-open-in"]
}
```

The bundle is committed, so a local checkout needs no build step.

## Usage

| Where | What |
| --- | --- |
| Session header | The native split button: opens the project in the last chosen editor. The chevron lists the detected editors, the file manager and Copy path. |
| Project menu | Click the project path/name in the session header. **Open in** lists editors, plus Terminal, Reveal, Git host and Copy path. |
| Review panel | The menu at the end of the side-panel tab strip: open file at line, copy `file:line`, open changed files, terminal, Git host. |
| Command palette | `Ctrl+K` / `Cmd+K`: open a project, file, review line, changed files, terminal or Git page. |
| Titlebar | The **Open in** pill opens the project in the default editor. |
| Code blocks | Hover a supported code block and choose **Open in editor**. |

With a single installed editor, `Open project in…` opens it immediately; with several, it shows a picker.

## Options

Complex behavior is configured through the plugin's `options` in `opencode.json`. The object form works for both npm names and local paths:

```jsonc title="~/.config/opencode/opencode.json"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "/home/me/Projects/opencode-open-in",
      "options": {
        "editors": [
          {
            "id": "phpstorm",
            "label": "PhpStorm",
            "command": "phpstorm",
            "args": ["{file}"],
            "lineArgs": ["--line", "{line}", "{file}"]
          },
          {
            "id": "nvim",
            "label": "Neovim",
            "command": "alacritty",
            "args": ["-e", "nvim", "{file}"],
            "lineArgs": ["-e", "nvim", "+{line}", "{file}"],
            "always": true
          }
        ],
        "terminal": {
          "command": "kitty",
          "args": ["--directory", "{dir}"]
        },
        "remote": {
          "hosts": {
            "http://192.168.1.10:4096": "myserver",
            "my-server-name": "myserver"
          },
          "command": "code",
          "args": ["--remote", "ssh-remote+{host}", "{path}"],
          "lineArgs": ["--remote", "ssh-remote+{host}", "--goto", "{target}"]
        },
        "git": {
          "provider": "auto"
        }
      }
    }
  ]
}
```

### Editors

Each custom editor takes:

| Field | Meaning |
| --- | --- |
| `id` | Stable id; overrides a built-in editor with the same id. |
| `label` | Name in menus and settings. |
| `command` | Program to run (`code`, `phpstorm`, `alacritty`, …). |
| `args` | Arguments when no line is selected. |
| `lineArgs` | Arguments when a line is selected. |
| `app` | Optional installed-check name; defaults to `command`. |
| `always` | Offer the editor even when the installed check fails. |

Placeholders: `{file}`, `{line}`, `{column}`, `{target}` (`file:line:column`), `{dir}`.

### Terminal

`terminal` takes `command` and `args` with `{dir}`. Without it, the plugin tries `x-terminal-emulator`, `konsole`, `gnome-terminal`, `kitty`, `alacritty`, `wezterm`, `foot` and `xterm` in order.

### Remote-SSH

For a remote session, the plugin prompts for an SSH host unless `remote.hosts` maps the server's **id**, **name** or **URL** to one. The default command is `code` with `--remote ssh-remote+<host> <path>`; `lineArgs` add `--goto <target>`.

### Git links

`git.provider` is `auto` (GitHub when the host contains `github`, otherwise GitLab), `github` or `gitlab`. Git links are available for local sessions, because they read `git remote` and the branch on the local checkout.

Security note: the main process only runs commands from these options or the built-in catalog, never arbitrary text from a session or a code block.

## Settings

**Settings → General → Open in**:

| Row | Default | Effect |
| --- | --- | --- |
| Show in session header | on | The native Open in split button. |
| Show in project menu | on | Open in, Reveal, Terminal and Copy path. |
| Show in the titlebar | off | The compact Open in pill. It duplicates the header button; enable it only if you want it in the window titlebar. |
| Show review file actions | on | The side-panel file actions menu. |
| Open code blocks in the editor | on | The code-block action. |
| Default editor | first detected | Used for files, lines and snippets. The header button keeps its own choice. |

Settings are stored in the plugin's `plugin.opencode-open-in.prefs` store.

## How it works

The window half contributes the header button, menus, commands, titlebar pill, code-block action and settings. The main half owns spawning and Git:

```tsx
export default Plugin.define({
  setup(ctx) {
    const runner = ctx.main(Runner)
    ctx.add(Command, {
      id: "open",
      title: ctx.t("command.open"),
      run: () => void runner.launch({ kind: "editor", editor: "vscode", path: "/project" }),
    })
  },
  main(ctx) {
    ctx.provide(Runner, {
      launch: (input) => launch(input),
      git: (input) => git(input.directory),
    })
  },
})
```

The Ipc contract validates every request with Effect schemas; editor commands come from the options or the built-in catalog, not from the request.

## Development

```sh
bun install
bun run build        # writes dist/gui-experimental.cjs
bun run watch        # rebuild and hot-reload the plugin in every window
bun run typecheck
bun run check        # typecheck + build
```

### Project layout

```text
src/
├── apps.ts        # editor/terminal catalogs and option parsing
├── definition.ts  # stores and i18n declarations
├── gui.tsx        # Plugin.define: window setup + main setup
├── i18n.ts        # English and Russian copy
├── ipc.ts         # the window ↔ main Ipc contract
├── main.ts        # spawning, snippets and Git
└── window.tsx     # header, menus, commands, titlebar, code blocks, settings
```

## Publishing

```sh
npm login
npm publish
```

`prepublishOnly` runs `typecheck` and `build`, so the tarball always ships a fresh bundle.

## Roadmap

- External diff tool for the review (VS Code Diff, meld, Beyond Compare).
- Flatpak / JetBrains Toolbox / AppImage detection on Linux.
- WSL path conversion on Windows.
- Bitbucket and Gitea link formats.
- Per-project editor memory.

## Compatibility

- The GUI plugin API is experimental. After a major OpenCode Desktop update, rebuild the bundle; if contract, slot or Ipc names change, the plugin may need a small update.
- The plugin declares no server part. It adds desktop UI and a desktop main-process entry only.

## More from BORISOVCODE

- [Gitflow Navigator](https://github.com/borisovcode/gitflow-navigator) — Git Flow
  UI for JetBrains IDEs (IntelliJ IDEA, WebStorm, PyCharm), a maintained
  replacement for the abandoned Git Flow Integration plugin.

## License

[MIT](LICENSE)

---

## Русский

Кратко по-русски; полные детали — в английской части выше.

OpenCode Desktop V2 спрятал кнопку «Open in» в панель Review. Плагин возвращает её в шапку сессии и добавляет открытие файла на нужной строке, терминал, ссылки на GitHub/GitLab и Remote-SSH.

### Возможности

- кнопка Open in в шапке сессии и меню проекта;
- палитра команд: проект, файл, файл из Review на строке, изменённые файлы, терминал;
- действия в конце таб-стрипа правой панели;
- терминал в корне проекта или папке файла;
- ссылки на GitHub/GitLab, включая self-hosted, на файл и строку;
- Remote-SSH для удалённых сессий;
- свои редакторы с аргументами (`{file}`, `{line}`, `{column}`, `{target}`, `{dir}`);
- интерфейс на английском и русском.

### Установка

```sh
opencode plugin add opencode-open-in
```

Или локально:

```jsonc title="~/.config/opencode/opencode.json"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/home/me/Projects/opencode-open-in"]
}
```

### Настройки

**Settings → General → Open in**: шапка сессии, меню проекта, titlebar, действия Review, code-блоки и редактор по умолчанию.

### Свои редакторы и Remote-SSH

Настраиваются через `options` в `opencode.json`. Полный пример — в английской секции [Options](#options).

### Разработка

```sh
bun install
bun run check
bun run watch
```

### Другое от BORISOVCODE

- [Gitflow Navigator](https://github.com/borisovcode/gitflow-navigator) — Git Flow
  UI для JetBrains IDE (IntelliJ IDEA, WebStorm, PyCharm), поддерживаемая замена
  заброшенному Git Flow Integration.

Лицензия: [MIT](LICENSE).
