/**
 * Local File-Based Database Setup & Bootstrap Script
 *
 * Ensures that cloning the repo and running `npm install` immediately yields
 * a ready-to-run project with a file-based SQLite database (prisma/dev.db),
 * generated Prisma Client, synced schema, and baseline configuration/admin users.
 *
 * When a PostgreSQL DATABASE_URL is explicitly configured in the environment or .env,
 * it leaves the external database untouched and only switches the Prisma provider + generates client.
 */

const fs = require("fs")
const path = require("path")
const crypto = require("crypto")
const { execSync } = require("child_process")

const ROOT_DIR = path.join(__dirname, "..")
const SCHEMA_PATH = path.join(ROOT_DIR, "prisma", "schema.prisma")
const ENV_PATH = path.join(ROOT_DIR, ".env")
const ENV_EXAMPLE_PATH = path.join(ROOT_DIR, ".env.example")
const PRISMA_CLIENT_DIR = path.join(ROOT_DIR, "node_modules", ".prisma", "client")

function readEnvValue(filePath, key) {
  if (!fs.existsSync(filePath)) return null
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const match = trimmed.match(new RegExp(`^${key}\\s*=\\s*(.+)$`))
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, "")
    }
  }
  return null
}

function ensureLocalEnvFile() {
  if (fs.existsSync(ENV_PATH)) return false

  const generatedSecret = crypto.randomBytes(32).toString("hex")
  let content

  if (fs.existsSync(ENV_EXAMPLE_PATH)) {
    content = fs
      .readFileSync(ENV_EXAMPLE_PATH, "utf8")
      .replace(
        /koroush-barber-local-dev-secret-key-change-in-production-2026/g,
        generatedSecret
      )
      .replace(
        /replace-with-a-64-character-random-secret-generated-by-openssl-rand-hex-32/g,
        generatedSecret
      )
  } else {
    content = [
      "# Local File-Based Database (SQLite)",
      'DATABASE_URL="file:./dev.db"',
      "",
      "# App",
      'NEXT_PUBLIC_APP_URL="http://localhost:3000"',
      'APP_TIMEZONE="Asia/Tehran"',
      "",
      "# Auth Secrets",
      `ADMIN_JWT_SECRET="${generatedSecret}"`,
      `NEXTAUTH_SECRET="${generatedSecret}"`,
      'NEXTAUTH_URL="http://localhost:3000"',
      "",
      "# Local Sandbox Providers",
      'PAYMENT_GATEWAY="MOCK"',
      'SMS_PROVIDER="MOCK"',
      "",
    ].join("\n")
  }

  fs.writeFileSync(ENV_PATH, content, "utf8")
  console.log("[DB Setup] Created .env with local file-based SQLite configuration.")
  return true
}

function syncSchemaProvider(targetProvider) {
  let schema = fs.readFileSync(SCHEMA_PATH, "utf8")
  const match = schema.match(/provider\s*=\s*"([^"]+)"\s*\r?\n\s*url\s*=\s*env\("DATABASE_URL"\)/)
  if (match && match[1] !== targetProvider) {
    console.log(`[DB Setup] Switching prisma/schema.prisma provider from "${match[1]}" to "${targetProvider}"...`)
    schema = schema.replace(
      /datasource db \{[\s\S]*?\}/,
      `datasource db {\n  provider = "${targetProvider}"\n  url      = env("DATABASE_URL")\n}`
    )
    fs.writeFileSync(SCHEMA_PATH, schema, "utf8")
  }
}

function resolveSqliteFilePath(databaseUrl) {
  const withoutProtocol = databaseUrl.replace(/^file:/, "").split("?")[0]
  return path.isAbsolute(withoutProtocol)
    ? withoutProtocol
    : path.resolve(ROOT_DIR, "prisma", withoutProtocol)
}

