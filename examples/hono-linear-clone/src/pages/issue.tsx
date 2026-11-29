import { HTTPException } from "hono/http-exception"
import { event, get, mod, patch, post, read, reply, state } from "datastar-kit"
import { z } from "zod"
import { Field, pageHead, type App } from "../app.js"
import {
  createComment,
  loadIssue,
  type IssueComments,
  type IssueDetail,
  updateIssue
} from "../db/issue.js"
import { issuePriorityValues, issueStatusValues } from "../db/schema.js"
import { invalidations } from "../realtime/hub.js"
import { issuePriorities, issueStatuses } from "./workspace.js"

// Only a positive number matches, so any other id falls through to the app's 404.
const issuePath = "/issues/:id{[1-9][0-9]*}"

const propertiesSchema = z.object({
  status: z.enum(issueStatusValues),
  priority: z.enum(issuePriorityValues)
})

const commentSchema = z.object({
  body: z.string().trim().min(1, "Write a comment").max(1200, "Keep it under 1200 characters")
})

const properties = state("properties", {
  status: "todo",
  priority: "medium"
})

const comment = state("comment", {
  body: ""
})

const IssuePage = (props: { detail: IssueDetail }) => (
  <main
    class="min-h-screen bg-bg text-fg"
    data-signals={[
      comment,
      properties.from({ status: props.detail.issue.status, priority: props.detail.issue.priority })
    ]}
    data-init={get(`/issues/${props.detail.issue.id}/live`)}
  >
    <header class="h-15 border-b border-border flex items-center justify-between px-5 lg:px-8 bg-surface/40 backdrop-blur-md">
      <a
        href="/workspace"
        class="text-[13px] font-medium text-fg-secondary hover:text-fg hover:underline flex items-center gap-2"
      >
        <span class="text-fg-muted">‹</span> Workspace
      </a>
      <span class="section-label">Issue Detail</span>
    </header>
    <section class="mx-auto flex w-full max-w-3xl flex-col gap-5 p-5 lg:p-8">
      <IssuePageContent detail={props.detail} />
    </section>
  </main>
)

const IssuePageContent = (props: { detail: IssueDetail | null }) => (
  <div id="issue-page-content">
    {props.detail === null ? null : <IssueDetailView detail={props.detail} />}
  </div>
)

const IssueDetailView = (props: { detail: IssueDetail }) => {
  const { issue, comments } = props.detail
  return (
    <div class="flex flex-col gap-5">
      <IssueOverview issue={issue} />

      <IssueProperties issue={issue} />

      <IssueCommentsList comments={comments} />

      <form
        class="flex flex-col gap-3 bg-surface border border-border p-4"
        data-on:submit={mod(post(`/issues/${issue.id}/comments`), { prevent: true })}
      >
        <Field
          label="Add a comment"
          error={comment.errors.body}
        >
          <textarea
            class="field"
            rows={3}
            placeholder="Write a comment..."
            data-bind={comment.refs.body}
          ></textarea>
        </Field>
        <small
          class="text-danger text-[13px] font-medium min-h-4"
          data-text={comment.errors._form}
        ></small>
        <button
          type="submit"
          class="btn-primary self-start"
        >
          Post comment
        </button>
      </form>
    </div>
  )
}

const IssueOverview = (props: { issue: IssueDetail["issue"] }) => (
  <div
    id="issue-overview"
    class="bg-surface border border-border p-5"
  >
    <div class="flex items-center gap-2 mb-3">
      <span class="text-xs text-fg-muted select-none">›</span>
      <span class="font-mono text-[12px] text-fg-muted tracking-tight bg-surface-inset border border-border px-2 py-0.5 rounded-md">
        {props.issue.projectKey}-{props.issue.number}
      </span>
    </div>
    <h2 class="text-[18px] font-semibold text-fg leading-snug tracking-tight">
      {props.issue.title}
    </h2>
    <p
      class={`mt-2 text-[13px] leading-relaxed ${props.issue.description ? "text-fg-secondary" : "text-fg-muted italic"}`}
    >
      {props.issue.description || "No description provided."}
    </p>
  </div>
)

