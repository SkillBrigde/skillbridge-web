# Giai đoạn 6 — Admin, xác minh mentor và Escrow

## Bàn giao cho Anti

Tiếp tục trong `D:\Projects\skillbridge-web`. Đọc `AGENTS.md` và hướng dẫn Next.js tương ứng trong `node_modules/next/dist/docs/`. Chạy `git status --short` trước khi sửa. Workspace có thay đổi chưa commit từ các giai đoạn trước. Giữ nguyên các thay đổi đó. Backend đối chiếu ở `D:\Projects\skillbridge-api`. Giai đoạn 6 mới khảo sát, chưa sửa code ứng dụng.

Mục tiêu là nối các API admin hiện có qua frontend, ưu tiên hai màn hình KYC và Escrow. Giữ theme, bố cục, component, khả năng dùng trên mobile. Chỉ hiển thị dữ liệu có nguồn rõ ràng. Với tính năng thiếu API, giữ vị trí trên giao diện và giải thích ngắn gọn lý do chưa khả dụng. Không tự bổ sung backend, đổi phân quyền hay tạo API giả.

## 1. Kết luận từ mã backend

Các đường dẫn dưới đây có tiền tố `/api/v1`. Đọc lại contract trên nhánh đang chạy nếu backend thay đổi.

| Nhóm | API | Phạm vi thực tế |
|---|---|---|
| Profiles | GET `/profiles/mentors` với `verificationStatus`, `searchTerm`, `page`, `pageSize` | Danh sách hồ sơ công khai, lọc được trạng thái xác minh. Đây chưa phải hàng đợi hồ sơ giấy tờ KYC. |
| Profiles | GET `/profiles/mentors/{mentorId}` | Hồ sơ, kỹ năng, kinh nghiệm, chứng chỉ, trạng thái xác minh. DTO hiện không trả userId, tên tài khoản, CCCD hoặc tài khoản ngân hàng. |
| Profiles | PUT `/profiles/mentors/{mentorId}/verification` | Chỉ Admin. Body `{"verificationStatus":"Verified"}`. Chấp nhận đúng ba trạng thái `Unverified`, `Pending`, `Verified`. Thành công trả 204. |
| Booking | GET `/booking/bookings`, `/booking/bookings/{bookingId}`, `/booking/bookings/{bookingId}/audit-logs` | Admin xem được danh sách, chi tiết và lịch sử đơn. Danh sách hỗ trợ `status`, `page`, `pageSize`. |
| Payments | GET `/payments/bookings/{bookingId}/escrow` | Service chỉ truy vấn khi người gọi là mentee hoặc mentor của đơn. Không có quyền xem toàn sàn dành riêng cho Admin. |
| Identity | GET `/identity/users`, GET `/identity/users/{userId}`, PUT `/identity/users/{userId}/status` | Danh sách, chi tiết, khóa hoặc kích hoạt tài khoản. Dùng ID tài khoản, tách biệt với ID hồ sơ mentor. |
| Catalog | POST, PUT, DELETE categories, POST và PUT skills, POST tags | Các thao tác ghi dành cho Admin. Tái sử dụng các API đọc danh mục hiện có. |
| Learning | GET danh sách và chi tiết `/learning/sessions`, notes, materials, download và action-items | Admin có quyền đọc theo bộ lọc của backend. Không bổ sung quyền sửa nội dung buổi học. |
| Recommendations | GET `/recommendations/mentors/{mentorId}/metrics` | Mentor và Admin được truy cập. Tách các chỉ số này khỏi kết quả xác minh. |

**Các file backend cần đọc khi triển khai**

- `src/Modules/Profiles/Endpoints/UpdateMentorVerificationEndpoint.cs`, `Application/Mentors/UpdateMentorVerificationCommand.cs`, `Application/Mentors/GetPublicMentorProfileQuery.cs` và `Application/DTOs/Responses/MentorProfileResponse.cs` trong module Profiles.
- `src/Modules/Payments/Application/PaymentsService.cs` tại `EscrowAsync`, `src/Modules/Payments/Endpoints/PaymentEndpoints.cs` và `src/Modules/Booking/Endpoints/BookingEndpoints.cs`. Kiểm tra cả điều kiện trong service dù endpoint chỉ ghi RequireAuthorization.
- `src/Modules/Identity/Endpoints/UsersEndpoints.cs`, `src/Modules/Catalog/Endpoints/CatalogEndpoints.cs`, `src/Modules/Learning/Endpoints/LearningEndpoints.cs` và `src/Modules/Recommendations/Endpoints/RecommendationEndpoints.cs`.

## 2. Thứ tự thực hiện

### 6.1. Mở route và bảo vệ dữ liệu