async function seedBaselineIfEmpty(databaseUrl) {
  process.env.DATABASE_URL = databaseUrl
  const { PrismaClient } = require("@prisma/client")
  const bcrypt = require("bcryptjs")

  const prisma = new PrismaClient()
  try {
    const [barberCount, serviceCount, adminCount] = await Promise.all([
      prisma.barber.count(),
      prisma.service.count(),
      prisma.adminUser.count(),
    ])

    if (barberCount > 0 && serviceCount > 0 && adminCount > 0) {
      return
    }

    console.log("[DB Setup] Seeding baseline salon configuration into local database...")

    // 1. Master Barber (Koroush)
    await prisma.barber.upsert({
      where: { id: "barber-kourosh" },
      update: {},
      create: {
        id: "barber-kourosh",
        name: "کوروش (مدیر و آرایشگر ارشد)",
        title: "استاد پیرایش و استایل مردانه",
        bio: "با ۱۵ سال تجربه تخصصی در طراحی استایل کلاسیک و مدرن مردانه در معتبرترین سالن‌های تهران.",
        phone: "09121112233",
        email: "kourosh@kouroshbarber.ir",
        rating: 5.0,
        reviewCount: 340,
        isActive: true,
      },
    })

    // 2. Working hours: 10:00 to 23:00 for every day of the week (0 to 6)
    for (let day = 0; day <= 6; day++) {
      await prisma.workingHour.upsert({
        where: {
          barberId_dayOfWeek: {
            barberId: "barber-kourosh",
            dayOfWeek: day,
          },
        },
        update: {},
        create: {
          barberId: "barber-kourosh",
          dayOfWeek: day,
          startTime: "10:00",
          endTime: "23:00",
          isWorking: true,
        },
      })
    }

    // 3. Services catalog
    const services = [
      {
        id: "srv-full-cut",
        name: "اصلاح کامل مو و صورت",
        description: "خدمت جامع پیرایش سر و ریش با طراحی اختصاصی فرم، خط‌زنی دقیق با تیغ سنتی، حوله گرم و سشوار حرفه‌ای",
        price: 1000000,
        depositPrice: 200000,
        duration: 60,
        category: "اصلاح و استایل",
        sortOrder: 1,
        image: "/images/service-full.jpg",
      },
      {
        id: "srv-hair-cut",
        name: "اصلاح مو",
        description: "کوتاهی کلاسیک و مدرن متناسب با فرم جمجمه و صورت، شست‌وشو با شامپوی ارگانیک و استایل نهایی",
        price: 750000,
        depositPrice: 150000,
        duration: 60,
        category: "اصلاح و استایل",
        sortOrder: 2,
        image: "/images/service-haircut.jpg",
      },
      {
        id: "srv-beard-trim",
        name: "اصلاح و مرتب‌سازی ریش و صورت",
        description: "فرم‌دهی متقارن ریش و سبیل، آنکارد با تیغ ژاپنی، بخور گرم و استفاده از روغن تقویتی طبیعی",
        price: 350000,
        depositPrice: 70000,
        duration: 60,
        category: "ریش و سبیل",
        sortOrder: 3,
        image: "/images/service-beard.jpg",
      },
      {
        id: "srv-fade-special",
        name: "اصلاح تخصصی فید و مدل مو",
        description: "اجرای دقیق انواع فید (Skin Fade, Taper, Drop Fade) با تلفیق تکنیک‌های قیچی و ماشین، تکسچرینگ مدرن",
        price: 850000,
        depositPrice: 170000,
        duration: 60,
        category: "اصلاح و استایل",
        sortOrder: 4,
        image: "/images/service-fade.jpg",
      },
      {
        id: "srv-vip-package",
        name: "پکیج ویژه اصلاح VIP",
        description: "پکیج شاهانه شامل اصلاح کامل سر و ریش، فیشیال عمیق پوست، ماسک طلا، ماساژ اسکالپ سر و پذیرایی ویژه سالن",
        price: 1300000,
        depositPrice: 260000,
        duration: 60,
        category: "پکیج‌های اختصاصی",
        sortOrder: 5,
        image: "/images/service-vip.jpg",
      },
      {
        id: "srv-wash-styling",
        name: "شست‌وشو و حالت‌دهی مو",
        description: "شست‌وشوی دو مرحله‌ای تقویتی، ماساژ آرامش‌بخش پوست سر، براشینگ و استایل با بهترین واکس و پمادهای مات",
        price: 200000,
        depositPrice: 40000,
        duration: 60,
        category: "مراقبت و استایل",
        sortOrder: 6,
        image: "/images/service-wash.jpg",
      },
      {
        id: "srv-facial-care",
        name: "پاکسازی و مراقبت پوست صورت",
        description: "بخور گرم، پاکسازی منافذ، اسکراب لایه‌بردار سلول‌های مرده، ماسک زغال فعال و آبرسانی عمیق با سرم طلا",
        price: 450000,
        depositPrice: 90000,
        duration: 60,
        category: "مراقبت پوست",
        sortOrder: 7,
        image: "/images/service-facial.jpg",
      },
      {
        id: "srv-hair-mask",
        name: "ماسک و مراقبت تخصصی مو",
        description: "درمان عمقی ساقه مو با کراتین سرد و ویتامینه ارگانیک، رفع خشکی و درخشان‌کننده تخصصی موهای آسیب‌دیده",
        price: 300000,
        depositPrice: 60000,
        duration: 60,
        category: "مراقبت و استایل",
        sortOrder: 8,
        image: "/images/service-mask.jpg",
      },
    ]

    for (const srv of services) {
      await prisma.service.upsert({
        where: { id: srv.id },
        update: {},
        create: srv,
      })
    }

    // 4. Default Admin Users (only if none exist)
    if (adminCount === 0) {
      const ownerPasswordHash = await bcrypt.hash("admin123456", 10)
      await prisma.adminUser.upsert({
        where: { username: "admin" },
        update: {},
        create: {
          username: "admin",
          name: "کوروش احمدی (مدیر)",
          role: "OWNER",
          passwordHash: ownerPasswordHash,
          isActive: true,
        },
      })

      const staffPasswordHash = await bcrypt.hash("staff123456", 10)
      await prisma.adminUser.upsert({
        where: { username: "staff" },
        update: {},
        create: {
          username: "staff",
          name: "علی رضایی (پذیرش و پرسنل)",
          role: "STAFF",
          passwordHash: staffPasswordHash,
          isActive: true,
        },
      })
    }

    // 5. Site Settings
    const settings = [
      { key: "salon_name", value: "آرایشگاه کوروش | Koroush Barber", group: "general", label: "نام آرایشگاه" },
      { key: "core_promise", value: "استایل حرفه‌ای، دقیقاً سر وقت شما.", group: "general", label: "شعار برند" },
      { key: "salon_address", value: "تهران، زعفرانیه، خیابان مقدس اردبیلی، مجتمع تجاری پیروز، طبقه ۲، واحد ۲۰۴", group: "general", label: "آدرس سالن" },
      { key: "salon_phone", value: "۰۲۱-۲۲۴۴۶۶۸۸", group: "general", label: "تلفن تماس ثابت" },
      { key: "support_mobile", value: "۰۹۱۲۳۴۵۶۷۸۹", group: "general", label: "موبایل پشتیبانی و واتساپ" },
      { key: "opening_time", value: "10:00", group: "business", label: "ساعت شروع کار" },
      { key: "closing_time", value: "23:00", group: "business", label: "ساعت پایان کار" },
      { key: "hold_expiry_minutes", value: "10", group: "business", label: "مدت اعتبار هلد موقت (دقیقه)" },
      { key: "cancellation_cutoff_hours", value: "12", group: "business", label: "فرصت لغو یا جابجایی نوبت (ساعت قبل)" },
      { key: "payment_mode", value: "MOCK", group: "payment", label: "حالت درگاه پرداخت (MOCK / ZARINPAL)" },
      { key: "sms_mode", value: "MOCK", group: "sms", label: "سامانه پیامک (MOCK / KAVENEGAR)" },
    ]

    for (const s of settings) {
      await prisma.siteSetting.upsert({
        where: { key: s.key },
        update: {},
        create: s,
      })
    }

    console.log("[DB Setup] Local file-based database initialized and seeded successfully.")
  } finally {
    await prisma.$disconnect()
  }
}

