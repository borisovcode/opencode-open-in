import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"
import { en, ru } from "./i18n"

/** The plugin's declarations: stored preferences and copy. */
export const definition = Plugin.define({
  stores: {
    prefs: Store.global(
      Schema.Struct({
        header: Schema.optional(Schema.Boolean),
        menu: Schema.optional(Schema.Boolean),
        titlebar: Schema.optional(Schema.Boolean),
        panel: Schema.optional(Schema.Boolean),
        codeblock: Schema.optional(Schema.Boolean),
        editor: Schema.optional(Schema.String),
      }),
      {},
    ),
  },
  i18n: { en, ru },
})