- [x] Thay logic chỉ cho phép `/admin/disputes` tại `src/app/(admin)/layout.tsx` bằng `RequireRole role="admin"` bao quanh children. Giữ Dispute ở trạng thái chưa khả dụng như giai đoạn 5. Chỉ mount component gọi API sau khi đã xác thực. Xóa dữ liệu cũ khi đổi tài khoản.
- [x] Thêm link KYC và Escrow vào `src/components/layout/UserDropdown.tsx` cho admin. Đổi đích mặc định của admin từ trang tranh chấp chưa hỗ trợ sang KYC. Giữ nguyên menu hai vai trò còn lại.
- [x] Dùng `src/lib/http-auth-client.ts` và BFF `src/app/api/v1/[...path]/route.ts` hiện có. Giữ cookie HttpOnly, xử lý refresh và lỗi HTTP. Không đưa token, giấy tờ hoặc dữ liệu tài khoản vào localStorage. Kiểm tra quyền ở backend vẫn là điều kiện bắt buộc.
- [x] Tái sử dụng `useRemote` với callback ổn định hoặc hook tương đương. Khi đổi bản ghi, bộ lọc hoặc trang, loại bỏ response cũ. Có trạng thái tải, rỗng, lỗi, thử lại và chặn gửi lặp.

### 6.2. KYC và xác minh mentor

File chính là `src/features/admin/views/AdminKycVerificationView.tsx`, `src/features/admin/components/AdminKycActionButtons.tsx`, `src/services/profiles.service.ts` và `src/types/api/profiles.types.ts`.

- [x] Thay `state.kyc`, `state.users`, `state.mentors` bằng `searchPublicMentors`. Giữ thanh chọn hồ sơ, thêm bộ lọc ba trạng thái và tất cả. Mở mặc định Pending, có đường sang Unverified kể cả khi Pending rỗng. Phân trang theo server, hiển thị totalCount.
- [x] Khi chọn hồ sơ, gọi `getPublicMentorProfile(mentorId)`. Giữ hai cột thông tin và chứng từ, hiển thị ID hồ sơ, headline, kỹ năng, kinh nghiệm, chứng chỉ, tổ chức cấp và ngày cấp khi có. Chỉ mở URL chứng chỉ HTTPS hợp lệ với noopener noreferrer. Không ghép tài khoản theo tên hoặc email phỏng đoán.
- [x] Giữ khung CCCD, ngân hàng và đối chiếu nhưng hiện “Chưa có dữ liệu xác minh từ hệ thống”. Bỏ ảnh mẫu, tên file giả, tỷ lệ Face-Match 98%, kết quả khớp tên 100% và lời khẳng định đã kiểm tra giấy tờ.
- [x] Giữ ba nút hiện tại, đổi nhãn theo tác dụng thực tế.

| Nút | Giá trị gửi |
|---|---|
| Xác minh hồ sơ mentor | Verified |
| Chuyển sang chờ xác minh | Pending |
| Đặt lại chưa xác minh | Unverified |

- [x] Dùng modal xác nhận hiển thị ID, trạng thái cũ và mới. Tắt nút trùng trạng thái, lúc đang tải hoặc đang gửi. Gọi `updateMentorVerification(mentorId,{verificationStatus})` với đúng ID đã xác nhận. Chỉ báo thành công sau 204. Đọc lại chi tiết và danh sách. Nếu hồ sơ rời bộ lọc, cập nhật lựa chọn, xử lý trang cuối trống. Khi lưu thành công nhưng tải lại lỗi, thông báo rõ và cho tải lại mà không gửi PUT lần nữa.
- [x] Không gửi `Rejected`, lý do hoặc ghi chú vì contract chưa nhận. Không thông báo đã gửi yêu cầu bổ sung cho mentor. Rà `src/features/mentors/views/MentorOnboardingView.tsx` đang đọc KYC local. Dùng `getMentorProfile()` để hiển thị trạng thái của chính mentor. Vô hiệu hóa phần nộp giấy tờ chưa có API và giữ các chức năng cập nhật hồ sơ đã hoạt động.

### 6.3. Escrow và tra cứu đơn

File chính là `src/features/admin/views/AdminEscrowManagementView.tsx`, `src/services/booking.service.ts` và `src/services/payments.service.ts`.

