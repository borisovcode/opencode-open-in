# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-05

### Added

- Custom editors with argument templates (`{file}`, `{line}`, `{column}`, `{target}`, `{dir}`) for any CLI editor, configured through the plugin options.
- Open the review file at its selected line, copy `file:line`, and open every changed file from the side panel or the palette.
- Open a terminal in the project folder or a file's directory, with automatic emulator detection (konsole, gnome-terminal, kitty, alacritty, wezterm, foot, xterm).
- Git hosting links for GitHub and GitLab, including self-hosted instances, at the current file and line.
- Remote-SSH: open a remote project or file in the local editor over SSH, with a server-to-host mapping.
- A compact titlebar pill (off by default), a code-block "Open in editor" action and a fuzzy "Open file in editor…" command.
- Settings for the header button, project menu, titlebar, review actions, code-block action and the default editor.
- Plugin options for custom editors, the terminal, remote hosts and the Git provider.
- A main-process half and an Ipc bridge for spawning editors and terminals and for reading Git metadata.

### Changed

- The main-process bundle is committed so Git installs need no build step.
- The editor catalog now carries command templates for opening files at a line.

## [0.1.1] - 2026-11-09

### Added

- Command palette entries:
  - `Open project in…` — pick the editor (`Ctrl+Shift+E` by default);
  - `Reveal project in <file manager>`;
  - `Copy project path`.
- Project menu rows: an **Open in** submenu with the installed editors, **Reveal in Finder / File Explorer / File Manager**, and **Copy path**.
- Settings → General section with switches for the session header button and the project menu rows.
- English and Russian copy for the new commands, menu rows, settings and toasts.
- Editor detection for VS Code, VSCodium, Cursor, Windsurf, Zed, Sublime Text and JetBrains IDEs (PhpStorm, WebStorm, IntelliJ IDEA, PyCharm, GoLand).
- `CHANGELOG.md`, `.editorconfig` and `.gitattributes`.

### Changed

- Renamed the package from `opencode-open-in-header` to `opencode-open-in`.
- Repository moved to `https://github.com/borisovcode/opencode-open-in`.

## [0.1.0] - 2026-11-08

### Added

- The native **Open in** split button in the session header, next to the review toggle.
- Support for opening the project folder in the detected editors and the system file manager, and for copying its path.
- Packaging as a standalone OpenCode Desktop GUI plugin.
