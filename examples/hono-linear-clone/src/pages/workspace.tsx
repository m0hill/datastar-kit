import { client, event, get, mod, post, read, reply, state } from "datastar-kit"
import { z } from "zod"
import { Field, pageHead, type App } from "../app.js"
import { createIssue, readIssues, type Issue } from "../db/issue.js"
import { createProject, readProjects, type Project } from "../db/workspace.js"
import {
  issuePriorityValues,
  issueStatusValues,
  type IssuePriority,
  type IssueStatus,
  type User
} from "../db/schema.js"
import { publishChange, roomChanges } from "../realtime/hub.js"

const projectSchema = z.object({
  name: z.string().trim().min(2, "Name the project"),
  key: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters")
    .max(8, "Keep keys short")
    .regex(/^[A-Z0-9]+$/i, "Use letters and numbers"),
  description: z.string().trim().max(240, "Keep it under 240 characters").optional()
})

const issueSchema = z.object({
  projectId: z.coerce.number().int().positive("Create a project first"),
  title: z.string().trim().min(3, "Write a clear title"),
  description: z.string().trim().max(2000, "Keep it under 2000 characters").optional(),
  status: z.enum(issueStatusValues),
  priority: z.enum(issuePriorityValues)
})

const newProject = state("newProject", {
  name: "",
  key: "",
  description: ""
})

// `_open` stays in the browser: the dialog opens and closes there, and the server never reads it.
const newIssue = state("newIssue", {
  _open: false,
  projectId: "",
  title: "",
  description: "",
  status: "todo",
  priority: "medium"
})

const closeIssueDialog = newIssue.refs._open.set(false)

// Below the lg breakpoint the sidebar is a drawer. Whether it is open stays in the browser.
const nav = state("_nav", { open: false })
const closeNav = nav.refs.open.set(false)

const CloseIcon = () => (
  <svg
    class="size-4 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
)

export const issueStatuses: Array<{
  value: IssueStatus
  label: string
  dotClass: string
}> = [
  { value: "backlog", label: "Backlog", dotClass: "bg-border-strong" },
  { value: "todo", label: "Todo", dotClass: "bg-fg-secondary" },
  { value: "in_progress", label: "In Progress", dotClass: "bg-warning" },
  { value: "done", label: "Done", dotClass: "bg-success" },
  { value: "canceled", label: "Canceled", dotClass: "bg-danger" }
]

export const issuePriorities: Array<{ value: IssuePriority; label: string }> = [
  { value: "none", label: "No priority" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" }
]

const Sidebar = (props: { user: User; projects: Project[] }) => (
  <aside
    id="sidebar"
    class="relative bg-surface border-r border-border text-fg-muted flex flex-col overflow-y-auto min-w-0 w-[min(300px,85vw)] h-full lg:w-full"
  >
    <div class="h-15 px-5 border-b border-border flex items-center justify-between shrink-0">
      <span class="text-[14px] font-semibold text-fg truncate">Linear clone</span>
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="btn h-9 w-9 p-0 lg:hidden"
          aria-label="Close menu"
          data-on:click={closeNav}
        >
          <CloseIcon />
        </button>
      </div>
    </div>

    <div class="px-5 py-3 border-b border-border-subtle shrink-0 flex items-center gap-2.5 text-[13px] text-fg-secondary">
      <span
        class="w-6 h-6 shrink-0 rounded-full bg-border flex items-center justify-center text-[11px] font-semibold text-fg-secondary"
        aria-hidden="true"
      >
        {props.user.name.charAt(0).toUpperCase()}
      </span>
      <span class="truncate">{props.user.name}</span>
    </div>

    <div class="flex-1 p-3 flex flex-col gap-6">
      <div class="flex flex-col gap-1">
        <h2 class="section-label px-2">Projects</h2>
        <ProjectList projects={props.projects} />
      </div>

      <div class="flex flex-col gap-2">
        <h2 class="section-label px-2">New project</h2>
        <form
          class="flex flex-col gap-3 px-2"
          data-on:submit={mod(post("/projects"), { prevent: true })}
        >
          <Field
            label="Name"
            error={newProject.errors.name}
          >
            <input
              class="field"
              placeholder="Engineering"
              data-bind={newProject.refs.name}
            />
          </Field>
          <Field
            label="Key"
            error={newProject.errors.key}
          >
            <input
              class="field"
              placeholder="ENG"
              maxlength={8}
              data-bind={newProject.refs.key}
            />
          </Field>
          <Field
            label="Description"
            error={newProject.errors.description}
          >
            <textarea
              class="field"
              rows={2}
              data-bind={newProject.refs.description}
            ></textarea>
          </Field>
          <small
            class="text-danger text-[13px] font-medium min-h-4"
            data-text={newProject.errors._form}
          ></small>
          <button
            type="submit"
            class="btn-primary"
          >
            Create project
          </button>
        </form>
      </div>
    </div>
  </aside>
)

const ProjectList = (props: { projects: Project[] }) => (
  <div class="flex flex-col gap-1">
    {props.projects.length === 0 ? (
      <p class="text-fg-muted text-[13px] px-2 py-2">Create a project to start tracking work.</p>
    ) : (
      props.projects.map((project) => (
        <div class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] text-fg-secondary hover:bg-surface-hover hover:text-fg transition-colors cursor-default">
          <span class="font-mono text-fg-muted text-[11px] min-w-9">{project.key}</span>
          <span class="truncate">{project.name}</span>
          <span
            class="ml-auto text-[12px] text-fg-muted tabular-nums"
            title="Open issues"
          >
            {project.openIssues}
          </span>
        </div>
      ))
    )}
  </div>
)

