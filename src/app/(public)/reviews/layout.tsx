import { RequireRole } from "@/components/auth/require-role";

export default function ReviewsLayout({children}: {children: React.ReactNode}) {
  return <RequireRole role="mentee" title="Đánh giá buổi học">{children}</RequireRole>;
}