function ensurePrismaClientGenerated(childEnv) {
  const generatedIndex = path.join(PRISMA_CLIENT_DIR, "index.js")
  const generatedSchema = path.join(PRISMA_CLIENT_DIR, "schema.prisma")
  if (fs.existsSync(generatedIndex) && fs.existsSync(generatedSchema)) {
    const currentSchema = fs.readFileSync(SCHEMA_PATH, "utf8")
    const cachedSchema = fs.readFileSync(generatedSchema, "utf8")
    if (currentSchema === cachedSchema) {
      return
    }
  }

  try {
    ensurePrismaClientGenerated(childEnv)
  } catch (err) {
    if (fs.existsSync(generatedIndex)) {
      console.warn(
        "[DB Setup] Warning: Could not overwrite locked Prisma Client binary (likely a running dev server). Continuing with existing client."
      )
      return
    }
    throw err
  }
}

async function setupLocalDatabase(options = {}) {
  const quick = Boolean(options.quick || process.argv.includes("--quick"))

  if (!fs.existsSync(SCHEMA_PATH)) {
    return
  }

  ensureLocalEnvFile()

  const databaseUrl =
    process.env.DATABASE_URL || readEnvValue(ENV_PATH, "DATABASE_URL") || "file:./dev.db"
  const isPostgres =
    databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://")

  syncSchemaProvider(isPostgres ? "postgresql" : "sqlite")

  const childEnv = { ...process.env, DATABASE_URL: databaseUrl }

  if (isPostgres) {
    if (quick && fs.existsSync(PRISMA_CLIENT_DIR)) {
      return
    }
    ensurePrismaClientGenerated(childEnv)
    return
  }

  const dbFilePath = resolveSqliteFilePath(databaseUrl)
  if (
    quick &&
    fs.existsSync(ENV_PATH) &&
    fs.existsSync(PRISMA_CLIENT_DIR) &&
    fs.existsSync(dbFilePath)
  ) {
    return
  }

  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true })

  console.log(`[DB Setup] Initializing file-based SQLite database at ${dbFilePath}...`)
  ensurePrismaClientGenerated(childEnv)
  execSync("npx prisma db push --skip-generate", {
    stdio: "inherit",
    cwd: ROOT_DIR,
    env: childEnv,
  })

  await seedBaselineIfEmpty(databaseUrl)
}

module.exports = { setupLocalDatabase }

if (require.main === module) {
  setupLocalDatabase().catch((err) => {
    console.error("[DB Setup] Failed:", err)
    process.exit(1)
  })
}
