import { prisma } from "@/lib/db"
import { maskCustomerName, maskPhone } from "@/lib/auth"
import { formatJalaliFull, getTehranTimeString } from "@/lib/jalali"
import {
  BookingSuccessClient,
  type BookingSuccessAppointmentData,
} from "./BookingSuccessClient"

export const dynamic = "force-dynamic"

interface SearchParams {
  trackingCode?: string
  authority?: string
  failed?: string
  message?: string
}

export default async function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const trackingCode = params.trackingCode
  const isFailedParam = params.failed === "true"
  const failureMessage =
    params.message ||
    "تراکنش توسط درگاه پرداخت بانکی تایید نشد یا توسط کاربر لغو گردید."

  let initialAppointment: BookingSuccessAppointmentData | null = null
  let initialError: string | null = null

  if (!isFailedParam) {
    if (!trackingCode) {
      initialError = "کد پیگیری معتبری برای اعتبارسنجی ارائه نشده است."
    } else {
      const cleanCode = trackingCode.trim().toUpperCase()
      if (!/^KB-[A-Z0-9_-]{3,20}$/.test(cleanCode)) {
        initialError = "الگوی کد رهگیری نامعتبر است"
      } else {
        try {
          const appointment = await prisma.appointment.findUnique({
            where: { trackingCode: cleanCode },
            include: {
              service: true,
              barber: true,
              payments: {
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          })

          if (!appointment) {
            initialError = "نوبت مورد نظر در سامانه رزرواسیون یافت نشد."
          } else {
            initialAppointment = {
              id: appointment.id,
              trackingCode: appointment.trackingCode,
              customerName: maskCustomerName(appointment.customerName),
              customerPhone: maskPhone(appointment.customerPhone),
              serviceName: appointment.service.name,
              barberName: appointment.barber.name,
              status: appointment.status,
              dateUtc: appointment.date.toISOString(),
              jalaliFull: formatJalaliFull(appointment.date),
              time: getTehranTimeString(appointment.date),
              totalPrice: appointment.totalPrice,
              depositPaid: appointment.depositPaid,
              balanceDue: appointment.balanceDue,
              isRemainderPaid: appointment.isRemainderPaid,
              paymentRefId: appointment.payments[0]?.refId || null,
              paymentAuthority: appointment.payments[0]?.authority || null,
              createdAt: appointment.createdAt.toISOString(),
            }
          }
        } catch {
          initialError = "خطا در برقراری ارتباط با سرور و بررسی وضعیت پرداخت."
        }
      }
    }
  }

  return (
    <BookingSuccessClient
      initialAppointment={initialAppointment}
      initialError={initialError}
      isFailedParam={isFailedParam}
      failureMessage={failureMessage}
    />
  )
}
