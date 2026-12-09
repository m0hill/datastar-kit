import { and, eq, gt } from "drizzle-orm"
import type { Context, MiddlewareHandler } from "hono"
import { getCookie, setCookie } from "hono/cookie"
import type { AppBindings } from "../app.js"
import type { Database } from "../db/index.js"
import { sessions, users, type User } from "../db/schema.js"
import { createGuest } from "../db/users.js"

const cookieName = "linear_session"
const sessionMs = 1000 * 60 * 60 * 24 * 14

const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
}

const createSession = async (db: Database, userId: number) => {
  const id = randomToken()
  await db.insert(sessions).values({
    id,
    userId,
    expiresAt: new Date(Date.now() + sessionMs)
  })
  return id
}

const currentUser = async (c: Context<AppBindings>): Promise<User | null> => {
  const sessionId = getCookie(c, cookieName)
  if (sessionId === undefined) {
    return null
  }

  const [session] = await c
    .get("db")
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
    .limit(1)

  return session?.user ?? null
}

/**
 * Signs a visitor in as a new guest, unless they already are one, then sends them to the
 * workspace. It redirects instead of rendering, since the cookie set on `c` goes out only on a
 * response built from `c`.
 */
export const signInAsGuest = async (c: Context<AppBindings>) => {
  if ((await currentUser(c)) === null) {
    const db = c.get("db")
    const guest = await createGuest(db)
    setCookie(c, cookieName, await createSession(db, guest.id), {
      httpOnly: true,
      sameSite: "Lax",
      secure: new URL(c.req.url).protocol === "https:",
      path: "/",
      maxAge: Math.floor(sessionMs / 1000)
    })
  }

  return c.redirect("/workspace")
}

export const requireUser: MiddlewareHandler<AppBindings> = async (c, next) => {
  const user = await currentUser(c)
  if (user === null) {
    return c.redirect("/")
  }

  c.set("user", user)
  return next()
}
