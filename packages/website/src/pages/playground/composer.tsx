import { client, state } from "datastar-kit"

export const composerState = state("composer", { note: "" })

const COMPOSER_LIMIT = 140

export const ComposerDemo = () => (
  <div class="space-y-3">
    <textarea
      class="field min-h-24 resize-y"
      placeholder="Draft a release note"
      aria-label="Draft a release note"
      data-bind={composerState.refs.note}
    />
    <div class="flex items-center justify-between text-xs">
      <span
        class="font-mono text-fg-muted"
        data-text={client(
          [composerState],
          ({ $ }, { limit }) => `${limit - $.composer.note.length} characters left`,
          { limit: COMPOSER_LIMIT }
        )}
        data-class:text-danger={client(
          [composerState],
          ({ $ }, { limit }) => $.composer.note.length > limit,
          { limit: COMPOSER_LIMIT }
        )}
      />
      <button
        type="button"
        class="btn-secondary px-3 py-1.5 text-xs"
        data-on:click={client([composerState], ({ $ }) => {
          $.composer.note = ""
        })}
      >
        Clear
      </button>
    </div>
  </div>
)