const IssueProperties = (props: { issue: IssueDetail["issue"] }) => (
  <div
    id="issue-properties"
    class="bg-surface border border-border p-4"
  >
    <h3 class="section-label mb-3">Properties</h3>
    <div
      class="flex flex-col bg-surface-inset border border-border rounded-xl px-3"
      data-on:change={patch(`/issues/${props.issue.id}`)}
    >
      <div class="grid grid-cols-[80px_1fr] items-center gap-3 py-2.5 border-b border-border-subtle">
        <label class="section-label">Status</label>
        <select
          class="field"
          data-bind={properties.refs.status}
        >
          {issueStatuses.map((status) => (
            <option value={status.value}>{status.label}</option>
          ))}
        </select>
      </div>
      <div class="grid grid-cols-[80px_1fr] items-center gap-3 py-2.5">
        <label class="section-label">Priority</label>
        <select
          class="field"
          data-bind={properties.refs.priority}
        >
          {issuePriorities.map((priority) => (
            <option value={priority.value}>{priority.label}</option>
          ))}
        </select>
      </div>
    </div>
  </div>
)

const IssueCommentsList = (props: { comments: IssueComments }) => (
  <div
    id="issue-comments"
    class="bg-surface border border-border p-4"
  >
    <h3 class="section-label mb-3">Comments ({props.comments.length})</h3>
    {props.comments.length === 0 ? (
      <p class="text-fg-muted text-[13px]">No comments yet.</p>
    ) : (
      <div class="flex flex-col gap-3">
        {props.comments.map((item) => (
          <article class="flex flex-col gap-1 bg-surface-inset border border-border border-l-border-strong border-l-4 p-3 rounded-lg">
            <span class="text-[13px] font-semibold text-fg-secondary">{item.authorName}</span>
            <p class="text-[13px] text-fg-secondary leading-relaxed">{item.body}</p>
          </article>
        ))}
      </div>
    )}
  </div>
)

export const registerIssuePage = (app: App) => {
  app.get(issuePath, async (c) => {
    const detail = await loadIssue(Number(c.req.param("id")))
    if (detail === null) {
      throw new HTTPException(404)
    }

    return reply.page(<IssuePage detail={detail} />, {
      title: `${detail.issue.projectKey}-${detail.issue.number} · Linear clone`,
      head: pageHead
    })
  })

  // Like the workspace, the live stream is the only place that renders the issue. Commands change
  // the data and publish an invalidation, and their replies only change their own state.
  app.get(`${issuePath}/live`, (c) => {
    const issueId = Number(c.req.param("id"))
    const render = async () => {
      const detail = await loadIssue(issueId)
      if (detail === null) return [event.patch(<IssuePageContent detail={null} />)]
      const { status, priority } = detail.issue
      // The selects show their signals, so a change made in another tab arrives as a signal patch.
      return [
        event.patch(<IssuePageContent detail={detail} />),
        event.signals(properties.patch({ status, priority }))
      ]
    }

    return reply.live((signal) => invalidations.subscribe(signal), render, {
      heartbeat: { intervalMs: 15_000, comment: "issue-detail" }
    })
  })

  app.patch(issuePath, async (c) => {
    const result = await read.validate(c.req.raw, properties, propertiesSchema)
    if (result.issues) return new Response(null, { status: 400 })
    await updateIssue(Number(c.req.param("id")), result.value)
    invalidations.publish()
    return reply.done()
  })

  app.post(`${issuePath}/comments`, async (c) => {
    const result = await read.validate(c.req.raw, comment, commentSchema)
    if (result.issues) return reply.signals(comment.invalid(result.issues))
    await createComment(c.get("user"), Number(c.req.param("id")), result.value.body)
    invalidations.publish()
    return reply.signals(comment.reset())
  })
}
