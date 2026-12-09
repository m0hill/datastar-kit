import { and, asc, count, eq, sql } from "drizzle-orm"
import type { Database } from "./index.js"
import { issues, projects, type User } from "./schema.js"

export const readProjects = async (db: Database) =>
  db
    .select({
      id: projects.id,
      name: projects.name,
      key: projects.key,
      description: projects.description,
      openIssues: count(issues.id)
    })
    .from(projects)
    .leftJoin(issues, and(eq(issues.projectId, projects.id), sql`${issues.status} != 'done'`))
    .groupBy(projects.id)
    .orderBy(asc(projects.name))

export type Project = Awaited<ReturnType<typeof readProjects>>[number]

export const createProject = async (
  db: Database,
  user: User,
  input: { name: string; key: string; description?: string | undefined }
) => {
  const [project] = await db
    .insert(projects)
    .values({
      name: input.name,
      key: input.key.toUpperCase(),
      description: input.description ?? "",
      createdById: user.id
    })
    .onConflictDoNothing({ target: projects.key })
    .returning()

  if (project === undefined) {
    return null
  }

  return project
}
