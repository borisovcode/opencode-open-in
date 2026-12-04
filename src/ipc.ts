import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

const Kind = Schema.Literals(["editor", "terminal", "remote", "snippet"])

const LaunchInput = Schema.Struct({
  kind: Kind,
  editor: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
  line: Schema.optional(Schema.Number),
  column: Schema.optional(Schema.Number),
  content: Schema.optional(Schema.String),
  language: Schema.optional(Schema.String),
  host: Schema.optional(Schema.String),
})

const LaunchOutput = Schema.Struct({
  ok: Schema.Boolean,
  message: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
})

const GitInput = Schema.Struct({ directory: Schema.String })

const GitOutput = Schema.Struct({
  remote: Schema.optional(Schema.String),
  branch: Schema.optional(Schema.String),
  root: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
})

/** The bridge from the plugin's windows to its main process: launching editors, terminals and Git lookups. */
export const Runner = Ipc.define({
  id: "opencode-open-in.runner",
  methods: {
    launch: { input: LaunchInput, output: LaunchOutput },
    git: { input: GitInput, output: GitOutput },
  },
})
