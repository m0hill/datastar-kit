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
import { publishChange, roomChanges } from "../realtime/hub.js"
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
      properties.from({
        status: props.detail.issue.status,
        priority: props.detail.issue.priority
      })
    ]}
    data-init={get(`/issues/${props.detail.issue.id}/live`)}
  >
    <header class="h-15 border-b border-border flex items-center px-4 sm:px-5 lg:px-8">
      <a
        href="/workspace"
        class="text-[13px] font-medium text-fg-secondary hover:text-fg flex items-center gap-2 -mx-2 px-2 py-2"
      >
        <span aria-hidden="true">←</span> Issues
      </a>
    </header>
    <section class="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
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
    <div class="flex flex-col gap-8">
      <IssueOverview issue={issue} />

      <IssueProperties issue={issue} />

      <section class="flex flex-col gap-5">
        <IssueCommentsList comments={comments} />

        <form
          class="flex flex-col gap-2"
          data-on:submit={mod(post(`/issues/${issue.id}/comments`), {
            prevent: true
          })}
        >
          <Field
            label="Add a comment"
            error={comment.errors.body}
          >
            <textarea
              class="field"
              rows={3}
              placeholder="Leave a comment…"
              data-bind={comment.refs.body}
            ></textarea>
          </Field>
          <small
            class="text-danger text-[13px] font-medium empty:hidden"
            data-text={comment.errors._form}
          ></small>
          <button
            type="submit"
            class="btn-primary py-2.5 max-sm:w-full sm:self-end"
          >
            Comment
          </button>
        </form>
      </section>
    </div>
  )
}

const IssueOverview = (props: { issue: IssueDetail["issue"] }) => (
  <div id="issue-overview">
    <p class="text-[12px] text-fg-muted">
      <span class="font-mono">
        {props.issue.projectKey}-{props.issue.number}
      </span>{" "}
      · {props.issue.projectName}
    </p>
    <h1 class="mt-2 text-[22px] font-semibold text-fg leading-snug">{props.issue.title}</h1>
    <p
      class={`mt-3 text-[14px] leading-relaxed ${props.issue.description ? "text-fg-secondary" : "text-fg-muted"}`}
    >
      {props.issue.description || "No description."}
    </p>
  </div>
)

const IssueProperties = (props: { issue: IssueDetail["issue"] }) => (
  <div
    id="issue-properties"
    class="grid grid-cols-2 gap-3 border-y border-border py-4"
    data-on:change={patch(`/issues/${props.issue.id}`)}
  >
    <label class="flex flex-col gap-1.5 text-[12px] font-medium text-fg-muted">
      Status
      <select
        class="field"
        data-bind={properties.refs.status}
      >
        {issueStatuses.map((status) => (
          <option value={status.value}>{status.label}</option>
        ))}
      </select>
    </label>
    <label class="flex flex-col gap-1.5 text-[12px] font-medium text-fg-muted">
      Priority
      <select
        class="field"
        data-bind={properties.refs.priority}
      >
        {issuePriorities.map((priority) => (
          <option value={priority.value}>{priority.label}</option>
        ))}
      </select>
    </label>
  </div>
)

const IssueCommentsList = (props: { comments: IssueComments }) => (
  <div
    id="issue-comments"
    class="flex flex-col gap-4"
  >
    <h2 class="text-[14px] font-semibold text-fg">
      Comments <span class="font-normal text-fg-muted">{props.comments.length}</span>
    </h2>
    {props.comments.length === 0 ? (
      <p class="text-fg-muted text-[13px]">No comments yet.</p>
    ) : (
      props.comments.map((item) => (
        <article class="flex gap-3">
          <span
            class="mt-0.5 w-6 h-6 shrink-0 rounded-full bg-border flex items-center justify-center text-[11px] font-semibold text-fg-secondary"
            aria-hidden="true"
          >
            {item.authorName.charAt(0).toUpperCase()}
          </span>
          <div class="min-w-0">
            <p class="text-[13px] font-medium text-fg">{item.authorName}</p>
            <p class="text-[14px] text-fg-secondary leading-relaxed">{item.body}</p>
          </div>
        </article>
      ))
    )}
  </div>
)

export const registerIssuePage = (app: App) => {
  app.get(issuePath, async (c) => {
    const detail = await loadIssue(c.get("db"), Number(c.req.param("id")))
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
      const detail = await loadIssue(c.get("db"), issueId)
      if (detail === null) return [event.patch(<IssuePageContent detail={null} />)]
      const { status, priority } = detail.issue
      // The selects show their signals, so a change made in another tab arrives as a signal patch.
      return [
        event.patch(<IssuePageContent detail={detail} />),
        event.signals(properties.patch({ status, priority }))
      ]
    }

    return reply.live((signal) => roomChanges(c.env, signal), render, {
      heartbeat: { intervalMs: 15_000, comment: "issue-detail" }
    })
  })

  app.patch(issuePath, async (c) => {
    const result = await read.validate(c.req.raw, properties, propertiesSchema)
    if (result.issues) return new Response(null, { status: 400 })
    await updateIssue(c.get("db"), Number(c.req.param("id")), result.value)
    await publishChange(c.env)
    return reply.done()
  })

  app.post(`${issuePath}/comments`, async (c) => {
    const result = await read.validate(c.req.raw, comment, commentSchema)
    if (result.issues) return reply.signals(comment.invalid(result.issues))
    await createComment(c.get("db"), c.get("user"), Number(c.req.param("id")), result.value.body)
    await publishChange(c.env)
    return reply.signals(comment.reset())
  })
}
