/**
 * Payments Module DTOs — `/api/v1/payments`
 *
 * Maps to .NET `SkillBridge.Modules.Payments` response shapes.
 * Disbursement is currently locked by policy.
 */

/* ------------------------------------------------------------------ */
/*  Requests                                                          */
/* ------------------------------------------------------------------ */

export type PaymentGateway = "PayOS" | "VnPay";

export interface CreatePaymentRequest {
  bookingId: string;
  gateway: PaymentGateway;
  /** Optional — server uses the snapshot price; this is for client-side verification only. */
  amount?: number;
  returnUrl: string;
  cancelUrl: string;
  description?: string;
}

export interface WithdrawRequest {
  amount: number;
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

/* ------------------------------------------------------------------ */
/*  Responses                                                         */
/* ------------------------------------------------------------------ */

export interface CreatePaymentResponse {
  paymentId: string;
  orderCode: number;
  gateway: string;
  amount: number;
  currency: string;
  paymentUrl: string;
  /** PayOS only — VietQR payload. */
  qrCode?: string | null;
  /** PayOS only — bank account number for manual transfer. */
  accountNumber?: string | null;
  /** PayOS only — account holder name. */
  accountName?: string | null;
  /** PayOS only — bank BIN code. */
  bin?: string | null;
  expiresAtUtc: string;
}

export interface WalletResponse {
  id: string;
  userId: string;
  currency: string;
  balance: number;
  availableBalance: number;
  heldBalance: number;
  disbursementLocked: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface WalletTransactionResponse {
  id: string;
  walletId: string;
  type: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;
  referenceType: string;
  createdAtUtc: string;
}

export interface EscrowResponse {
  id: string;
  bookingId: string;
  status: "Holding" | "ReviewRequired";
  totalAmount: number;
  currency: string;
  platformFeeAmount: number | null;
  mentorNetAmount: number | null;
  releasedAtUtc: string | null;
  createdAtUtc: string;
  disbursementLocked: boolean;
}
