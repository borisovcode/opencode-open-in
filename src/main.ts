import { execFile, spawn } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import type { OS } from "@opencode/plugin/gui"
import type { MainContext } from "@opencode/plugin/gui/main"
import {
  editorsFor,
  LINUX_TERMINALS,
  parseOptions,
  target,
  type Editor,
  type Options,
  type TerminalCandidate,
} from "./apps"
import { Runner } from "./ipc"

type LaunchKind = "editor" | "terminal" | "remote" | "snippet"

interface LaunchRequest {
  readonly kind: LaunchKind
  readonly editor?: string
  readonly path?: string
  readonly line?: number
  readonly column?: number
  readonly content?: string
  readonly language?: string
  readonly host?: string
}

interface LaunchResult {
  readonly ok: boolean
  readonly message?: string
  readonly path?: string
}

const platform = (): OS =>
  process.platform === "darwin" ? "macos" : process.platform === "win32" ? "windows" : "linux"

const exec = (command: string, args: readonly string[]) =>
  new Promise<string>((resolve, reject) => {
    execFile(command, [...args], { windowsHide: true, timeout: 10_000 }, (error, stdout) => {
      if (error) return reject(error)
      resolve(String(stdout))
    })
  })

const run = (command: string, args: readonly string[], cwd?: string) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(command, [...args], {
      cwd,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    })
    child.once("error", reject)
    child.once("spawn", () => {
      child.unref()
      resolve()
    })
  })

const substitute = (args: readonly string[], values: Readonly<Record<string, string | number | undefined>>) =>
  args.map((arg) => arg.replaceAll(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? "")))

const cacheDirectory = () => join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "opencode", "open-in")

const terminals = (os: OS): readonly TerminalCandidate[] => {
  if (os === "macos") return [{ command: "open", args: (dir) => ["-a", "Terminal", dir] }]
  if (os === "windows") return [{ command: "cmd", args: (dir) => ["/c", "start", "", "cmd", "/K", `cd /d ${dir}`] }]
  return LINUX_TERMINALS
}

const launchEditor = async (options: Options, input: LaunchRequest): Promise<LaunchResult> => {
  if (!input.path) return { ok: false, message: "No path" }
  const editors = editorsFor(platform(), options)
  const editor = editors.find((item) => item.id === input.editor) ?? editors[0]
  if (!editor) return { ok: false, message: "No editor configured" }
  const line = input.line
  const column = line ? (input.column ?? 1) : undefined
  const args = line ? editor.lineArgs : editor.args
  await run(
    editor.command,
    substitute(args, {
      file: input.path,
      line,
      column,
      target: target(input.path, line, column),
      dir: dirname(input.path),
    }),
  )
  return { ok: true }
}

const launchTerminal = async (options: Options, input: LaunchRequest): Promise<LaunchResult> => {
  const directory = input.path || process.cwd()
  const shell = process.env.SHELL || "/bin/sh"
  if (options.terminal) {
    await run(options.terminal.command, substitute(options.terminal.args, { dir: directory }), directory)
    return { ok: true }
  }
  for (const terminal of terminals(platform())) {
    try {
      await run(terminal.command, terminal.args(directory, shell), directory)
      return { ok: true }
    } catch {
      continue
    }
  }
  return { ok: false, message: "No terminal emulator found" }
}

const launchRemote = async (options: Options, input: LaunchRequest): Promise<LaunchResult> => {
  if (!input.path || !input.host) return { ok: false, message: "No remote path or host" }
  const remote = options.remote
  const command = remote?.command ?? "code"
  const line = input.line
  const column = line ? (input.column ?? 1) : undefined
  const args = line ? (remote?.lineArgs ?? ["--remote", "ssh-remote+{host}", "--goto", "{target}"]) : (remote?.args ?? ["--remote", "ssh-remote+{host}", "{path}"])
  await run(
    command,
    substitute(args, {
      host: input.host,
      path: input.path,
      line,
      column,
      target: target(input.path, line, column),
      dir: dirname(input.path),
    }),
  )
  return { ok: true }
}

const snippetExtension = (language: string | undefined) => {
  const aliases: Record<string, string> = {
    shell: "sh",
    bash: "sh",
    zsh: "sh",
    javascript: "js",
    typescript: "ts",
    jsx: "jsx",
    tsx: "tsx",
    python: "py",
    rust: "rs",
    kotlin: "kt",
    markdown: "md",
    yaml: "yml",
    powershell: "ps1",
  }
  const key = (language ?? "").toLowerCase()
  return aliases[key] ?? (key.replaceAll(/[^a-z0-9]+/g, "").slice(0, 16) || "txt")
}

const launchSnippet = async (options: Options, input: LaunchRequest): Promise<LaunchResult> => {
  if (input.content === undefined) return { ok: false, message: "No snippet content" }
  const directory = join(cacheDirectory(), "snippets")
  await mkdir(directory, { recursive: true })
  const file = join(
    directory,
    `snippet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${snippetExtension(input.language)}`,
  )
  await writeFile(file, input.content, "utf8")
  const opened = await launchEditor(options, { kind: "editor", editor: input.editor, path: file })
  return opened.ok ? { ...opened, path: file } : opened
}

const launch = async (options: Options, input: LaunchRequest): Promise<LaunchResult> => {
  try {
    if (input.kind === "editor") return await launchEditor(options, input)
    if (input.kind === "terminal") return await launchTerminal(options, input)
    if (input.kind === "remote") return await launchRemote(options, input)
    return await launchSnippet(options, input)
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : String(cause) }
  }
}

const git = async (directory: string) => {
  try {
    const [remote, branch, root] = await Promise.all([
      exec("git", ["-C", directory, "remote", "get-url", "origin"]).catch(() => ""),
      exec("git", ["-C", directory, "rev-parse", "--abbrev-ref", "HEAD"]).catch(() => ""),
      exec("git", ["-C", directory, "rev-parse", "--show-toplevel"]).catch(() => ""),
    ])
    return {
      remote: remote.trim() || undefined,
      branch: branch.trim() || undefined,
      root: root.trim() || directory,
    }
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : String(cause) }
  }
}

/** The plugin's main-process half: the only place that spawns editors, terminals and Git. */
export const main = (ctx: MainContext) => {
  const options = parseOptions(ctx.options)
  ctx.provide(Runner, {
    launch: (input) => launch(options, input),
    git: (input) => git(input.directory),
  })
}
