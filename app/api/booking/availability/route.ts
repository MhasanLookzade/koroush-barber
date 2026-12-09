import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getAvailabilityForDate } from "@/lib/booking-engine"
import { getTehranDateString } from "@/lib/jalali"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const datesParam = searchParams.get("dates")

    if (datesParam) {
      const requestedDates = datesParam
        .split(",")
        .map((d) => d.trim())
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(0, 31)

      if (requestedDates.length === 0) {
        return NextResponse.json(
          { error: "فرمت تاریخ نامعتبر است (الگوی صحیح: YYYY-MM-DD)" },
          { status: 400 }
        )
      }

      const overrides = await prisma.scheduleOverride.findMany({
        where: { date: { in: requestedDates } },
        select: { date: true, isClosed: true, reason: true },
      })

      const overrideMap = new Map(overrides.map((o) => [o.date, o]))
      const days: Record<string, { isClosed: boolean; closedReason?: string }> = {}
      for (const dateStr of requestedDates) {
        const ov = overrideMap.get(dateStr)
        days[dateStr] = ov?.isClosed
          ? { isClosed: true, closedReason: ov.reason || "سالن در این تاریخ تعطیل است" }
          : { isClosed: false }
      }

      return NextResponse.json({ days })
    }

    const dateParam = searchParams.get("date") || getTehranDateString()
    const barberId = searchParams.get("barberId") || undefined

    // Validate date format YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return NextResponse.json(
        { error: "فرمت تاریخ نامعتبر است (الگوی صحیح: YYYY-MM-DD)" },
        { status: 400 }
      )
    }

    const availability = await getAvailabilityForDate(dateParam, barberId)
    return NextResponse.json(availability)
  } catch (error) {
    console.error("Availability error:", error)
    return NextResponse.json(
      { error: "خطا در محاسبه ظرفیت و زمان‌های خالی" },
      { status: 500 }
    )
  }
}