const StatusLabel = ({ status }: { status: Issue["status"] }) => {
  const currentStatus = issueStatuses.find((x) => x.value === status)
  if (!currentStatus) return <span class="text-fg-muted">{status}</span>
  return (
    <span class="flex items-center gap-1.5 text-[12px] text-fg-secondary whitespace-nowrap">
      <span class={`w-1.75 h-1.75 rounded-full ${currentStatus.dotClass}`}></span>
      {currentStatus.label}
    </span>
  )
}

const PriorityBadge = ({ priority }: { priority: Issue["priority"] }) => {
  const currentPriority = issuePriorities.find((x) => x.value === priority)
  if (!currentPriority) return null
  if (priority === "none") return <span class="text-[12px] text-fg-muted/50">—</span>
  const color =
    priority === "urgent" ? "text-danger" : priority === "high" ? "text-warning" : "text-fg-muted"
  return <span class={`text-[12px] whitespace-nowrap ${color}`}>{currentPriority.label}</span>
}

const AssigneeCell = ({ name }: { name: string | null }) => {
  if (!name) return <span class="inline-block w-5 text-center text-[12px] text-fg-muted/50">—</span>
  return (
    <span
      class="flex items-center gap-1.5 text-[11px] text-fg-secondary"
      title={name}
    >
      <span
        class="w-5 h-5 shrink-0 rounded-full bg-border flex items-center justify-center text-[10px] font-semibold text-fg-secondary"
        aria-hidden="true"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span class="max-md:sr-only truncate">{name}</span>
    </span>
  )
}

const Board = (props: { issues: Issue[] }) => (
  <section
    id="board"
    class="overflow-hidden rounded-lg border border-border bg-surface-card"
  >
    <div class="hidden md:grid grid-cols-[16px_72px_1fr_110px_80px_130px] gap-3 px-4 py-2 bg-surface border-b border-border text-[12px] font-medium text-fg-muted">
      <span></span>
      <span>ID</span>
      <span>Title</span>
      <span>Status</span>
      <span>Priority</span>
      <span>Assignee</span>
    </div>
    {props.issues.length === 0 ? (
      <div class="px-4 py-8">
        <p class="text-fg-muted text-[13px]">No issues yet. Create one above.</p>
      </div>
    ) : (
      props.issues.map((issue) => (
        <a
          href={`/issues/${issue.id}`}
          class="grid grid-cols-[auto_1fr_auto_auto] gap-x-2.5 gap-y-1.5 px-4 py-3 border-b border-border-subtle items-center transition-colors hover:bg-surface-card-hover active:bg-surface-card-hover md:grid-cols-[16px_72px_1fr_110px_80px_130px] md:gap-3 md:py-2.5"
          id={`issue-${issue.id}`}
        >
          <span
            class={`max-md:hidden w-1.75 h-1.75 rounded-full ${
              issueStatuses.find((status) => status.value === issue.status)?.dotClass ?? "bg-border"
            }`}
          ></span>
          <span class="row-start-1 md:row-start-auto font-mono text-[12px] text-fg-muted tabular-nums whitespace-nowrap">
            {issue.projectKey}-{issue.number}
          </span>
          <span class="row-start-2 col-start-1 col-span-4 min-w-0 text-[14px] leading-snug text-fg line-clamp-2 md:row-start-auto md:col-start-auto md:col-span-1 md:text-[13px] md:text-fg-secondary md:truncate">
            {issue.title}
          </span>
          <span class="row-start-1 min-w-0 md:row-start-auto">
            <StatusLabel status={issue.status} />
          </span>
          <span class="row-start-1 md:row-start-auto">
            <PriorityBadge priority={issue.priority} />
          </span>
          <span class="row-start-1 md:row-start-auto">
            <AssigneeCell name={issue.assigneeName} />
          </span>
        </a>
      ))
    )}
  </section>
)

