import { createSignal, For, Show } from "solid-js"
import { Dynamic } from "solid-js/web"
import {
  CodeBlockAction,
  Command,
  SettingsPage,
  Slot,
  TitlebarItem,
} from "@opencode/plugin/gui"
import type { MountedSession, OS, Plugin, SessionScreen, UiMenuEntry } from "@opencode/plugin/gui"
import { OpenInApp } from "@opencode/plugin/gui/file"
import { Changes } from "@opencode/plugin/gui/review"
import { editorsFor, fileManagerKey, parseOptions, type Editor } from "./apps"
import type { definition } from "./definition"
import { Runner } from "./ipc"

const CODE_LANGUAGES = [
  "sh",
  "bash",
  "zsh",
  "fish",
  "powershell",
  "ps1",
  "php",
  "js",
  "jsx",
  "ts",
  "tsx",
  "json",
  "jsonc",
  "yaml",
  "yml",
  "toml",
  "ini",
  "conf",
  "sql",
  "py",
  "python",
  "go",
  "rs",
  "rust",
  "java",
  "kt",
  "kts",
  "c",
  "cpp",
  "h",
  "hpp",
  "cs",
  "css",
  "scss",
  "html",
  "xml",
  "md",
  "markdown",
] as const

interface FileTarget {
  readonly path: string
  readonly absolute: string
  readonly line?: number
}

