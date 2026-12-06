import {
  AttendanceRecord,
  FitnessGoal,
  Gender,
  GymSettings,
  Member,
  MessageLog,
  PaymentRecord,
  Trainer,
  WeightLog,
} from '../types';

const today = new Date();
const isoDate = (offsetDays = 0): string => {
  const d = new Date(today);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
const currentYear = today.getFullYear();
const currentMonthPrefix = isoDate(0).slice(0, 7);

export const TODAY_ISO = isoDate(0);

export const INITIAL_SETTINGS: GymSettings = {
  gym_name: 'IronPulse Fitness',
  tagline: 'Strength, Conditioning & Performance',
  logo_url: '',
  logo_initials: 'IP',
  currency_symbol: 'Rs',
};

export const INITIAL_TRAINERS: Trainer[] = [
  { id: 1, name: 'Coach Hamza Tariq', phone: '+923001112233', speciality: 'Strength & Hypertrophy', monthly_fee: 3500, capacity: 12 },
  { id: 2, name: 'Coach Ayesha Khan', phone: '+923214445566', speciality: 'Fat Loss & HIIT', monthly_fee: 3000, capacity: 10 },
  { id: 3, name: 'Coach Bilal Ahmed', phone: '+923337778899', speciality: 'Functional Mobility & Rehab', monthly_fee: 4000, capacity: 8 },
];

export const INITIAL_MEMBERS: Member[] = [
  { id: 1, name: 'Ali Raza', phone: '+923011234501', age: 26, gender: 'Male', height_cm: 176, starting_weight: 88.5, current_weight: 81.2, goal: 'lose weight', join_date: '2025-09-01', due_date: isoDate(-18), monthly_fee: 3000, needs_trainer: true, trainer_id: 2, trainer_fee: 3000, fee_status: 'Pending', status: 'Active' },
  { id: 2, name: 'Usman Farooq', phone: '+923011234502', age: 23, gender: 'Male', height_cm: 180, starting_weight: 64.0, current_weight: 71.5, goal: 'gain muscle', join_date: '2025-10-15', due_date: isoDate(12), monthly_fee: 3000, needs_trainer: true, trainer_id: 1, trainer_fee: 3500, fee_status: 'Verified', status: 'Active' },
  { id: 3, name: 'Sara Malik', phone: '+923011234503', age: 29, gender: 'Female', height_cm: 164, starting_weight: 70.0, current_weight: 63.4, goal: 'lose weight', join_date: '2025-11-05', due_date: isoDate(5), monthly_fee: 3000, needs_trainer: true, trainer_id: 2, trainer_fee: 3000, fee_status: 'Paid', status: 'Active' },
  { id: 4, name: 'Zainab Noor', phone: '+923011234504', age: 25, gender: 'Female', height_cm: 168, starting_weight: 58.0, current_weight: 58.6, goal: 'stay fit', join_date: '2026-01-10', due_date: isoDate(-11), monthly_fee: 2500, needs_trainer: false, trainer_id: null, trainer_fee: 0, fee_status: 'Pending', status: 'Active' },
  { id: 5, name: 'Hassan Javed', phone: '+923011234505', age: 31, gender: 'Male', height_cm: 174, starting_weight: 96.0, current_weight: 87.0, goal: 'lose weight', join_date: '2025-07-12', due_date: isoDate(-25), monthly_fee: 3000, needs_trainer: true, trainer_id: 2, trainer_fee: 3000, fee_status: 'Pending', status: 'Active' },
  { id: 6, name: 'Omar Siddiqui', phone: '+923011234506', age: 22, gender: 'Male', height_cm: 182, starting_weight: 68.5, current_weight: 74.8, goal: 'gain muscle', join_date: '2025-08-20', due_date: isoDate(19), monthly_fee: 3500, needs_trainer: true, trainer_id: 1, trainer_fee: 3500, fee_status: 'Verified', status: 'Active' },
  { id: 7, name: 'Fatima Zahra', phone: '+923011234507', age: 27, gender: 'Female', height_cm: 160, starting_weight: 62.0, current_weight: 59.0, goal: 'stay fit', join_date: '2026-02-01', due_date: isoDate(8), monthly_fee: 2500, needs_trainer: false, trainer_id: null, trainer_fee: 0, fee_status: 'Paid', status: 'Active' },
  { id: 8, name: 'Danish Iqbal', phone: '+923011234508', age: 34, gender: 'Male', height_cm: 178, starting_weight: 84.0, current_weight: 81.5, goal: 'stay fit', join_date: '2025-12-01', due_date: isoDate(-6), monthly_fee: 3000, needs_trainer: true, trainer_id: 3, trainer_fee: 4000, fee_status: 'Pending', status: 'Active' },
  { id: 9, name: 'Maham Tariq', phone: '+923011234509', age: 24, gender: 'Female', height_cm: 166, starting_weight: 54.0, current_weight: 57.2, goal: 'gain muscle', join_date: '2026-03-04', due_date: isoDate(22), monthly_fee: 3000, needs_trainer: true, trainer_id: 1, trainer_fee: 3500, fee_status: 'Verified', status: 'Active' },
  { id: 10, name: 'Kamran Akmal', phone: '+923011234510', age: 38, gender: 'Male', height_cm: 172, starting_weight: 92.0, current_weight: 89.4, goal: 'lose weight', join_date: '2024-11-10', due_date: isoDate(-14), monthly_fee: 3000, needs_trainer: false, trainer_id: null, trainer_fee: 0, fee_status: 'Pending', status: 'Active' },
  { id: 11, name: 'Sanaullah Butt', phone: '+923011234511', age: 28, gender: 'Male', height_cm: 175, starting_weight: 77.0, current_weight: 76.2, goal: 'stay fit', join_date: '2026-04-01', due_date: isoDate(15), monthly_fee: 2800, needs_trainer: false, trainer_id: null, trainer_fee: 0, fee_status: 'Verified', status: 'Active' },
  { id: 12, name: 'Hira Aslam', phone: '+923011234512', age: 30, gender: 'Female', height_cm: 163, starting_weight: 67.0, current_weight: 65.5, goal: 'lose weight', join_date: '2025-05-14', due_date: isoDate(-30), monthly_fee: 3000, needs_trainer: false, trainer_id: null, trainer_fee: 0, fee_status: 'Pending', status: 'Left' },
];

export const INITIAL_PAYMENTS: PaymentRecord[] = [
  { id: 1, member_id: 1, payment_date: '2024-11-05', amount: 6000, method: 'Cash', status: 'Verified', notes: 'Nov 2024 membership + trainer' },
  { id: 2, member_id: 10, payment_date: '2024-12-10', amount: 3000, method: 'Bank Transfer', status: 'Verified', notes: 'Dec 2024 membership' },
  { id: 3, member_id: 2, payment_date: `${currentYear}-01-15`, amount: 6500, method: 'Bank Transfer', status: 'Verified', notes: 'January billing' },
  { id: 4, member_id: 6, payment_date: `${currentYear}-02-18`, amount: 7000, method: 'Card', status: 'Verified', notes: 'February billing' },
  { id: 5, member_id: 3, payment_date: `${currentYear}-03-08`, amount: 6000, method: 'Easypaisa', status: 'Verified', notes: 'March billing' },
  { id: 6, member_id: 9, payment_date: `${currentYear}-04-04`, amount: 6500, method: 'JazzCash', status: 'Verified', notes: 'April billing' },
  { id: 7, member_id: 11, payment_date: `${currentYear}-05-02`, amount: 2800, method: 'Cash', status: 'Verified', notes: 'May billing' },
  { id: 8, member_id: 2, payment_date: `${currentYear}-08-12`, amount: 6500, method: 'Bank Transfer', status: 'Verified', notes: 'August billing' },
  { id: 9, member_id: 6, payment_date: `${currentYear}-10-14`, amount: 7000, method: 'Card', status: 'Verified', notes: 'October billing' },
  { id: 10, member_id: 3, payment_date: `${currentMonthPrefix}-02`, amount: 6000, method: 'Easypaisa', status: 'Paid', notes: 'Current month pending verification' },
  { id: 11, member_id: 7, payment_date: `${currentMonthPrefix}-03`, amount: 2500, method: 'Cash', status: 'Paid', notes: 'Current month cash payment' },
  { id: 12, member_id: 9, payment_date: TODAY_ISO, amount: 6500, method: 'Bank Transfer', status: 'Verified', notes: 'Today verified payment' },
  { id: 13, member_id: 11, payment_date: TODAY_ISO, amount: 2800, method: 'JazzCash', status: 'Verified', notes: 'Today membership renewal' },
];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  { id: 1, member_id: 1, attendance_date: isoDate(-3), check_in_time: '07:15:00', source: 'Admin' },
  { id: 2, member_id: 2, attendance_date: isoDate(-3), check_in_time: '08:05:00', source: 'Self' },
  { id: 3, member_id: 3, attendance_date: isoDate(-2), check_in_time: '09:30:00', source: 'Admin' },
  { id: 4, member_id: 6, attendance_date: isoDate(-2), check_in_time: '17:45:00', source: 'Self' },
  { id: 5, member_id: 2, attendance_date: isoDate(-1), check_in_time: '08:12:00', source: 'Self' },
  { id: 6, member_id: 3, attendance_date: isoDate(-1), check_in_time: '09:20:00', source: 'Admin' },
  { id: 7, member_id: 7, attendance_date: isoDate(-1), check_in_time: '18:05:00', source: 'Admin' },
  { id: 8, member_id: 9, attendance_date: isoDate(-1), check_in_time: '18:30:00', source: 'Self' },
  { id: 9, member_id: 2, attendance_date: TODAY_ISO, check_in_time: '07:45:00', source: 'Self' },
  { id: 10, member_id: 3, attendance_date: TODAY_ISO, check_in_time: '08:15:00', source: 'Admin' },
  { id: 11, member_id: 6, attendance_date: TODAY_ISO, check_in_time: '09:00:00', source: 'Self' },
  { id: 12, member_id: 9, attendance_date: TODAY_ISO, check_in_time: '10:20:00', source: 'Admin' },
  { id: 13, member_id: 11, attendance_date: TODAY_ISO, check_in_time: '11:05:00', source: 'Self' },
];

