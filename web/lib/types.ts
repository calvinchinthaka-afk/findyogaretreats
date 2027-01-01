import type { Policy } from "./policy.ts";
import type { CardRegion } from "./money.ts";
export type { Policy, CardRegion };

export type Role = "guest" | "host" | "teacher" | "prospective_teacher" | "moderator" | "admin";

export interface Profile {
  answers_seen_at?: string;
  /** What a moderator may use. Admins can use everything (see lib/staff.ts). */
  staff_areas?: string[];
  id: string; email: string; roles: Role[]; first_name: string | null; last_name: string | null; photo_url: string | null;
  bio: string | null; country_of_residence: string | null; preferred_language: string; currency: string; yoga_level: string | null;
  favourite_styles: string[]; why_yoga: string | null; retreat_goals: string | null; visibility: Record<string, boolean>;
  marketing_opt_in: boolean; created_at: string;
}

export interface GuestPrivate {
  user_id: string; phone: string | null; date_of_birth: string | null; emergency_contact_name: string | null;
  emergency_contact_relationship: string | null; emergency_contact_phone: string | null; dietary_needs: string | null;
  allergies: string | null; health_notes: string | null; health_consent: boolean; health_consent_at: string | null;
}

export interface Host {
  social?: import("./social.ts").Social | null;
  id: string; user_id: string | null; name: string; slug: string; bio: string | null; photo_url: string | null; location: string | null;
  country: string; website: string | null; stripe_account_id: string | null; payouts_enabled: boolean;
  verification_status: "unverified" | "pending" | "verified" | "rejected" | "suspended"; trust_status: "new" | "standard" | "trusted";
  risk_score: number; commission_rate: number | null; referral_commission_rate: number | null; founding_host: boolean;
  insurance_expiry_date: string | null; review_note: string | null; is_sample: boolean; created_at: string;
  application?: import("./host-application").HostApplication;
}

export interface Teacher {
  id: string; slug: string; user_id: string | null; host_id: string | null; is_sample: boolean; display_name: string; photo_url: string | null; styles: string[];
  certifications: { name: string; body?: string; verified?: boolean }[]; years_teaching: number | null; languages: string[]; story: Record<string, string>;
  location: string | null; country: string | null; expertise: string[] | null; tagline: string | null; media?: import("./teacher-media.ts").TeacherMedia | null;
  social?: import("./social.ts").Social | null; programmes?: import("./programmes.ts").Programme[] | null;
}

export type VerificationType = "id" | "bank" | "certificate" | "insurance" | "venue_call" | "other_insurance";
export interface Verification {
  id: string; host_id: string; type: VerificationType; status: "requested" | "pending" | "passed" | "failed" | "expired";
  evidence_path: string | null; note: string | null; checked_at: string | null; expires_at: string | null; created_at: string; details?: import("./registers").CheckDetails | null;
}

export interface Venue { id: string; host_id: string; name: string; country: string; region: string | null; lat: number | null; lng: number | null; timezone: string; wifi: string | null; house_rules: string | null }
export interface Room { id: string; venue_id: string; name: string; type: "shared" | "private"; beds: number; sort: number }

export type RetreatStatus = "draft" | "in_review" | "live" | "changes_needed" | "archived";
export type BalanceRule = "30_days_before" | "on_arrival";

/** The parts of a retreat that go through moderation. */
export interface RetreatContent {
  title: string; summary: string | null; description: string | null; country: string | null; location: string | null;
  types: string[]; styles: string[]; level: string; days: number; images: string[]; inclusions: string[];
  cancellation_policy: Policy; balance_rule: BalanceRule;
  details?: import("./retreat-details").RetreatDetails;
}

export interface Retreat extends RetreatContent {
  id: string; host_id: string; venue_id: string | null; slug: string; status: RetreatStatus; published_version_id: string | null;
  review_note: string | null; submitted_at: string | null; published_at: string | null; is_sample: boolean; created_at: string; updated_at: string;
  price_check_url?: string | null; booking_options?: import("./booking-options").BookingOptions | null; review_items?: { field: string; label: string; note: string; auto?: boolean }[];
}

