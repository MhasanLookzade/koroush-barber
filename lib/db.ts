import fs from "fs"
import path from "path"
import { PrismaClient } from "@prisma/client"

function ensureDatabaseUrl(): void {
  if (process.env.DATABASE_URL) return

  const envPath = path.resolve(process.cwd(), ".env")
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const match = trimmed.match(/^DATABASE_URL\s*=\s*(.+)$/)
      if (match) {
        process.env.DATABASE_URL = match[1].trim().replace(/^["']|["']$/g, "")
        return
      }
    }
  }

  const defaultDbPath = path.resolve(process.cwd(), "prisma", "dev.db").replace(/\\/g, "/")
  process.env.DATABASE_URL = `file:${defaultDbPath}`
}

ensureDatabaseUrl()

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  sqliteConfigured: boolean | undefined
}

const logLevels: Array<"query" | "error" | "warn"> =
  process.env.PRISMA_LOG_QUERIES === "true"
    ? ["query", "error", "warn"]
    : process.env.NODE_ENV === "development"
      ? ["error", "warn"]
      : ["error"]

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: logLevels,
  })

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma

if (!globalForPrisma.sqliteConfigured && process.env.DATABASE_URL?.startsWith("file:")) {
  globalForPrisma.sqliteConfigured = true
  void (async () => {
    try {
      await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;")
      await prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;")
      await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;")
    } catch {
      // Ignore if DB file is not initialized yet (e.g. during build)
    }
  })()
}

export default prisma