export const INITIAL_WEIGHT_LOGS: WeightLog[] = [
  { id: 1, member_id: 1, weight_kg: 88.5, logged_date: isoDate(-120), notes: 'Initial assessment' },
  { id: 2, member_id: 1, weight_kg: 86.2, logged_date: isoDate(-90), notes: 'Month 1 check-in' },
  { id: 3, member_id: 1, weight_kg: 84.1, logged_date: isoDate(-60), notes: 'Month 2 check-in' },
  { id: 4, member_id: 1, weight_kg: 82.6, logged_date: isoDate(-30), notes: 'Month 3 check-in' },
  { id: 5, member_id: 1, weight_kg: 81.2, logged_date: isoDate(-5), notes: 'Latest weigh-in' },
  { id: 6, member_id: 2, weight_kg: 64.0, logged_date: isoDate(-90), notes: 'Initial assessment' },
  { id: 7, member_id: 2, weight_kg: 66.8, logged_date: isoDate(-60), notes: 'Clean bulk phase 1' },
  { id: 8, member_id: 2, weight_kg: 69.2, logged_date: isoDate(-30), notes: 'Strength block PRs' },
  { id: 9, member_id: 2, weight_kg: 71.5, logged_date: isoDate(-3), notes: 'Latest weigh-in' },
  { id: 10, member_id: 3, weight_kg: 70.0, logged_date: isoDate(-75), notes: 'Initial assessment' },
  { id: 11, member_id: 3, weight_kg: 67.3, logged_date: isoDate(-45), notes: 'Cardio + deficit' },
  { id: 12, member_id: 3, weight_kg: 65.1, logged_date: isoDate(-20), notes: 'Steady fat loss' },
  { id: 13, member_id: 3, weight_kg: 63.4, logged_date: isoDate(-2), notes: 'Latest weigh-in' },
];

