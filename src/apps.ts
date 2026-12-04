import type { OS } from "@opencode/plugin/gui"

/** One editor the plugin can open files and projects in. */
export interface Editor {
  readonly id: string
  readonly label: string
  /** The name the desktop app knows the app by, for installed checks. */
  readonly app: string
  /** The program to run. */
  readonly command: string
  /** Arguments without a line: `{file}`, `{dir}`, `{target}`. */
  readonly args: readonly string[]
  /** Arguments with a line: `{file}`, `{line}`, `{column}`, `{target}`, `{dir}`. */
  readonly lineArgs: readonly string[]
  /** Offer the editor even when the installed check cannot find it. */
  readonly always?: boolean
}

/** What the plugin options may contain. Parsed leniently from `ctx.options`. */
export interface Options {
  readonly editors: readonly Editor[]
  readonly terminal?: {
    readonly command: string
    readonly args: readonly string[]
  }
  readonly remote?: {
    readonly command: string
    readonly args: readonly string[]
    readonly lineArgs: readonly string[]
    /** Server id, name or URL → SSH host. */
    readonly hosts: Readonly<Record<string, string>>
  }
  readonly git: {
    readonly provider: "auto" | "github" | "gitlab"
  }
}

/** A terminal emulator the main process tries, in order. */
export interface TerminalCandidate {
  readonly command: string
  readonly args: (directory: string, shell: string) => readonly string[]
}

const code = (id: string, label: string, command: string, app = command): Editor => ({
  id,
  label,
  app,
  command,
  args: ["--goto", "{file}"],
  lineArgs: ["--goto", "{target}"],
})

const zed = (id: string, label: string, command = "zed"): Editor => ({
  id,
  label,
  app: command,
  command,
  args: ["{file}"],
  lineArgs: ["{target}"],
})

const jetbrains = (id: string, label: string, command: string, app = command): Editor => ({
  id,
  label,
  app,
  command,
  args: ["{file}"],
  lineArgs: ["--line", "{line}", "{file}"],
})

const sublime = (command: string, app = command): Editor => ({
  id: "sublime",
  label: "Sublime Text",
  app,
  command,
  args: ["{file}"],
  lineArgs: ["{target}"],
})

const macOpen = (id: string, label: string, app: string, lineArgs: readonly string[] | null): Editor => ({
  id,
  label,
  app,
  command: "open",
  args: ["-a", app, "{file}"],
  lineArgs: lineArgs ?? ["-a", app, "{file}"],
})

const macCode = (id: string, label: string, app: string) =>
  macOpen(id, label, app, ["-a", app, "--args", "--goto", "{target}"])

const macTarget = (id: string, label: string, app: string) =>
  macOpen(id, label, app, ["-a", app, "--args", "{target}"])

const macJetbrains = (id: string, label: string, app: string) =>
  macOpen(id, label, app, ["-a", app, "--args", "--line", "{line}", "{file}"])

const MACOS: readonly Editor[] = [
  macCode("vscode", "Visual Studio Code", "Visual Studio Code"),
  macCode("cursor", "Cursor", "Cursor"),
  macTarget("zed", "Zed", "Zed"),
  macCode("windsurf", "Windsurf", "Windsurf"),
  macTarget("sublime", "Sublime Text", "Sublime Text"),
  macJetbrains("phpstorm", "PhpStorm", "PhpStorm"),
  macJetbrains("webstorm", "WebStorm", "WebStorm"),
  macJetbrains("idea", "IntelliJ IDEA", "IntelliJ IDEA"),
  macJetbrains("pycharm", "PyCharm", "PyCharm"),
  macJetbrains("goland", "GoLand", "GoLand"),
  macOpen("xcode", "Xcode", "Xcode", null),
  macOpen("android-studio", "Android Studio", "Android Studio", null),
]

const LINUX: readonly Editor[] = [
  code("vscode", "Visual Studio Code", "code"),
  code("vscodium", "VSCodium", "codium"),
  code("cursor", "Cursor", "cursor"),
  code("windsurf", "Windsurf", "windsurf"),
  zed("zed", "Zed"),
  jetbrains("phpstorm", "PhpStorm", "phpstorm"),
  jetbrains("webstorm", "WebStorm", "webstorm"),
  jetbrains("idea", "IntelliJ IDEA", "idea"),
  jetbrains("pycharm", "PyCharm", "pycharm"),
  jetbrains("goland", "GoLand", "goland"),
  sublime("subl"),
]