export interface RetreatVersion {
  id: string; retreat_id: string; content: RetreatContent; status: "draft" | "in_review" | "approved" | "changes_needed" | "superseded";
  scan_flags: { field: string; kind: string; match: string }[]; note: string | null; submitted_at: string | null; reviewed_at: string | null; created_at: string;
}

export interface RoomOption { id: string; retreat_id: string; name: string; description: string | null; supplement_pence: number; sort: number; active: boolean;
  kind: "shared" | "private" | "dorm" | "villa" | "tent"; bed: string | null; sleeps: number; size_m2: number | null; features: string[]; photos: string[]; quantity?: number | null }
export interface RetreatDate {
  id: string; retreat_id: string; start_date: string; end_date: string; capacity: number; price_pp_pence: number;
  deposit_pp_pence: number; spots_left: number; status: "open" | "closed" | "cancelled";
  early_price_pp_pence?: number | null; early_until?: string | null; book_by?: string | null; source?: "host" | "open";
  /** The full price while an early bird price is on (price_pp_pence is then what a guest pays today). */
  full_price_pence?: number;
}

export type BookingStatus = "pending_payment" | "confirmed" | "cancelled" | "completed" | "expired";

export interface Booking {
  id: string; ref: string; guest_id: string; host_id: string; retreat_id: string; retreat_date_id: string; room_option_id: string | null;
  room_choice: string | null; guests_count: number; total_pence: number; deposit_pence: number; balance_pence: number;
  balance_due_date: string | null; balance_rule: BalanceRule; amount_paid_pence: number; amount_refunded_pence: number;
  commission_rate: number; referral: boolean; cancellation_policy: Policy; status: BookingStatus; booked_at: string | null;
  cooling_off_until: string | null; card_region: CardRegion | null; stripe_payment_intent_ids: string[]; on_hold: boolean;
  hold_reason: string | null; cancelled_by: string | null; cancelled_at: string | null; cancel_reason: string | null; created_at: string;
  extras?: import("./booking-options").BookedExtra[]; extras_pence?: number; extra_nights?: number; moved_from?: string | null; moved_at?: string | null;
}

export interface BookingGuestInfo {
  booking_id: string; arrival_local: string | null; departure_local: string | null; flight_number: string | null;
  pickup_needed: boolean | null; travel_plan: "retreat_only" | "part_of_longer_trip" | "continuous_travel" | null;
  yoga_level: string | null; room_id: string | null; host_notes: string | null;
  pre_arrival_form_status: "not_sent" | "sent" | "completed";
}

export interface Payment {
  id: string; booking_id: string; kind: "deposit" | "balance" | "full"; amount_pence: number;
  status: "pending" | "paid" | "failed" | "cancelled" | "refunded" | "partially_refunded";
  stripe_session_id: string | null; stripe_payment_intent: string | null; stripe_charge_id: string | null;
  card_country: string | null; card_region: CardRegion | null; amount_refunded_pence: number; paid_at: string | null; created_at: string;
  /** Paid by this gift voucher rather than a card. */
  voucher_id?: string | null;
  /** On a card payment: the voucher payment that goes with it. */
  voucher_payment_id?: string | null;
}

export interface Payout {
  id: string; booking_id: string; payment_id: string; host_id: string; kind: "main" | "holdback"; amount_pence: number;
  commission_pence: number; card_fee_pence: number; release_date: string; status: "scheduled" | "released" | "cancelled" | "failed";
  stripe_transfer_id: string | null; reversed_pence: number; released_at: string | null; error: string | null; created_at: string;
}

export interface ScheduleItem { time: string; title: string; kind: "yoga" | "meal" | "activity" | "free" | "travel"; note?: string }
export interface ScheduleDay { title: string; items: ScheduleItem[] }
export interface Schedule {
  id: string; retreat_date_id: string; days: ScheduleDay[]; welcome_note: string | null; template: string;
  colours: Record<string, string>; published_at: string | null; version: number; updated_at: string;
}