export const INITIAL_MESSAGE_LOGS: MessageLog[] = [
  {
    id: 1,
    member_id: 1,
    member_name: 'Ali Raza',
    phone: '+923011234501',
    direction: 'Outbound',
    message_body: 'Hi Ali Raza, your IronPulse Fitness fee of Rs 6000 is pending. Please deposit it. Reply YES to continue your gym or NO to leave.',
    delivery_status: 'Console Logged',
    created_at: `${isoDate(-1)} 10:15`,
  },
  {
    id: 2,
    member_id: 2,
    member_name: 'Usman Farooq',
    phone: '+923011234502',
    direction: 'Inbound',
    message_body: 'YES',
    delivery_status: 'Received',
    created_at: `${isoDate(-1)} 10:22`,
  },
];

export function computeBmi(weightKg: number, heightCm: number) {
  const heightM = Math.max(heightCm / 100, 0.5);
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1));
  let category = 'Normal';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi < 25) category = 'Normal';
  else if (bmi < 30) category = 'Overweight';
  else category = 'Obese';
  return { bmi, category };
}

export function buildDietPlan(weightKg: number, heightCm: number, age: number, gender: Gender, goal: FitnessGoal) {
  const s = gender === 'Male' ? 5 : gender === 'Female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + s;
  const tdee = bmr * 1.45;

  let calories = Math.round(tdee);
  let protein_g = Math.round(weightKg * 1.6);
  let fat_g = Math.round((calories * 0.28) / 9);
  let goal_note = 'Maintenance calories with balanced macros for sustained energy.';

  if (goal === 'lose weight') {
    calories = Math.max(Math.round(tdee - 450), 1350);
    protein_g = Math.round(weightKg * 2.0);
    fat_g = Math.round((calories * 0.25) / 9);
    goal_note = 'Calorie deficit (-450 kcal) with high protein to preserve lean muscle.';
  } else if (goal === 'gain muscle') {
    calories = Math.round(tdee + 350);
    protein_g = Math.round(weightKg * 2.1);
    fat_g = Math.round((calories * 0.25) / 9);
    goal_note = 'Controlled surplus (+350 kcal) to support hypertrophy and recovery.';
  }

  const carbs_g = Math.round(Math.max(calories - (protein_g * 4 + fat_g * 9), 200) / 4);

  const meals =
    goal === 'lose weight'
      ? [
          { slot: 'Meal 1 · Breakfast (08:00 AM)', title: 'Egg White & Oats Power Bowl', items: '4 egg whites + 1 whole egg, 45g rolled oats with chia seeds, green tea', calories: Math.round(calories * 0.22) },
          { slot: 'Meal 2 · Mid-Morning (11:00 AM)', title: 'Greek Yogurt & Berries', items: '150g low-fat yogurt, 10 almonds, half an apple', calories: Math.round(calories * 0.12) },
          { slot: 'Meal 3 · Lunch (02:00 PM)', title: 'Grilled Chicken & Quinoa Salad', items: '160g grilled chicken breast, 100g brown rice, cucumber & spinach', calories: Math.round(calories * 0.30) },
          { slot: 'Meal 4 · Post-Workout (05:30 PM)', title: 'Whey Shake & Banana', items: '1 scoop whey protein in water + 1 medium banana', calories: Math.round(calories * 0.14) },
          { slot: 'Meal 5 · Dinner (08:30 PM)', title: 'Baked Fish & Steamed Vegetables', items: '160g grilled fish or lean beef, steamed broccoli, zucchini', calories: Math.round(calories * 0.22) },
        ]
      : goal === 'gain muscle'
      ? [
          { slot: 'Meal 1 · Breakfast (08:00 AM)', title: 'Whole Eggs, Oats & Peanut Butter', items: '3 whole eggs + 2 egg whites, 80g oats with 1 tbsp peanut butter & banana', calories: Math.round(calories * 0.23) },
          { slot: 'Meal 2 · Mid-Morning (11:00 AM)', title: 'Cottage Cheese & Mixed Nuts', items: '150g paneer/cottage cheese, 25g walnuts & almonds, 1 whole wheat toast', calories: Math.round(calories * 0.15) },
          { slot: 'Meal 3 · Lunch (02:00 PM)', title: 'Chicken Breast, Basmati Rice & Greens', items: '200g chicken breast, 220g cooked rice, mixed vegetable stir-fry', calories: Math.round(calories * 0.28) },
          { slot: 'Meal 4 · Post-Workout (06:00 PM)', title: 'Mass Recovery Shake', items: '1.5 scoops whey protein, 300ml milk, 1 banana, 3 dates', calories: Math.round(calories * 0.14) },
          { slot: 'Meal 5 · Dinner (09:00 PM)', title: 'Lean Beef / Salmon & Sweet Potato', items: '180g lean steak or salmon, 200g roasted sweet potato, sautéed greens', calories: Math.round(calories * 0.20) },
        ]
      : [
          { slot: 'Meal 1 · Breakfast (08:00 AM)', title: 'Omelette & Whole-Grain Toast', items: '2 whole eggs + 2 egg whites, 2 multigrain toasts, seasonal fruit', calories: Math.round(calories * 0.22) },
          { slot: 'Meal 2 · Mid-Morning (11:00 AM)', title: 'Fruit & Roasted Chickpeas', items: '1 apple or pear, 30g roasted chickpeas or mixed nuts', calories: Math.round(calories * 0.12) },
          { slot: 'Meal 3 · Lunch (02:00 PM)', title: 'Grilled Protein Plate', items: '150g grilled chicken or lentils, 150g rice or 2 whole-wheat rotis, fresh salad', calories: Math.round(calories * 0.30) },
          { slot: 'Meal 4 · Evening Snack (05:30 PM)', title: 'Yogurt Smoothie or Boiled Eggs', items: '2 boiled eggs or 200ml yogurt smoothie with berries', calories: Math.round(calories * 0.14) },
          { slot: 'Meal 5 · Dinner (08:30 PM)', title: 'Herb Chicken & Roasted Veggies', items: '150g chicken or fish fillet, roasted bell peppers, carrots, light soup', calories: Math.round(calories * 0.22) },
        ];

  return { calories, protein_g, carbs_g, fat_g, goal_note, meals };
}
