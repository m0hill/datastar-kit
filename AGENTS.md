# Agent instructions

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing code, and follow its design constraints and
code style. Run `pnpm check` before you finish.

- Do not rename imports or exports. Write `import { signals } from "./reply.js"`, not
  `import { signals as replySignals }`, even if nearby code does otherwise. Rename only when the
  module already has that name; otherwise use the name as declared, or a namespace import
  (`import * as reply`). `anti-slop/no-unneeded-import-alias` fails lint on the rest.
