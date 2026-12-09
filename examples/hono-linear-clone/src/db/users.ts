import type { Database } from "./index.js"
import { users } from "./schema.js"

const adjectives = ["Quiet", "Swift", "Bright", "Calm", "Bold", "Clever", "Lucky", "Sunny"]
const animals = ["Otter", "Falcon", "Panda", "Lynx", "Heron", "Koala", "Fox", "Orca"]
const pick = (words: readonly string[]) => words[Math.floor(Math.random() * words.length)] ?? ""

export const createGuest = async (db: Database) => {
  const handle = crypto.randomUUID().slice(0, 8)
  const [guest] = await db
    .insert(users)
    .values({ name: `${pick(adjectives)} ${pick(animals)}`, username: `guest-${handle}` })
    .returning()

  if (guest === undefined) {
    throw new Error("Failed to create a guest")
  }

  return guest
}