/** The plugin's window half: header button, menus, palette commands, settings and the review actions. */
export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const options = parseOptions(ctx.options)
  const os = (): OS => ctx.desktop?.os ?? "linux"
  const editors = editorsFor(os(), options)
  const prefs = ctx.stores.prefs
  const runner = ctx.main(Runner)
  const openIn = ctx.use(OpenInApp)
  const changes = ctx.use(Changes)
  const desktop = ctx.desktop

  const showHeader = () => prefs.value.header ?? true
  const showMenu = () => prefs.value.menu ?? true
  const showTitlebar = () => prefs.value.titlebar ?? false
  const showPanel = () => prefs.value.panel ?? true
  const showCodeBlock = () => prefs.value.codeblock ?? true
  const preferred = () => prefs.value.editor

  const session = () => ctx.sessions.current()
  const screen = () => ctx.screen.current()
  const manager = () => ctx.t(fileManagerKey(os()))

  const toastError = (title: string, description?: string) =>
    ctx.toast.show({ variant: "error", title, description })

  // Installed checks come from the desktop; until they answer, offer every known editor.
  const [installed, setInstalled] = createSignal<ReadonlySet<string>>(new Set())
  if (desktop) {
    void Promise.all(
      editors.map(async (editor) => [editor.id, editor.always || (await desktop.installed(editor.app).catch(() => false))] as const),
    )
      .then((entries) => setInstalled(new Set(entries.filter(([, ok]) => ok).map(([id]) => id))))
      .catch(() => {})
  }

  const installedEditors = () => editors.filter((editor) => installed().has(editor.id))
  const availableEditors = () => (installedEditors().length ? installedEditors() : editors)
  const defaultEditor = (): Editor | undefined =>
    availableEditors().find((editor) => editor.id === preferred()) ?? availableEditors()[0] ?? editors[0]

  const liveChanges = () => {
    const live = changes()
    return live.status === "active" ? live.value : undefined
  }

  const absolute = (screen: SessionScreen, path: string) => {
    const resolved = screen.file.resolve(path)
    if (screen.file.absolute(resolved)) return resolved
    const root = screen.file.root.replace(/[\\/]+$/, "")
    const separator = os() === "windows" ? "\\" : "/"
    return `${root}${separator}${resolved.replace(/^[\\/]+/, "")}`
  }

  const fileTarget = (session: MountedSession, screen: SessionScreen): FileTarget | undefined => {
    const live = liveChanges()
    if (!live) return
    const active = live.active(session)
    if (!active) return
    const path = screen.file.resolve(active)
    return { path, absolute: absolute(screen, path), line: screen.file.selection.get(path)?.start }
  }

  const changedFiles = (session: MountedSession, screen: SessionScreen): FileTarget[] => {
    const live = liveChanges()
    if (!live) return []
    return live.diffs(session).map((diff) => {
      const path = screen.file.resolve(diff.file)
      return { path, absolute: absolute(screen, path) }
    })
  }

  const call = async (run: () => Promise<{ ok: boolean; message?: string; path?: string }>) => {
    try {
      const result = await run()
      if (!result.ok) toastError(ctx.t("toast.failed"), result.message)
      return result
    } catch (cause) {
      toastError(ctx.t("toast.failed"), cause instanceof Error ? cause.message : String(cause))
      return { ok: false as const }
    }
  }

  const reveal = (path: string) => {
    if (!desktop) return
    void desktop
      .reveal(path)
      .then((ok) => {
        if (!ok) toastError(ctx.t("toast.revealFailed"), path)
      })
      .catch((cause) => toastError(ctx.t("toast.failed"), cause instanceof Error ? cause.message : String(cause)))
  }

  const copy = (text: string) => {
    void ctx.system
      .copy(text)
      .then(() => ctx.toast.show({ variant: "success", title: ctx.t("toast.copied"), description: text }))
      .catch((cause) => toastError(ctx.t("toast.failed"), cause instanceof Error ? cause.message : String(cause)))
  }

  const pickEditor = async () => {
    const available = availableEditors()
    if (available.length === 0) return
    if (available.length === 1) return available[0]
    const id = await ctx.dialogs.select({
      title: ctx.t("choose.title"),
      options: available.map((editor) => ({ title: editor.label, value: editor.id })),
    })
    return available.find((editor) => editor.id === id)
  }

  const openEditor = async (editor: Editor | undefined, path: string, line?: number) => {
    if (!editor) {
      toastError(ctx.t("toast.noEditor"))
      return { ok: false as const }
    }
    return call(() =>
      runner.launch({ kind: "editor", editor: editor.id, path, line, column: line ? 1 : undefined }),
    )
  }

  const remoteHost = async (session: MountedSession) => {
    const hosts = options.remote?.hosts ?? {}
    const direct = hosts[session.server.id] ?? hosts[session.server.name] ?? hosts[session.server.url]
    if (direct) return direct
    const value = await ctx.dialogs.prompt({
      title: ctx.t("prompt.remoteHost.title", { server: session.server.name }),
      placeholder: ctx.t("prompt.remoteHost.placeholder"),
    })
    return value?.trim() || undefined
  }

  const openRemote = async (session: MountedSession, path: string, line?: number) => {
    const host = await remoteHost(session)
    if (!host) {
      toastError(ctx.t("toast.noHost"))
      return { ok: false as const }
    }
    return call(() => runner.launch({ kind: "remote", host, path, line, column: line ? 1 : undefined }))
  }

  const openProject = async (session: MountedSession, editor: Editor | undefined = defaultEditor()) => {
    if (!session.server.local) return openRemote(session, session.directory)
    return openEditor(editor, session.directory)
  }

  const openTerminal = async (path: string) => call(() => runner.launch({ kind: "terminal", path }))

  const openActive = async (session: MountedSession, screen: SessionScreen) => {
    const file = fileTarget(session, screen)
    if (!file) {
      toastError(ctx.t("toast.noFile"))
      return
    }
    if (!session.server.local) return openRemote(session, file.absolute, file.line)
    await openEditor(defaultEditor(), file.absolute, file.line)
  }

  const openChanges = async (session: MountedSession, screen: SessionScreen) => {
    const files = changedFiles(session, screen)
    if (files.length === 0) {
      toastError(ctx.t("toast.noChanges"))
      return
    }
    const limited = files.slice(0, 30)
    if (!session.server.local) {
      const host = await remoteHost(session)
      if (!host) {
        toastError(ctx.t("toast.noHost"))
        return
      }
      for (const file of limited) await call(() => runner.launch({ kind: "remote", host, path: file.absolute }))
      return
    }
    const editor = defaultEditor()
    for (const file of limited) await openEditor(editor, file.absolute)
  }

  const copyFileLine = (session: MountedSession, screen: SessionScreen) => {
    const file = fileTarget(session, screen)
    if (!file) {
      toastError(ctx.t("toast.noFile"))
      return
    }
    copy(file.line ? `${file.absolute}:${file.line}` : file.absolute)
  }

  const parseRemote = (remote: string) => {
    const cleaned = remote.trim().replace(/\.git$/, "")
    const http = cleaned.match(/^https?:\/\/([^/]+)\/(.+)$/)
    if (http) return { host: http[1]!, path: http[2]! }
    const ssh = cleaned.match(/^(?:(?:ssh|git):\/\/)?(?:[^@/]+@)?([^:/]+)[:/](.+)$/)
    if (ssh) return { host: ssh[1]!, path: ssh[2]! }
  }

  const relativeTo = (root: string, absolute: string) => {
    const normalized = root.replace(/[\\/]+$/, "")
    if (absolute === normalized) return ""
    const separator = normalized.includes("\\") ? "\\" : "/"
    const prefix = normalized + separator
    return absolute.startsWith(prefix) ? absolute.slice(prefix.length) : undefined
  }

  const openGit = async (session: MountedSession, screen: SessionScreen, file?: FileTarget) => {
    if (!session.server.local) {
      toastError(ctx.t("toast.gitLocalOnly"))
      return
    }
    let info: { remote?: string; branch?: string; root?: string; error?: string }
    try {
      info = await runner.git({ directory: session.directory })
    } catch (cause) {
      toastError(ctx.t("toast.gitFailed"), cause instanceof Error ? cause.message : String(cause))
      return
    }
    if (info.error || !info.remote) {
      toastError(ctx.t("toast.gitFailed"), info.error ?? info.remote)
      return
    }
    const parsed = parseRemote(info.remote)
    if (!parsed) {
      toastError(ctx.t("toast.gitFailed"), info.remote)
      return
    }
    const provider =
      options.git.provider === "auto" ? (parsed.host.includes("github") ? "github" : "gitlab") : options.git.provider
    const branch = info.branch ?? "HEAD"
    const root = info.root ?? session.directory
    const relative = file ? (relativeTo(root, file.absolute) ?? file.path) : ""
    const urlPath = relative
      .split("/")
      .filter(Boolean)
      .map((part) => encodeURIComponent(part))
      .join("/")
    const branchPath = branch
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/")
    const suffix = file?.line ? `#L${file.line}` : ""
    const base = `https://${parsed.host}/${parsed.path}`
    const url = !relative
      ? base
      : provider === "github"
        ? `${base}/blob/${branchPath}/${urlPath}${suffix}`
        : `${base}/-/blob/${branchPath}/${urlPath}${suffix}`
    ctx.system.openExternal(url)
  }

  const openFilePicker = async (session: MountedSession, screen: SessionScreen) => {
    const query = await ctx.dialogs.prompt({
      title: ctx.t("prompt.openFile.title"),
      placeholder: ctx.t("prompt.openFile.placeholder"),
    })
    if (!query) return
    const results = await screen.file.search(query, { limit: 50 }).catch(() => [])
    if (results.length === 0) {
      toastError(ctx.t("toast.noFile"))
      return
    }
    const picked =
      results.length === 1
        ? results[0]
        : await ctx.dialogs.select({
            title: ctx.t("choose.fileTitle"),
            options: results.map((path) => ({ title: path, value: path })),
          })
    if (!picked) return
    if (!session.server.local) {
      await openRemote(session, absolute(screen, picked))
      return
    }
    await openEditor(defaultEditor(), absolute(screen, picked))
  }

  const openSnippet = async (code: string, language?: string) => {
    const result = await call(() =>
      runner.launch({ kind: "snippet", content: code, language, editor: defaultEditor()?.id }),
    )
    if (result.ok)
      ctx.toast.show({ variant: "success", title: ctx.t("toast.snippet"), description: result.path })
  }

  function HeaderOpenIn(props: { session: MountedSession; screen: SessionScreen }) {
    const Button = () => {
      const live = openIn()
      return live.status === "active" ? live.value.Button : undefined
    }

    return (
      <Show when={showHeader()}>
        <Dynamic component={Button()} session={props.session} screen={props.screen} />
      </Show>
    )
  }

  function ProjectMenu(props: { session: MountedSession; screen: SessionScreen }) {
    const remote = () => !props.session.server.local
    return (
      <Show when={showMenu()}>
        <ctx.ui.MenuSeparator />
        <Show
          when={!remote()}
          fallback={
            <ctx.ui.MenuItem
              label={ctx.t("menu.remote")}
              icon="globe"
              onSelect={() => void openRemote(props.session, props.session.directory)}
            />
          }
        >
          <ctx.ui.MenuSub label={ctx.t("menu.openIn")} icon="outline-share">
            <For each={availableEditors()}>
              {(editor) => (
                <ctx.ui.MenuItem
                  label={editor.label}
                  icon="code"
                  onSelect={() => void openEditor(editor, props.session.directory)}
                />
              )}
            </For>
            <ctx.ui.MenuSeparator />
            <ctx.ui.MenuItem
              label={ctx.t("menu.reveal", { manager: manager() })}
              icon="folder"
              onSelect={() => reveal(props.session.directory)}
            />
          </ctx.ui.MenuSub>
          <ctx.ui.MenuItem
            label={ctx.t("menu.terminal")}
            icon="terminal"
            onSelect={() => void openTerminal(props.session.directory)}
          />
        </Show>
        <ctx.ui.MenuItem
          label={ctx.t("menu.git")}
          icon="globe"
          onSelect={() => void openGit(props.session, props.screen)}
        />
        <ctx.ui.MenuItem
          label={ctx.t("command.copyPath")}
          icon="outline-copy"
          keys={ctx.keybinds.keybind(`${ctx.id}.copy-path`)}
          onSelect={() => copy(props.session.directory)}
        />
      </Show>
    )
  }

  function PanelActions(props: { session: MountedSession; screen: SessionScreen }) {
    const file = () => fileTarget(props.session, props.screen)
    const hasChanges = () => (liveChanges()?.diffs(props.session).length ?? 0) > 0
    const items = (): UiMenuEntry[] => [
      {
        label: ctx.t("panel.openFile"),
        icon: "code",
        disabled: !file(),
        onSelect: () => void openActive(props.session, props.screen),
      },
      {
        label: ctx.t("panel.copyFileLine"),
        icon: "outline-copy",
        disabled: !file(),
        onSelect: () => copyFileLine(props.session, props.screen),
      },
      {
        label: ctx.t("panel.openChanges"),
        icon: "file-tree",
        disabled: !hasChanges(),
        onSelect: () => void openChanges(props.session, props.screen),
      },
      { type: "separator" },
      {
        label: ctx.t("panel.terminal"),
        icon: "terminal",
        disabled: !props.session.server.local,
        onSelect: () => void openTerminal(props.session.directory),
      },
      {
        label: ctx.t("panel.git"),
        icon: "globe",
        disabled: !props.session.server.local || !file(),
        onSelect: () => void openGit(props.session, props.screen, file()),
      },
    ]

    return (
      <Show when={showPanel()}>
        <ctx.ui.Menu label={ctx.t("panel.label")} icon="outline-dots" trigger="icon" items={items()} />
      </Show>
    )
  }

  function Settings() {
    return (
      <ctx.ui.SettingsSection title={ctx.t("settings.section")}>
        <ctx.ui.SettingsRow
          id="open-in-header"
          title={ctx.t("settings.header")}
          description={ctx.t("settings.header.description")}
        >
          <ctx.ui.Switch
            label={ctx.t("settings.header")}
            hideLabel
            checked={showHeader()}
            onChange={(checked) =>
              prefs.update((draft) => {
                draft.header = checked
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-menu"
          title={ctx.t("settings.menu")}
          description={ctx.t("settings.menu.description")}
        >
          <ctx.ui.Switch
            label={ctx.t("settings.menu")}
            hideLabel
            checked={showMenu()}
            onChange={(checked) =>
              prefs.update((draft) => {
                draft.menu = checked
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-titlebar"
          title={ctx.t("settings.titlebar")}
          description={ctx.t("settings.titlebar.description")}
        >
          <ctx.ui.Switch
            label={ctx.t("settings.titlebar")}
            hideLabel
            checked={showTitlebar()}
            onChange={(checked) =>
              prefs.update((draft) => {
                draft.titlebar = checked
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-panel"
          title={ctx.t("settings.panel")}
          description={ctx.t("settings.panel.description")}
        >
          <ctx.ui.Switch
            label={ctx.t("settings.panel")}
            hideLabel
            checked={showPanel()}
            onChange={(checked) =>
              prefs.update((draft) => {
                draft.panel = checked
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-codeblock"
          title={ctx.t("settings.codeblock")}
          description={ctx.t("settings.codeblock.description")}
        >
          <ctx.ui.Switch
            label={ctx.t("settings.codeblock")}
            hideLabel
            checked={showCodeBlock()}
            onChange={(checked) =>
              prefs.update((draft) => {
                draft.codeblock = checked
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-editor"
          title={ctx.t("settings.editor")}
          description={ctx.t("settings.editor.description")}
        >
          <ctx.ui.Select
            label={ctx.t("settings.editor")}
            options={availableEditors().map((editor) => ({ value: editor.id, label: editor.label }))}
            value={defaultEditor()?.id}
            onChange={(id) =>
              prefs.update((draft) => {
                draft.editor = id
              })
            }
          />
        </ctx.ui.SettingsRow>
        <ctx.ui.SettingsRow
          id="open-in-options"
          title={ctx.t("settings.options")}
          description={ctx.t("settings.options.description")}
        />
      </ctx.ui.SettingsSection>
    )
  }

  ctx.add(Command, (): Command => {
    const current = session()
    return {
      id: "open",
      title: ctx.t("command.open"),
      description: ctx.t("command.open.description"),
      group: ctx.t("title"),
      section: "navigation",
      bind: "mod+shift+e",
      enabled: !!current,
      run: async () => {
        const target = session()
        if (!target) return
        if (!target.server.local) return void openRemote(target, target.directory)
        const editor = await pickEditor()
        if (editor) await openEditor(editor, target.directory)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    return {
      id: "reveal",
      title: ctx.t("command.reveal", { manager: manager() }),
      description: ctx.t("command.reveal.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && !!desktop,
      run: () => {
        const target = session()
        if (target) reveal(target.directory)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    return {
      id: "copy-path",
      title: ctx.t("command.copyPath"),
      description: ctx.t("command.copyPath.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current,
      run: () => {
        const target = session()
        if (target) copy(target.directory)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    const currentScreen = screen()
    return {
      id: "open-file",
      title: ctx.t("command.openFile"),
      description: ctx.t("command.openFile.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && !!currentScreen,
      run: async () => {
        const target = session()
        const targetScreen = screen()
        if (target && targetScreen) await openFilePicker(target, targetScreen)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    const currentScreen = screen()
    const file = current && currentScreen ? fileTarget(current, currentScreen) : undefined
    return {
      id: "open-active",
      title: ctx.t("command.openActive"),
      description: ctx.t("command.openActive.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && !!file,
      run: async () => {
        const target = session()
        const targetScreen = screen()
        if (target && targetScreen) await openActive(target, targetScreen)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    const currentScreen = screen()
    const files = current && currentScreen ? changedFiles(current, currentScreen) : []
    return {
      id: "open-changes",
      title: ctx.t("command.openChanges"),
      description: ctx.t("command.openChanges.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && files.length > 0,
      run: async () => {
        const target = session()
        const targetScreen = screen()
        if (target && targetScreen) await openChanges(target, targetScreen)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    return {
      id: "open-terminal",
      title: ctx.t("command.openTerminal"),
      description: ctx.t("command.openTerminal.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && current.server.local,
      run: () => {
        const target = session()
        if (target) void openTerminal(target.directory)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    const currentScreen = screen()
    const file = current && currentScreen ? fileTarget(current, currentScreen) : undefined
    return {
      id: "copy-file-line",
      title: ctx.t("command.copyFileLine"),
      description: ctx.t("command.copyFileLine.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && !!file,
      run: () => {
        const target = session()
        const targetScreen = screen()
        if (target && targetScreen) copyFileLine(target, targetScreen)
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    const currentScreen = screen()
    const file = current && currentScreen ? fileTarget(current, currentScreen) : undefined
    return {
      id: "open-git",
      title: ctx.t("command.openGit"),
      description: ctx.t("command.openGit.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && current.server.local && !!file,
      run: () => {
        const target = session()
        const targetScreen = screen()
        if (target && targetScreen) void openGit(target, targetScreen, fileTarget(target, targetScreen))
      },
    }
  })

  ctx.add(Command, (): Command => {
    const current = session()
    return {
      id: "open-remote",
      title: ctx.t("command.openRemote"),
      description: ctx.t("command.openRemote.description"),
      group: ctx.t("title"),
      section: "navigation",
      enabled: !!current && !current.server.local,
      run: () => {
        const target = session()
        if (target) void openRemote(target, target.directory)
      },
    }
  })

  ctx.add(Slot, {
    at: "session.header",
    order: 10,
    render: (input) => <HeaderOpenIn session={input.session} screen={input.screen} />,
  })

  ctx.add(Slot, {
    at: "session.location.menu",
    render: (input) => <ProjectMenu session={input.session} screen={input.screen} />,
  })

  ctx.add(Slot, {
    at: "session.panel.end",
    order: 10,
    render: (input) => <PanelActions session={input.session} screen={input.screen} />,
  })

  ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
    const current = session()
    if (!showTitlebar() || !current) return
    return {
      id: "open-in",
      label: ctx.t("titlebar.label"),
      title: ctx.t("titlebar.title"),
      icon: "code",
      run: () => void openProject(current),
    }
  })

  ctx.add(CodeBlockAction, (): CodeBlockAction | undefined => {
    if (!showCodeBlock()) return
    return {
      id: "open",
      languages: CODE_LANGUAGES,
      icon: "code",
      get title() {
        return ctx.t("codeblock.open")
      },
      order: -10,
      run: (input) => void openSnippet(input.code, input.language),
    }
  })

  ctx.add(SettingsPage, {
    id: "open-in",
    page: "general",
    get title() {
      return ctx.t("settings.section")
    },
    get entries() {
      return [
        {
          id: "open-in-header",
          title: ctx.t("settings.header"),
          description: ctx.t("settings.header.description"),
          keywords: "open in header vscode editor",
        },
        {
          id: "open-in-menu",
          title: ctx.t("settings.menu"),
          description: ctx.t("settings.menu.description"),
          keywords: "open in project menu",
        },
        {
          id: "open-in-titlebar",
          title: ctx.t("settings.titlebar"),
          description: ctx.t("settings.titlebar.description"),
          keywords: "titlebar pill",
        },
        {
          id: "open-in-panel",
          title: ctx.t("settings.panel"),
          description: ctx.t("settings.panel.description"),
          keywords: "review file line",
        },
        {
          id: "open-in-codeblock",
          title: ctx.t("settings.codeblock"),
          description: ctx.t("settings.codeblock.description"),
          keywords: "code block snippet",
        },
        {
          id: "open-in-editor",
          title: ctx.t("settings.editor"),
          description: ctx.t("settings.editor.description"),
          keywords: "default editor",
        },
        {
          id: "open-in-options",
          title: ctx.t("settings.options"),
          description: ctx.t("settings.options.description"),
          keywords: "custom editors terminal remote ssh",
        },
      ]
    },
    render: () => <Settings />,
  })
}