- [x] Giữ header, StatCard, bộ lọc, bảng và CopyButton. Các ô số dư Escrow, phí sàn, PayOS, VNPay và payout hiển thị dấu “—” cùng chú thích chưa có API toàn sàn. Nút đối soát bị vô hiệu hóa và có giải thích. Chỉ dùng “Làm mới” cho thao tác đọc lại dữ liệu.
- [x] Tách bảng có dữ liệu thật thành “Tra cứu đơn đặt lịch”. Dùng `listBookings`, lọc trạng thái và phân trang từ server. Hiển thị mã đơn, trạng thái Booking, dịch vụ, giá trị đơn kèm loại tiền và ngày tạo. Dùng `getBooking` và `getBookingAuditLogs` khi mở chi tiết. Ghi đúng tên “Lịch sử đơn”, không gắn nhãn sổ cái. Dùng giao diện chỉ đọc, tránh tái sử dụng các nút xác nhận hoặc hủy dành cho người tham gia.
- [x] Không suy luận tiền đang giữ từ Confirmed, tiền giải ngân từ Completed hoặc hoàn tiền từ RefundReview. Không dùng ví cá nhân admin để đại diện toàn sàn. Không gọi API escrow từng đơn hàng loạt rồi coi 404 là số dư 0. Không tự tạo mã bút toán, hash, kết quả đối soát, lệnh giải ngân hay hoàn tiền.
- [x] Ghi lại phần còn phụ thuộc backend gồm quyền đọc Escrow của Admin, số liệu tổng hợp theo loại tiền, danh sách bút toán phân trang, API đối soát và nhật ký thao tác. Chỉ nối khi có contract thật.

### 6.4. Các quyền admin khác đã có API

- [x] Kiểm tra service hiện có trước khi tạo file mới. Với Identity, bổ sung service và DTO còn thiếu. Tạo mục quản lý tài khoản riêng theo mẫu bảng admin. Danh sách dùng `page`, `pageSize`, `search`, `role`, `isActive`. Response có `page` và `totalPages`, không dùng giả định hasNextPage. Hiển thị chi tiết khi chọn tài khoản. PUT status gửi `{"isActive":false}` hoặc true sau xác nhận. Cấm tự khóa tài khoản, không tự động khóa khi chuyển trạng thái xác minh.
- [x] Với Catalog, rà `src/services/catalog.service.ts`. Tận dụng các hàm đọc, tạo, cập nhật danh mục và kỹ năng, xóa danh mục và tạo tag. Nối vào mục quản lý danh mục riêng theo style admin. Xác nhận trước khi xóa, giữ dữ liệu khi server từ chối. Không thêm thao tác xóa kỹ năng hoặc sửa tag nếu contract chưa có.
- [x] Trong chi tiết đơn, cho phép xem buổi học theo bookingId qua Learning. Chỉ tải nội dung khi admin mở từng buổi, dùng dữ liệu và quyền đọc backend trả về. Không dùng component phòng học có thao tác tham gia, kết thúc, nhắn tin hoặc sửa ghi chú. Đối với metrics, dùng `getMentorMetrics` khi mở phần thống kê mentor.
- [x] Chỉ gỡ action và state cũ trong `src/lib/store.ts`, `src/lib/domain.ts` sau khi tìm toàn bộ nơi sử dụng. Kiểm tra `reviewKyc`, `submitKyc`, `reconcile`, `state.kyc`, `state.ledger`, `state.payouts` và các bản sao component nút duyệt.

## 3. Kiểm thử và điều kiện bàn giao

- [x] Thêm `tests/admin.test.mjs` cho ánh xạ trạng thái, tách mentorId và userId, nút bị khóa khi đang gửi, đổi trang, không hiển thị số tiền giả và không tự khóa admin.
- [x] Cập nhật `tests/web.integration.test.mjs`. Test cũ đang mong `/admin/kyc` hiển thị FeatureUnavailable. Kiểm tra KYC, Escrow và Dispute đều có chặn tài khoản trước khi tải dữ liệu. Backend giả lập chỉ đặt trong test. Kiểm tra path, query, body, header auth, 204 và lỗi 401/403/404/409/5xx. Kiểm tra proxy không lộ token.
- [ ] Kiểm tra trình duyệt desktop và mobile với khách, mentee, mentor và admin. Thử đổi hồ sơ nhanh, lọc rỗng, hết phiên và cập nhật một hồ sơ thử nghiệm rồi tải lại. Không sửa hồ sơ thật, khóa tài khoản thật hoặc thực hiện giao dịch thật để thử.
- [x] Chạy trong `D:\Projects\skillbridge-web` theo thứ tự dưới đây. Test tích hợp cần bản build production mới.

```powershell
.\node_modules\.bin\tsc.cmd --noEmit --incremental false
npm run lint
npm run build
node --test tests/*.test.mjs
git diff --check
```

Khi bàn giao, liệt kê từng API đã nối, màn hình đã kiểm tra, kết quả test và hạn chế còn lại. Phân biệt kiểm thử proxy với kiểm thử end-to-end có backend thật. Chỉ báo hoàn tất phần xác minh trạng thái mentor và tra cứu đơn nếu backend vẫn chưa có KYC giấy tờ và sổ cái Escrow toàn sàn.