const WINDOWS: readonly Editor[] = [
  code("vscode", "Visual Studio Code", "code"),
  code("cursor", "Cursor", "cursor"),
  code("windsurf", "Windsurf", "windsurf"),
  zed("zed", "Zed"),
  jetbrains("phpstorm", "PhpStorm", "phpstorm"),
  jetbrains("webstorm", "WebStorm", "webstorm"),
  jetbrains("idea", "IntelliJ IDEA", "idea"),
  jetbrains("pycharm", "PyCharm", "pycharm"),
  jetbrains("goland", "GoLand", "goland"),
  sublime("subl"),
]

/** The editors the plugin offers on a platform, merged with the options' custom editors. */
export function editorsFor(os: OS, options: Options): readonly Editor[] {
  const base = os === "macos" ? MACOS : os === "windows" ? WINDOWS : LINUX
  if (options.editors.length === 0) return base
  const merged = new Map(base.map((editor) => [editor.id, editor]))
  for (const editor of options.editors) merged.set(editor.id, editor)
  return [...merged.values()]
}

/** Builds the editor target: `file`, or `file:line:column`. */
export function target(file: string, line?: number, column?: number): string {
  if (!line) return file
  return column ? `${file}:${line}:${column}` : `${file}:${line}`
}

/** Quotes one shell word with single quotes, for the terminal command line. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** Terminal emulators the main process tries on Linux, in order. */
export const LINUX_TERMINALS: readonly TerminalCandidate[] = [
  { command: "x-terminal-emulator", args: (dir, shell) => ["-e", "sh", "-lc", `cd ${shellQuote(dir)} && exec ${shell}`] },
  { command: "konsole", args: (dir) => ["--workdir", dir] },
  { command: "gnome-terminal", args: (dir) => ["--working-directory", dir] },
  { command: "kitty", args: (dir) => ["--directory", dir] },
  { command: "alacritty", args: (dir) => ["--working-directory", dir] },
  { command: "wezterm", args: (dir) => ["start", "--cwd", dir] },
  { command: "foot", args: (dir) => ["--working-directory", dir] },
  { command: "xterm", args: (dir, shell) => ["-e", "sh", "-lc", `cd ${shellQuote(dir)} && exec ${shell}`] },
]

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const strings = (value: unknown): readonly string[] | undefined => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return
  return value as readonly string[]
}

const editorOption = (value: unknown): Editor | undefined => {
  if (!isObject(value)) return
  if (typeof value.id !== "string" || typeof value.label !== "string" || typeof value.command !== "string") return
  const args = strings(value.args)
  const lineArgs = strings(value.lineArgs)
  if (!args || !lineArgs) return
  return {
    id: value.id,
    label: value.label,
    app: typeof value.app === "string" ? value.app : value.command,
    command: value.command,
    args,
    lineArgs,
    always: value.always === true,
  }
}

/** Reads the plugin options, ignoring malformed entries. */
export function parseOptions(raw: Readonly<Record<string, unknown>>): Options {
  const editors = Array.isArray(raw.editors)
    ? raw.editors.flatMap((item) => {
        const editor = editorOption(item)
        return editor ? [editor] : []
      })
    : []

  const terminal = (() => {
    if (!isObject(raw.terminal)) return
    if (typeof raw.terminal.command !== "string") return
    const args = strings(raw.terminal.args)
    if (!args) return
    return { command: raw.terminal.command, args }
  })()

  const remote = (() => {
    if (!isObject(raw.remote)) return
    const command = typeof raw.remote.command === "string" ? raw.remote.command : "code"
    const args = strings(raw.remote.args) ?? ["--remote", "ssh-remote+{host}", "{path}"]
    const lineArgs = strings(raw.remote.lineArgs) ?? ["--remote", "ssh-remote+{host}", "--goto", "{target}"]
    const hosts: Record<string, string> = {}
    if (isObject(raw.remote.hosts)) {
      for (const [key, value] of Object.entries(raw.remote.hosts)) {
        if (typeof value === "string") hosts[key] = value
      }
    }
    return { command, args, lineArgs, hosts }
  })()

  const git = (() => {
    const value = isObject(raw.git) ? raw.git.provider : undefined
    const provider: Options["git"]["provider"] = value === "github" || value === "gitlab" ? value : "auto"
    return { provider }
  })()

  return { editors, terminal, remote, git }
}

/** The i18n key of the platform's file manager. */
export function fileManagerKey(os: OS): "label.finder" | "label.fileExplorer" | "label.fileManager" {
  if (os === "macos") return "label.finder"
  if (os === "windows") return "label.fileExplorer"
  return "label.fileManager"
}
