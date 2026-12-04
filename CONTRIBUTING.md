# Contributing

Thanks for taking the time to improve the plugin.

## Requirements

- Bun 1.4 or newer.
- Node 20 or newer (for the main-process code paths).
- OpenCode Desktop 2.2.x to test the GUI.

## Setup

```sh
bun install
bun run check        # typecheck + build
bun run watch        # rebuild and hot-reload in every window
```

Point the desktop app at your checkout:

```jsonc title="~/.config/opencode/opencode.json"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-open-in"]
}
```

The app watches `dist/gui-experimental.cjs`, so a rebuild reloads the plugin. If a change to `package.json` or the options is not picked up, reload the window (`Ctrl+R` / `Cmd+R`).

## Layout

```text
src/
├── apps.ts        # editor/terminal catalogs, option parsing
├── definition.ts  # stores and i18n declarations
├── gui.tsx        # Plugin.define: window setup + main setup
├── i18n.ts        # English and Russian copy
├── ipc.ts         # window ↔ main Ipc contract
├── main.ts        # spawning, snippets, Git
└── window.tsx     # header, menus, commands, titlebar, code blocks, settings
```

## Checks

```sh
bun run typecheck
bun run build
bun run check
```

`dist/gui-experimental.cjs` is committed so Git installs need no build step. Rebuild and commit it with any source change; CI fails when it is stale.

## Pull requests

- Keep changes focused; one feature or fix per PR.
- Add or update strings in both `src/i18n.ts` locales.
- Update `README.md` and `CHANGELOG.md` for user-facing changes.
- Test on the platform you changed. macOS and Windows paths are welcome but need a tester.
- Do not commit tokens, `.npmrc` credentials, or local absolute paths.

## Security

The main process only runs commands from the plugin options or the built-in catalog. Never accept a command, shell string or argument list from session content, code blocks or another plugin. See [SECURITY.md](SECURITY.md) for reporting.
