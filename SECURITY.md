# Security

## Supported versions

The latest release on npm and the `master` branch are supported. The GUI plugin API is experimental, so older versions may stop working after an OpenCode Desktop update.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

- Use GitHub's private vulnerability reporting on this repository (**Security → Advisories → Report a vulnerability**), or
- Email `it@praesens.ru` with a description and, when possible, a reproduction.

Include the plugin version, the OpenCode Desktop version, the operating system and the affected action. Remove tokens, passwords, SSH hosts and file contents you do not want to share.

## What the plugin does

- The window contributes UI only. The main process spawns editors and terminals.
- Commands and arguments come from the plugin options or the built-in editor catalog. They are never built from session text, code blocks or another plugin's input.
- Code-block snippets are written to `~/.cache/opencode/open-in/snippets` and opened in the configured editor; they are not executed.
- Git links run `git remote get-url origin`, `git rev-parse --abbrev-ref HEAD` and `git rev-parse --show-toplevel` in the session directory and open a URL in the browser.
- Remote-SSH builds an `ssh-remote+<host>` argument for the configured editor; the SSH connection is made by that editor, using your existing SSH configuration.

## Recommendations

- Keep the SSH host mapping and custom editor commands in a configuration file that only you can read.
- Treat a granular npm token with bypass 2FA as a password: keep it out of the repository and revoke it when it is no longer needed.
- Report a suspected token leak immediately and rotate the token.
