export type FeeStatus = 'Pending' | 'Paid' | 'Verified';
export type MemberStatus = 'Active' | 'Left';
export type Gender = 'Male' | 'Female' | 'Other';
export type FitnessGoal = 'lose weight' | 'gain muscle' | 'stay fit';
export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Card';

export interface Trainer {
  id: number;
  name: string;
  phone: string;
  speciality: string;
  monthly_fee: number;
  capacity: number;
}

export interface Member {
  id: number;
  name: string;
  phone: string;
  age: number;
  gender: Gender;
  height_cm: number;
  starting_weight: number;
  current_weight: number;
  goal: FitnessGoal;
  join_date: string;
  due_date: string;
  monthly_fee: number;
  needs_trainer: boolean;
  trainer_id: number | null;
  trainer_fee: number;
  fee_status: FeeStatus;
  status: MemberStatus;
}

export interface AttendanceRecord {
  id: number;
  member_id: number;
  attendance_date: string;
  check_in_time: string;
  source: 'Admin' | 'Self';
}

export interface PaymentRecord {
  id: number;
  member_id: number;
  payment_date: string;
  amount: number;
  method: PaymentMethod;
  status: FeeStatus;
  notes: string;
}

export interface WeightLog {
  id: number;
  member_id: number;
  weight_kg: number;
  logged_date: string;
  notes: string;
}

export interface MessageLog {
  id: number;
  member_id: number | null;
  member_name: string;
  phone: string;
  direction: 'Outbound' | 'Inbound';
  message_body: string;
  delivery_status: 'Sent' | 'Console Logged' | 'Failed' | 'Received';
  created_at: string;
}

export interface GymSettings {
  gym_name: string;
  tagline: string;
  logo_url: string;
  logo_initials: string;
  currency_symbol: string;
}