const IssueProjectSelect = (props: { projects: Project[] }) => (
  <select
    id="issue-project-select"
    class="field"
    data-bind={newIssue.refs.projectId}
  >
    <option value="">Select project</option>
    {props.projects.map((project) => (
      <option value={project.id}>
        {project.key} · {project.name}
      </option>
    ))}
  </select>
)

const IssueModalForm = (props: { projects: Project[] }) => (
  <form
    class="bg-surface border border-border rounded-xl w-full flex flex-col gap-4 p-4 sm:p-5 max-h-[calc(100dvh-1.5rem)] overflow-y-auto shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
    data-on:submit={mod(post("/issues"), { prevent: true })}
  >
    <div class="flex items-center justify-between gap-3 border-b border-border pb-3 -mx-4 px-4 sm:-mx-5 sm:px-5 -mt-1">
      <h3 class="text-[14px] font-semibold text-fg">New issue</h3>
      <button
        type="button"
        class="btn h-9 w-9 p-0"
        aria-label="Close"
        data-on:click={closeIssueDialog}
      >
        <CloseIcon />
      </button>
    </div>
    <Field
      label="Title"
      error={newIssue.errors.title}
    >
      <input
        class="field"
        autofocus
        placeholder="Issue title"
        data-bind={newIssue.refs.title}
      />
    </Field>
    <Field
      label="Description"
      error={newIssue.errors.description}
    >
      <textarea
        class="field"
        rows={3}
        placeholder="Add a description..."
        data-bind={newIssue.refs.description}
      ></textarea>
    </Field>
    <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
      <div class="col-span-2 md:col-span-1">
        <Field
          label="Project"
          error={newIssue.errors.projectId}
        >
          <IssueProjectSelect projects={props.projects} />
        </Field>
      </div>
      <label class="flex flex-col gap-1.5 text-[13px] font-medium text-fg-secondary">
        Status
        <select
          class="field"
          data-bind={newIssue.refs.status}
        >
          {issueStatuses.map((status) => (
            <option value={status.value}>{status.label}</option>
          ))}
        </select>
      </label>
      <label class="flex flex-col gap-1.5 text-[13px] font-medium text-fg-secondary">
        Priority
        <select
          class="field"
          data-bind={newIssue.refs.priority}
        >
          {issuePriorities.map((priority) => (
            <option value={priority.value}>{priority.label}</option>
          ))}
        </select>
      </label>
    </div>
    <small
      class="text-danger text-[13px] font-medium min-h-4"
      data-text={newIssue.errors._form}
    ></small>
    <div class="flex justify-end gap-2 pt-4 border-t border-border max-sm:[&>*]:flex-1">
      <button
        type="button"
        class="btn"
        data-on:click={closeIssueDialog}
      >
        Cancel
      </button>
      <button
        type="submit"
        class="btn-primary"
      >
        Create
      </button>
    </div>
  </form>
)

