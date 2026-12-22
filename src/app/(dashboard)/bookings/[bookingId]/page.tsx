import { BookingDetailView } from "@/features/booking/views/BookingDetailView";

export default async function BookingDetailPage({params}: {params: Promise<{bookingId:string}>}) {
  const {bookingId} = await params;
  return <BookingDetailView id={bookingId} />;
}
