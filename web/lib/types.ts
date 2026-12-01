export type Role = "guest" | "host" | "moderator" | "admin";

export interface Profile { id: string; email: string; full_name: string | null; phone: string | null; role: Role; created_at: string }

export interface Host {
  id: string; user_id: string; name: string; slug: string; bio: string | null; location: string | null;
  website: string | null; country: string; status: "pending" | "approved" | "rejected" | "suspended";
  review_note: string | null; stripe_account_id: string | null; payouts_enabled: boolean;
  commission_rate: number | null; created_at: string;
}

export type RetreatStatus = "draft" | "pending" | "approved" | "changes_requested" | "rejected" | "archived";
export type Policy = "free" | "flexible" | "moderate";

export interface Retreat {
  id: string; host_id: string; slug: string; title: string; summary: string | null; description: string | null;
  country: string | null; location: string | null; styles: string[]; level: string; days: number;
  images: string[]; includes: string[]; currency: string; cancellation_policy: Policy; free_cancel_days: number;
  deposit_percent: number; balance_due_days: number; booking_mode: "instant" | "request"; status: RetreatStatus;
  moderation_note: string | null; submitted_at: string | null; published_at: string | null; created_at: string; updated_at: string;
}

export interface Room { id: string; retreat_id: string; name: string; description: string | null; price: number; sort: number }
export interface RetreatDate { id: string; retreat_id: string; start_date: string; end_date: string; spaces: number }

export type BookingStatus = "pending_payment" | "requested" | "confirmed" | "declined" | "cancelled" | "completed" | "expired";

export interface Booking {
  id: string; ref: string; retreat_id: string; date_id: string; room_id: string; host_id: string; guest_id: string;
  guests: number; first_name: string; last_name: string; email: string; phone: string | null; experience: string | null;
  diet: string | null; note: string | null; currency: string; unit_price: number; total: number; deposit: number;
  balance: number; balance_due_date: string | null; amount_paid: number; amount_refunded: number; commission_rate: number;
  cancellation_policy: Policy; free_cancel_days: number; status: BookingStatus; on_hold: boolean; hold_reason: string | null;
  cancelled_by: string | null; cancelled_at: string | null; balance_reminded_at: string | null; created_at: string;
}

export interface Payment {
  id: string; booking_id: string; kind: "deposit" | "balance" | "full"; amount: number; currency: string;
  status: "pending" | "authorized" | "paid" | "failed" | "cancelled" | "refunded" | "partially_refunded";
  stripe_session_id: string | null; stripe_payment_intent: string | null; stripe_charge_id: string | null;
  amount_refunded: number; commission: number | null; host_amount: number | null; stripe_transfer_id: string | null;
  released_at: string | null; created_at: string;
}