const IssueModal = (props: { projects: Project[] }) => (
  <dialog
    id="issue-modal"
    class="bg-transparent p-0 m-0 max-w-none max-h-none w-full h-full border-0"
    data-effect={client([newIssue], ({ $, el }) => {
      if ($.newIssue._open && !el.open) el.showModal()
      if (!$.newIssue._open && el.open) el.close()
    })}
    data-on:close={closeIssueDialog}
  >
    {/* The overlay fills the dialog, so a click outside the form lands on the overlay itself. */}
    <div
      class="fixed inset-0 bg-black/70 flex items-start justify-center p-3 sm:pt-[10vh] sm:px-4"
      data-on:click={client([newIssue], ({ $, evt, el }) => {
        if (evt.target === el) $.newIssue._open = false
      })}
    >
      <div
        id="modal-content"
        class="w-full max-w-130"
      >
        <IssueModalForm projects={props.projects} />
      </div>
    </div>
  </dialog>
)

const Page = (props: { user: User; projects: Project[]; issues: Issue[] }) => (
  <main
    class="h-dvh grid grid-cols-1 lg:grid-cols-[260px_1fr] bg-bg overflow-hidden"
    data-signals={[newProject, newIssue, nav]}
    data-init={get("/workspace/live")}
  >
    <div
      class="nav-drawer"
      data-class:nav-open={nav.refs.open}
      data-on:keydown={mod(
        client([nav], ({ $, evt }) => {
          if (evt.key === "Escape") $._nav.open = false
        }),
        { window: true }
      )}
    >
      <div
        class="nav-backdrop"
        aria-hidden="true"
        data-on:click={closeNav}
      ></div>
      <Sidebar
        user={props.user}
        projects={props.projects}
      />
    </div>
    <section class="overflow-hidden min-w-0 flex flex-col">
      <header class="h-15 border-b border-border flex items-center justify-between gap-3 px-4 sm:px-6 shrink-0">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn h-9 w-9 p-0 lg:hidden"
            aria-label="Open menu"
            data-on:click={nav.refs.open.set(true)}
          >
            <svg
              class="size-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <h1 class="text-[14px] font-semibold text-fg">Issues</h1>
        </div>
        <button
          type="button"
          class="btn-primary h-9"
          data-on:click={newIssue.refs._open.set(true)}
        >
          New issue
        </button>
      </header>
      <div class="flex-1 overflow-auto p-3 sm:p-5 lg:p-7">
        <Board issues={props.issues} />
        <IssueModal projects={props.projects} />
      </div>
    </section>
  </main>
)

export const registerWorkspacePage = (app: App) => {
  app.get("/workspace", async (c) => {
    const user = c.get("user")
    const db = c.get("db")
    const [projects, issues] = await Promise.all([readProjects(db), readIssues(db)])
    return reply.page(
      <Page
        user={user}
        projects={projects}
        issues={issues}
      />,
      {
        title: "Linear clone",
        head: pageHead
      }
    )
  })

  // The live stream is the only place that renders workspace data. Commands change the data and
  // publish an invalidation, and their replies only change their own state.
  app.get("/workspace/live", (c) => {
    const user = c.get("user")
    const db = c.get("db")

    const render = async () => {
      const [projects, issues] = await Promise.all([readProjects(db), readIssues(db)])
      return [
        event.patch(
          <Sidebar
            user={user}
            projects={projects}
          />
        ),
        event.patch(<Board issues={issues} />),
        event.patch(<IssueProjectSelect projects={projects} />)
      ]
    }

    return reply.live((signal) => roomChanges(c.env, signal), render, {
      heartbeat: { intervalMs: 15_000, comment: "linear-clone" }
    })
  })

  app.post("/projects", async (c) => {
    const result = await read.validate(c.req.raw, newProject, projectSchema)
    if (result.issues) return reply.signals(newProject.invalid(result.issues))
    const project = await createProject(c.get("db"), c.get("user"), result.value)
    if (project === null) {
      return reply.signals(
        newProject.invalid([{ message: "Project keys must be unique", path: ["key"] }])
      )
    }

    await publishChange(c.env)
    return reply.signals(newProject.reset())
  })

  app.post("/issues", async (c) => {
    const result = await read.validate(c.req.raw, newIssue, issueSchema)
    if (result.issues) return reply.signals(newIssue.invalid(result.issues))
    const issue = await createIssue(c.get("db"), c.get("user"), result.value)
    await publishChange(c.env)
    return reply.stream([event.signals(newIssue.reset()), event.navigate(`/issues/${issue.id}`)])
  })
}
