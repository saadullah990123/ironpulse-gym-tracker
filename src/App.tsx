import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sun,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { MonthlyRevenueChart, WeightProgressChart } from './components/Charts';
import {
  INITIAL_ATTENDANCE,
  INITIAL_MEMBERS,
  INITIAL_MESSAGE_LOGS,
  INITIAL_PAYMENTS,
  INITIAL_SETTINGS,
  INITIAL_TRAINERS,
  INITIAL_WEIGHT_LOGS,
  TODAY_ISO,
  buildDietPlan,
  computeBmi,
} from './data/seedData';
import {
  AttendanceRecord,
  FeeStatus,
  FitnessGoal,
  Gender,
  GymSettings,
  Member,
  MessageLog,
  PaymentMethod,
  PaymentRecord,
  Trainer,
  WeightLog,
} from './types';

type ActiveView =
  | 'dashboard'
  | 'members'
  | 'member_detail'
  | 'attendance'
  | 'trainers'
  | 'payments'
  | 'settings'
  | 'checkin';

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState<ActiveView>('dashboard');
  const [selectedMemberId, setSelectedMemberId] = useState<number>(1);

  // Core State (mirrors MySQL tables)
  const [settings, setSettings] = useState<GymSettings>(INITIAL_SETTINGS);
  const [trainers, setTrainers] = useState<Trainer[]>(INITIAL_TRAINERS);
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>(INITIAL_WEIGHT_LOGS);
  const [messageLogs, setMessageLogs] = useState<MessageLog[]>(INITIAL_MESSAGE_LOGS);

  // Search & Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [feeFilter, setFeeFilter] = useState<'All' | FeeStatus>('All');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Left' | 'All'>('Active');
  const [memberPage, setMemberPage] = useState(1);

  const [attendanceDate, setAttendanceDate] = useState(TODAY_ISO);
  const [attendanceSearch, setAttendanceSearch] = useState('');

  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'All' | FeeStatus>('All');

  // Modals & Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [trainerModalOpen, setTrainerModalOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<Trainer | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [broadcastSummary, setBroadcastSummary] = useState<{
    total: number;
    consoleLogged: number;
  } | null>(null);

  // Member Form State
  const [mName, setMName] = useState('');
  const [mPhone, setMPhone] = useState('+92');
  const [mAge, setMAge] = useState(25);
  const [mGender, setMGender] = useState<Gender>('Male');
  const [mHeight, setMHeight] = useState(175);
  const [mWeight, setMWeight] = useState(75);
  const [mGoal, setMGoal] = useState<FitnessGoal>('stay fit');
  const [mJoinDate, setMJoinDate] = useState(TODAY_ISO);
  const [mMonthlyFee, setMMonthlyFee] = useState(3000);
  const [mNeedsTrainer, setMNeedsTrainer] = useState(false);
  const [mTrainerId, setMTrainerId] = useState<string>('');

  // Trainer Form State
  const [tName, setTName] = useState('');
  const [tPhone, setTPhone] = useState('+92');
  const [tSpeciality, setTSpeciality] = useState('');
  const [tFee, setTFee] = useState(3000);
  const [tCapacity, setTCapacity] = useState(10);

  // Payment Modal State
  const [pMemberId, setPMemberId] = useState<number>(1);
  const [pAmount, setPAmount] = useState<number>(3000);
  const [pMethod, setPMethod] = useState<PaymentMethod>('Cash');
  const [pStatus, setPStatus] = useState<FeeStatus>('Paid');
  const [pNotes, setPNotes] = useState('Monthly fee');

  // Weight Log Form State
  const [newWeightKg, setNewWeightKg] = useState<string>('80');
  const [newWeightNotes, setNewWeightNotes] = useState<string>('');

  // Self Check-in & Webhook Simulator
  const [checkinPhone, setCheckinPhone] = useState('');
  const [checkinMsg, setCheckinMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [simPhone, setSimPhone] = useState('+923011234501');
  const [simReply, setSimReply] = useState<'YES' | 'NO'>('YES');

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  };

  const pushToast = (message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  const formatMoney = (val: number) => `${settings.currency_symbol} ${val.toLocaleString()}`;

  // Computed Dashboard Metrics
  const dashboardStats = useMemo(() => {
    const curYear = new Date().getFullYear();
    const curMonth = TODAY_ISO.slice(0, 7);
    const validPayments = payments.filter((p) => p.status === 'Paid' || p.status === 'Verified');

    const todayRevenue = validPayments
      .filter((p) => p.payment_date === TODAY_ISO)
      .reduce((acc, p) => acc + p.amount, 0);
    const monthlyRevenue = validPayments
      .filter((p) => p.payment_date.startsWith(curMonth))
      .reduce((acc, p) => acc + p.amount, 0);
    const yearlyRevenue = validPayments
      .filter((p) => p.payment_date.startsWith(String(curYear)))
      .reduce((acc, p) => acc + p.amount, 0);

    const activeMembers = members.filter((m) => m.status === 'Active');
    const pendingCount = activeMembers.filter((m) => m.fee_status === 'Pending').length;
    const presentToday = new Set(
      attendance.filter((a) => a.attendance_date === TODAY_ISO).map((a) => a.member_id)
    ).size;

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyChart = monthLabels.map((label, idx) => {
      const key = `${curYear}-${String(idx + 1).padStart(2, '0')}`;
      const mPay = validPayments.filter((p) => p.payment_date.startsWith(key));
      return {
        month: label,
        total_revenue: mPay.reduce((s, p) => s + p.amount, 0),
        verified_revenue: mPay.filter((p) => p.status === 'Verified').reduce((s, p) => s + p.amount, 0),
      };
    });

    const topDefaulters = activeMembers
      .filter((m) => m.fee_status === 'Pending')
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 5)
      .map((m) => {
        const diffMs = new Date(TODAY_ISO).getTime() - new Date(m.due_date).getTime();
        const daysOverdue = Math.max(Math.round(diffMs / 86400000), 0);
        return { ...m, total_due: m.monthly_fee + m.trainer_fee, daysOverdue };
      });

    return {
      todayRevenue,
      monthlyRevenue,
      yearlyRevenue,
      totalMembers: members.length,
      activeMembersCount: activeMembers.length,
      pendingCount,
      presentToday,
      monthlyChart,
      topDefaulters,
    };
  }, [members, payments, attendance]);

  // Filtered Members + Pagination
  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (feeFilter !== 'All' && m.fee_status !== feeFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.phone.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [members, memberSearch, feeFilter, statusFilter]);

  const perPage = 8;
  const totalMemberPages = Math.max(Math.ceil(filteredMembers.length / perPage), 1);
  const paginatedMembers = filteredMembers.slice((memberPage - 1) * perPage, memberPage * perPage);

  const getMonthlyVisits = (memberId: number) => {
    const curMonth = TODAY_ISO.slice(0, 7);
    return attendance.filter((a) => a.member_id === memberId && a.attendance_date.startsWith(curMonth)).length;
  };

  // Actions
  const handleToggleFeeStatus = (member: Member) => {
    const nextStatus: FeeStatus =
      member.fee_status === 'Pending' ? 'Paid' : member.fee_status === 'Paid' ? 'Verified' : 'Pending';
    const totalFee = member.monthly_fee + member.trainer_fee;

    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== member.id) return m;
        const nextDue = new Date(TODAY_ISO);
        nextDue.setMonth(nextDue.getMonth() + 1);
        return {
          ...m,
          fee_status: nextStatus,
          due_date: nextStatus === 'Paid' ? nextDue.toISOString().slice(0, 10) : m.due_date,
        };
      })
    );

    if (nextStatus === 'Paid') {
      const nextId = Math.max(0, ...payments.map((p) => p.id)) + 1;
      setPayments((prev) => [
        {
          id: nextId,
          member_id: member.id,
          payment_date: TODAY_ISO,
          amount: totalFee,
          method: 'Cash',
          status: 'Paid',
          notes: 'One-click fee payment',
        },
        ...prev,
      ]);
    } else if (nextStatus === 'Verified') {
      setPayments((prev) => {
        const idx = prev.findIndex((p) => p.member_id === member.id);
        if (idx === -1) return prev;
        const clone = [...prev];
        clone[idx] = { ...clone[idx], status: 'Verified' };
        return clone;
      });
    }

    pushToast(`${member.name}'s fee status updated to ${nextStatus}.`);
  };

  const openMemberModal = (m: Member | null) => {
    setEditingMember(m);
    setMName(m ? m.name : '');
    setMPhone(m ? m.phone : '+92');
    setMAge(m ? m.age : 25);
    setMGender(m ? m.gender : 'Male');
    setMHeight(m ? m.height_cm : 175);
    setMWeight(m ? m.current_weight : 75);
    setMGoal(m ? m.goal : 'stay fit');
    setMJoinDate(m ? m.join_date : TODAY_ISO);
    setMMonthlyFee(m ? m.monthly_fee : 3000);
    setMNeedsTrainer(m ? m.needs_trainer : false);
    setMTrainerId(m && m.trainer_id ? String(m.trainer_id) : '');
    setMemberModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (mName.trim().length < 2) {
      pushToast('Please enter a valid member name.', 'error');
      return;
    }
    if (!/^\+\d{8,15}$/.test(mPhone.trim())) {
      pushToast('Phone must include country code (e.g. +923011234501).', 'error');
      return;
    }

    let trainerId: number | null = null;
    let trainerFee = 0;
    if (mNeedsTrainer) {
      trainerId = Number(mTrainerId);
      const t = trainers.find((tr) => tr.id === trainerId);
      if (!t) {
        pushToast('Please select a trainer.', 'error');
        return;
      }
      const assigned = members.filter(
        (m) => m.status === 'Active' && m.trainer_id === t.id && m.id !== editingMember?.id
      ).length;
      if (assigned >= t.capacity) {
        pushToast(`${t.name} has reached capacity (${t.capacity}).`, 'error');
        return;
      }
      trainerFee = t.monthly_fee;
    }

    if (editingMember) {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === editingMember.id
            ? {
                ...m,
                name: mName.trim(),
                phone: mPhone.trim(),
                age: mAge,
                gender: mGender,
                height_cm: mHeight,
                current_weight: mWeight,
                goal: mGoal,
                join_date: mJoinDate,
                monthly_fee: mMonthlyFee,
                needs_trainer: mNeedsTrainer,
                trainer_id: trainerId,
                trainer_fee: trainerFee,
              }
            : m
        )
      );
      pushToast('Member updated.');
    } else {
      const newId = Math.max(0, ...members.map((m) => m.id)) + 1;
      const due = new Date(mJoinDate);
      due.setDate(due.getDate() + 30);
      setMembers((prev) => [
        {
          id: newId,
          name: mName.trim(),
          phone: mPhone.trim(),
          age: mAge,
          gender: mGender,
          height_cm: mHeight,
          starting_weight: mWeight,
          current_weight: mWeight,
          goal: mGoal,
          join_date: mJoinDate,
          due_date: due.toISOString().slice(0, 10),
          monthly_fee: mMonthlyFee,
          needs_trainer: mNeedsTrainer,
          trainer_id: trainerId,
          trainer_fee: trainerFee,
          fee_status: 'Pending',
          status: 'Active',
        },
        ...prev,
      ]);
      setWeightLogs((prev) => [
        ...prev,
        {
          id: Math.max(0, ...prev.map((w) => w.id)) + 1,
          member_id: newId,
          weight_kg: mWeight,
          logged_date: mJoinDate,
          notes: 'Initial starting weight',
        },
      ]);
      pushToast('Member added.');
    }
    setMemberModalOpen(false);
  };

  const handleConfirmDeleteMember = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    // Simulates ON DELETE CASCADE inside transaction
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setAttendance((prev) => prev.filter((a) => a.member_id !== id));
    setPayments((prev) => prev.filter((p) => p.member_id !== id));
    setWeightLogs((prev) => prev.filter((w) => w.member_id !== id));
    setMessageLogs((prev) => prev.filter((ml) => ml.member_id !== id));
    pushToast(`Deleted ${deleteTarget.name} and cascaded related records.`);
    setDeleteTarget(null);
    if (view === 'member_detail' && selectedMemberId === id) {
      setView('members');
    }
  };

  const handleWhatsAppBroadcast = () => {
    const active = members.filter((m) => m.status === 'Active');
    let nextId = Math.max(0, ...messageLogs.map((l) => l.id)) + 1;
    const newLogs: MessageLog[] = active.map((m) => {
      const total = Math.round(m.monthly_fee + m.trainer_fee);
      const body =
        m.fee_status === 'Pending'
          ? `Hi ${m.name}, your ${settings.gym_name} fee of ${settings.currency_symbol} ${total} is pending. Please deposit it. Reply YES to continue your gym or NO to leave.`
          : `Hi ${m.name}, your ${settings.gym_name} fee of ${settings.currency_symbol} ${total} is ${m.fee_status.toLowerCase()}. Reply YES to stay active or NO to leave.`;
      return {
        id: nextId++,
        member_id: m.id,
        member_name: m.name,
        phone: m.phone,
        direction: 'Outbound',
        message_body: body,
        delivery_status: 'Console Logged',
        created_at: `${TODAY_ISO} ${new Date().toTimeString().slice(0, 5)}`,
      };
    });
    setMessageLogs((prev) => [...newLogs.reverse(), ...prev]);
    setBroadcastSummary({ total: active.length, consoleLogged: active.length });
    pushToast(`Personalized WhatsApp reminders generated for ${active.length} active members.`);
  };

  const handleSimulateWebhookReply = (e: React.FormEvent) => {
    e.preventDefault();
    const target = members.find((m) => m.phone === simPhone);
    if (!target) {
      pushToast('No member found with selected phone.', 'error');
      return;
    }
    const nextLogId = Math.max(0, ...messageLogs.map((l) => l.id)) + 1;
    setMessageLogs((prev) => [
      {
        id: nextLogId,
        member_id: target.id,
        member_name: target.name,
        phone: target.phone,
        direction: 'Inbound',
        message_body: simReply,
        delivery_status: 'Received',
        created_at: `${TODAY_ISO} ${new Date().toTimeString().slice(0, 5)}`,
      },
      ...prev,
    ]);
    if (simReply === 'NO') {
      setMembers((prev) => prev.map((m) => (m.id === target.id ? { ...m, status: 'Left' } : m)));
      pushToast(`${target.name} replied NO -> marked as Left & admin notified.`);
    } else {
      setMembers((prev) => prev.map((m) => (m.id === target.id ? { ...m, status: 'Active' } : m)));
      pushToast(`${target.name} replied YES -> kept Active.`);
    }
  };

  const handleMarkAttendance = (memberId: number, source: 'Admin' | 'Self' = 'Admin') => {
    const exists = attendance.some(
      (a) => a.member_id === memberId && a.attendance_date === attendanceDate
    );
    if (exists) {
      pushToast('Attendance already marked for this date.');
      return;
    }
    const nextId = Math.max(0, ...attendance.map((a) => a.id)) + 1;
    setAttendance((prev) => [
      ...prev,
      {
        id: nextId,
        member_id: memberId,
        attendance_date: attendanceDate,
        check_in_time: new Date().toTimeString().slice(0, 8),
        source,
      },
    ]);
    pushToast('Attendance marked.');
  };

  const handleSaveTrainer = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTrainer) {
      setTrainers((prev) =>
        prev.map((t) =>
          t.id === editingTrainer.id
            ? { ...t, name: tName, phone: tPhone, speciality: tSpeciality, monthly_fee: tFee, capacity: tCapacity }
            : t
        )
      );
      pushToast('Trainer updated.');
    } else {
      const nextId = Math.max(0, ...trainers.map((t) => t.id)) + 1;
      setTrainers((prev) => [
        ...prev,
        { id: nextId, name: tName, phone: tPhone, speciality: tSpeciality, monthly_fee: tFee, capacity: tCapacity },
      ]);
      pushToast('Trainer added.');
    }
    setTrainerModalOpen(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const nextId = Math.max(0, ...payments.map((p) => p.id)) + 1;
    setPayments((prev) => [
      {
        id: nextId,
        member_id: pMemberId,
        payment_date: TODAY_ISO,
        amount: pAmount,
        method: pMethod,
        status: pStatus,
        notes: pNotes,
      },
      ...prev,
    ]);
    setMembers((prev) =>
      prev.map((m) => (m.id === pMemberId ? { ...m, fee_status: pStatus } : m))
    );
    setPaymentModalOpen(false);
    pushToast('Payment recorded and member fee status updated.');
  };

  const selectedMember = members.find((m) => m.id === selectedMemberId) || members[0];
  const selectedMemberWeights = useMemo(
    () =>
      selectedMember
        ? weightLogs
            .filter((w) => w.member_id === selectedMember.id)
            .sort((a, b) => a.logged_date.localeCompare(b.logged_date))
        : [],
    [weightLogs, selectedMember]
  );

  const selectedTrainerPreviewFee = useMemo(() => {
    if (!mNeedsTrainer || !mTrainerId) return 0;
    return trainers.find((t) => t.id === Number(mTrainerId))?.monthly_fee || 0;
  }, [mNeedsTrainer, mTrainerId, trainers]);

  const badgeStyle = (status: FeeStatus) => {
    if (status === 'Verified') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    }
    if (status === 'Paid') {
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    }
    return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800';
  };

  const navItems: { id: ActiveView; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <Activity className="w-4 h-4" /> },
    { id: 'members', label: 'Members', icon: <Users className="w-4 h-4" /> },
    { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'trainers', label: 'Trainers', icon: <Dumbbell className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon className="w-4 h-4" /> },
    { id: 'checkin', label: 'Self Check-In', icon: <UserCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="app-shell min-h-screen flex overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`app-sidebar fixed inset-y-0 left-0 z-40 w-[256px] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 overflow-hidden">
            {settings.logo_url ? (
              <img src={settings.logo_url} alt={settings.gym_name} className="w-full h-full object-cover" />
            ) : (
              settings.logo_initials
            )}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{settings.gym_name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{settings.tagline}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = view === item.id || (view === 'member_detail' && item.id === 'members');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">Saad Ullah</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Admin Session</div>
          </div>
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="p-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Reset to Dashboard"
          >
            <LogOut className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:ml-[256px] flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="app-topbar sticky top-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md border border-slate-200 dark:border-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-base sm:text-lg font-bold truncate">
              {view === 'dashboard' && 'Admin Dashboard'}
              {view === 'members' && 'Members Directory'}
              {view === 'member_detail' && `${selectedMember?.name || 'Member'} · Body & Diet`}
              {view === 'attendance' && 'Daily Attendance'}
              {view === 'trainers' && 'Trainers & Capacity'}
              {view === 'payments' && 'Payments Ledger'}
              {view === 'settings' && 'Gym Branding Settings'}
              {view === 'checkin' && 'Member Self Check-In Kiosk'}
            </h1>
          </div>

          <div className="app-topbar-actions flex items-center gap-2.5 shrink-0">
            {view === 'dashboard' && (
              <button
                type="button"
                onClick={handleWhatsAppBroadcast}
                aria-label="Send message to all members"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Send message to all members</span>
              </button>
            )}
            {view === 'members' && (
              <button
                type="button"
                onClick={() => openMemberModal(null)}
                aria-label="Add Member"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Member</span>
              </button>
            )}
            {view === 'trainers' && (
              <button
                type="button"
                onClick={() => {
                  setEditingTrainer(null);
                  setTName('');
                  setTPhone('+92');
                  setTSpeciality('');
                  setTFee(3000);
                  setTCapacity(10);
                  setTrainerModalOpen(true);
                }}
                aria-label="Add Trainer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Trainer</span>
              </button>
            )}
            {view === 'payments' && (
              <button
                type="button"
                onClick={() => {
                  const firstActive = members.find((m) => m.status === 'Active');
                  if (firstActive) {
                    setPMemberId(firstActive.id);
                    setPAmount(firstActive.monthly_fee + firstActive.trainer_fee);
                  }
                  setPaymentModalOpen(true);
                }}
                aria-label="Record Payment"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Record Payment</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle Light/Dark theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="app-main flex-1 space-y-6">
          {/* DASHBOARD VIEW */}
          {view === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Today's Revenue</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatMoney(dashboardStats.todayRevenue)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Collected today</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly Revenue</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatMoney(dashboardStats.monthlyRevenue)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Current calendar month</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Yearly Revenue</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">{formatMoney(dashboardStats.yearlyRevenue)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Year-to-date total</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Fees</div>
                  <div className="text-2xl font-bold tabular-nums mt-1 text-red-600 dark:text-red-400">{dashboardStats.pendingCount}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active members unpaid</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Total Members</div>
                    <div className="text-xl font-bold tabular-nums">{dashboardStats.totalMembers}</div>
                  </div>
                  <Users className="w-5 h-5 text-slate-400" />
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Active Members</div>
                    <div className="text-xl font-bold tabular-nums">{dashboardStats.activeMembersCount}</div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-blue-500" />
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Present Today</div>
                    <div className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{dashboardStats.presentToday}</div>
                  </div>
                  <CalendarCheck className="w-5 h-5 text-emerald-500" />
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-base">Monthly Revenue ({new Date().getFullYear()})</h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Paid &amp; Verified</span>
                  </div>
                  <MonthlyRevenueChart data={dashboardStats.monthlyChart} currency={settings.currency_symbol} />
                </div>

                <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-base">Top 5 Fee Defaulters</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setFeeFilter('Pending');
                        setView('members');
                      }}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2 text-left font-semibold">Member</th>
                          <th className="py-2 text-right font-semibold">Due</th>
                          <th className="py-2 text-right font-semibold">Overdue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboardStats.topDefaulters.map((d) => (
                          <tr key={d.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-none">
                            <td className="py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMemberId(d.id);
                                  setView('member_detail');
                                }}
                                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline text-left cursor-pointer"
                              >
                                {d.name}
                              </button>
                              <div className="text-xs text-slate-500 tabular-nums">{d.phone}</div>
                            </td>
                            <td className="py-2.5 text-right tabular-nums">{formatMoney(d.total_due)}</td>
                            <td className="py-2.5 text-right tabular-nums font-semibold text-red-600 dark:text-red-400">
                              {d.daysOverdue}d
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* WhatsApp Webhook Simulator + Message Logs */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h2 className="font-bold text-base mb-2">Test Twilio /whatsapp Reply</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Simulate an inbound WhatsApp reply from a member. YES keeps them Active; NO marks them Left and notifies admin.
                  </p>
                  <form onSubmit={handleSimulateWebhookReply} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">Member Phone</label>
                      <select
                        value={simPhone}
                        onChange={(e) => setSimPhone(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.phone}>
                            {m.name} ({m.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-600 dark:text-slate-300">Reply Body</label>
                      <select
                        value={simReply}
                        onChange={(e) => setSimReply(e.target.value as 'YES' | 'NO')}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                      >
                        <option value="YES">YES (Continue Gym)</option>
                        <option value="NO">NO (Leave Gym)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
                    >
                      Simulate /whatsapp Webhook
                    </button>
                  </form>
                </div>

                <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h2 className="font-bold text-base mb-3">Recent WhatsApp Message Logs</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2 text-left">Direction</th>
                          <th className="py-2 text-left">Member</th>
                          <th className="py-2 text-left">Message</th>
                          <th className="py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {messageLogs.slice(0, 6).map((l) => (
                          <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-none">
                            <td className="py-2 font-semibold">{l.direction}</td>
                            <td className="py-2 whitespace-nowrap">{l.member_name}</td>
                            <td className="py-2 text-xs text-slate-600 dark:text-slate-300 max-w-md">{l.message_body}</td>
                            <td className="py-2 text-xs whitespace-nowrap">{l.delivery_status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* MEMBERS DIRECTORY VIEW */}
          {view === 'members' && (
            <>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="relative flex-1 min-w-[220px] max-w-xs">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberPage(1);
                      }}
                      placeholder="Search name or phone..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <select
                    value={feeFilter}
                    onChange={(e) => {
                      setFeeFilter(e.target.value as 'All' | FeeStatus);
                      setMemberPage(1);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="All">All Fee Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                    <option value="Verified">Verified</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as 'Active' | 'Left' | 'All');
                      setMemberPage(1);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    <option value="Active">Active Members</option>
                    <option value="Left">Left Gym</option>
                    <option value="All">All Statuses</option>
                  </select>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredMembers.length} member(s)
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-sm min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 text-left">Member</th>
                      <th className="py-3 px-4 text-left">Goal &amp; BMI</th>
                      <th className="py-3 px-4 text-left">Trainer</th>
                      <th className="py-3 px-4 text-right">Total Fee</th>
                      <th className="py-3 px-4 text-left">Fee Status (1-Click)</th>
                      <th className="py-3 px-4 text-right">Visits (Month)</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedMembers.map((m) => {
                      const trainer = trainers.find((t) => t.id === m.trainer_id);
                      const bmi = computeBmi(m.current_weight, m.height_cm);
                      return (
                        <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMemberId(m.id);
                                setView('member_detail');
                              }}
                              className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {m.name}
                            </button>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {m.phone} · {m.age}y {m.gender}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="capitalize font-medium">{m.goal}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              BMI {bmi.bmi} ({bmi.category})
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {m.needs_trainer && trainer ? (
                              <>
                                <div className="font-medium">{trainer.name}</div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  +{formatMoney(m.trainer_fee)}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400 text-xs">Self-guided</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">
                            <div className="font-bold">{formatMoney(m.monthly_fee + m.trainer_fee)}</div>
                            <div className="text-[11px] text-slate-500">Gym {formatMoney(m.monthly_fee)}</div>
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleToggleFeeStatus(m)}
                              className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer ${badgeStyle(m.fee_status)}`}
                              title="Click to cycle Pending -> Paid -> Verified"
                            >
                              {m.fee_status}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-semibold">
                            {getMonthlyVisits(m.id)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMemberId(m.id);
                                setNewWeightKg(String(m.current_weight));
                                setView('member_detail');
                              }}
                              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Body &amp; Diet
                            </button>
                            <button
                              type="button"
                              onClick={() => openMemberModal(m)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="p-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white inline-flex items-center cursor-pointer"
                              title="Delete member"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Page {memberPage} of {totalMemberPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={memberPage <= 1}
                    onClick={() => setMemberPage((p) => p - 1)}
                    className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={memberPage >= totalMemberPages}
                    onClick={() => setMemberPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}

          {/* MEMBER BODY RESULT & 5-MEAL DIET VIEW */}
          {view === 'member_detail' && selectedMember && (() => {
            const bmi = computeBmi(selectedMember.current_weight, selectedMember.height_cm);
            const diet = buildDietPlan(
              selectedMember.current_weight,
              selectedMember.height_cm,
              selectedMember.age,
              selectedMember.gender,
              selectedMember.goal
            );
            const delta = Number((selectedMember.current_weight - selectedMember.starting_weight).toFixed(1));
            const trainer = trainers.find((t) => t.id === selectedMember.trainer_id);

            return (
              <>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="text-xl font-bold">{selectedMember.name}</h2>
                      <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${badgeStyle(selectedMember.fee_status)}`}>
                        {selectedMember.fee_status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {selectedMember.phone} · Age {selectedMember.age} · {selectedMember.gender} · Goal:{' '}
                      <strong className="capitalize">{selectedMember.goal}</strong> · Trainer: {trainer ? trainer.name : 'None'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('members')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    &larr; Back to Members
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">BMI Score</div>
                    <div className="text-2xl font-bold tabular-nums mt-1">{bmi.bmi}</div>
                    <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-1">{bmi.category}</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Starting Weight</div>
                    <div className="text-2xl font-bold tabular-nums mt-1">{selectedMember.starting_weight} kg</div>
                    <div className="text-xs text-slate-500 mt-1">Joined {selectedMember.join_date}</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Current Weight</div>
                    <div className="text-2xl font-bold tabular-nums mt-1">{selectedMember.current_weight} kg</div>
                    <div className="text-xs text-slate-500 mt-1">Height {selectedMember.height_cm} cm</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Net Change</div>
                    <div className="text-2xl font-bold tabular-nums mt-1">{delta > 0 ? `+${delta}` : delta} kg</div>
                    <div className="text-xs text-slate-500 mt-1">Monthly visits: {getMonthlyVisits(selectedMember.id)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                  <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                    <h3 className="font-bold text-base mb-3">Weight Progress Line Chart</h3>
                    <WeightProgressChart logs={selectedMemberWeights} />
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                    <h3 className="font-bold text-base mb-3">Log New Weight</h3>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const w = Number(newWeightKg);
                        if (!w || w <= 0) return;
                        const nextId = Math.max(0, ...weightLogs.map((x) => x.id)) + 1;
                        setWeightLogs((prev) => [
                          ...prev,
                          { id: nextId, member_id: selectedMember.id, weight_kg: w, logged_date: TODAY_ISO, notes: newWeightNotes || 'Weigh-in' },
                        ]);
                        setMembers((prev) =>
                          prev.map((m) => (m.id === selectedMember.id ? { ...m, current_weight: w } : m))
                        );
                        setNewWeightNotes('');
                        pushToast('New weight logged.');
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-semibold mb-1">Weight (kg)</label>
                        <input
                          type="number"
                          step="0.1"
                          required
                          value={newWeightKg}
                          onChange={(e) => setNewWeightKg(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Notes</label>
                        <input
                          type="text"
                          value={newWeightNotes}
                          onChange={(e) => setNewWeightNotes(e.target.value)}
                          placeholder="Weekly check-in"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        Save Weight Log
                      </button>
                    </form>
                  </div>
                </div>

                {/* Balanced 5-Meal Diet Schedule */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="font-bold text-base">Balanced 5-Meal Diet Schedule</h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{diet.goal_note}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500">Calories</div>
                      <div className="text-lg font-bold tabular-nums">{diet.calories} kcal</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500">Protein</div>
                      <div className="text-lg font-bold tabular-nums">{diet.protein_g} g</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500">Carbs</div>
                      <div className="text-lg font-bold tabular-nums">{diet.carbs_g} g</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500">Fat</div>
                      <div className="text-lg font-bold tabular-nums">{diet.fat_g} g</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {diet.meals.map((meal) => (
                      <div key={meal.slot} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                        <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">{meal.slot}</div>
                        <div className="font-bold text-sm mt-1">{meal.title}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{meal.items}</div>
                        <div className="text-[11px] font-semibold tabular-nums text-slate-500 mt-2">~{meal.calories} kcal</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            );
          })()}

          {/* ATTENDANCE VIEW */}
          {view === 'attendance' && (
            <>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={attendanceSearch}
                    onChange={(e) => setAttendanceSearch(e.target.value)}
                    placeholder="Filter member..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">One check-in per member per day</span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      <th className="py-3 px-4 text-left">Member</th>
                      <th className="py-3 px-4 text-left">Fee Status</th>
                      <th className="py-3 px-4 text-right">Monthly Attendance</th>
                      <th className="py-3 px-4 text-left">Check-In Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members
                      .filter((m) => m.status === 'Active' && m.name.toLowerCase().includes(attendanceSearch.toLowerCase()))
                      .map((m) => {
                        const rec = attendance.find(
                          (a) => a.member_id === m.id && a.attendance_date === attendanceDate
                        );
                        return (
                          <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold">{m.name}</div>
                              <div className="text-xs text-slate-500 tabular-nums">{m.phone}</div>
                            </td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${badgeStyle(m.fee_status)}`}>
                                {m.fee_status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums font-semibold">
                              {getMonthlyVisits(m.id)} days
                            </td>
                            <td className="py-3 px-4 text-xs tabular-nums">
                              {rec ? `Present (${rec.check_in_time} · ${rec.source})` : 'Not marked'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {rec ? (
                                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Marked</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleMarkAttendance(m.id, 'Admin')}
                                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Mark Present
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* TRAINERS VIEW */}
          {view === 'trainers' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-3 px-4 text-left">Trainer</th>
                    <th className="py-3 px-4 text-left">Speciality</th>
                    <th className="py-3 px-4 text-right">Monthly Fee</th>
                    <th className="py-3 px-4 text-right">Capacity</th>
                    <th className="py-3 px-4 text-right">Trainer Revenue</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {trainers.map((t) => {
                    const assigned = members.filter((m) => m.status === 'Active' && m.trainer_id === t.id);
                    const rev = assigned.reduce((s, m) => s + m.trainer_fee, 0);
                    return (
                      <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800/70">
                        <td className="py-3 px-4">
                          <div className="font-bold">{t.name}</div>
                          <div className="text-xs text-slate-500 tabular-nums">{t.phone}</div>
                        </td>
                        <td className="py-3 px-4">{t.speciality}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{formatMoney(t.monthly_fee)}</td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          {assigned.length} / {t.capacity}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatMoney(rev)}</td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrainer(t);
                              setTName(t.name);
                              setTPhone(t.phone);
                              setTSpeciality(t.speciality);
                              setTFee(t.monthly_fee);
                              setTCapacity(t.capacity);
                              setTrainerModalOpen(true);
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTrainers((prev) => prev.filter((x) => x.id !== t.id));
                              setMembers((prev) =>
                                prev.map((m) =>
                                  m.trainer_id === t.id ? { ...m, needs_trainer: false, trainer_id: null, trainer_fee: 0 } : m
                                )
                              );
                              pushToast('Trainer removed (members converted to self-guided).');
                            }}
                            className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* PAYMENTS LEDGER VIEW */}
          {view === 'payments' && (
            <>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-3">
                <input
                  type="text"
                  value={paySearch}
                  onChange={(e) => setPaySearch(e.target.value)}
                  placeholder="Search member..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm min-w-[220px]"
                />
                <select
                  value={payStatusFilter}
                  onChange={(e) => setPayStatusFilter(e.target.value as 'All' | FeeStatus)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="All">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Verified">Verified</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-sm min-w-[680px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-4 text-left">Member</th>
                      <th className="py-3 px-4 text-left">Method</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-left">Notes</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments
                      .filter((p) => {
                        const mem = members.find((m) => m.id === p.member_id);
                        if (payStatusFilter !== 'All' && p.status !== payStatusFilter) return false;
                        if (paySearch && mem && !mem.name.toLowerCase().includes(paySearch.toLowerCase())) return false;
                        return true;
                      })
                      .map((p) => {
                        const mem = members.find((m) => m.id === p.member_id);
                        return (
                          <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800/70">
                            <td className="py-3 px-4 tabular-nums">{p.payment_date}</td>
                            <td className="py-3 px-4 font-semibold">{mem?.name || `Member #${p.member_id}`}</td>
                            <td className="py-3 px-4">{p.method}</td>
                            <td className="py-3 px-4 text-right tabular-nums font-bold">{formatMoney(p.amount)}</td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${badgeStyle(p.status)}`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">{p.notes}</td>
                            <td className="py-3 px-4 text-right">
                              {p.status !== 'Verified' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayments((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'Verified' } : x)));
                                    setMembers((prev) =>
                                      prev.map((m) => (m.id === p.member_id ? { ...m, fee_status: 'Verified' } : m))
                                    );
                                    pushToast('Payment verified.');
                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Verify
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Verified</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* WHITE-LABEL SETTINGS VIEW */}
          {view === 'settings' && (
            <div className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h2 className="font-bold text-base mb-4">White-Label Gym Configuration</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  pushToast('Gym branding settings updated.');
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Gym Name</label>
                  <input
                    type="text"
                    value={settings.gym_name}
                    onChange={(e) => setSettings({ ...settings, gym_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tagline</label>
                  <input
                    type="text"
                    value={settings.tagline}
                    onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Logo Initials</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={settings.logo_initials}
                      onChange={(e) => setSettings({ ...settings, logo_initials: e.target.value.toUpperCase() })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Currency Symbol</label>
                    <input
                      type="text"
                      maxLength={8}
                      value={settings.currency_symbol}
                      onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Logo Image URL (optional)</label>
                  <input
                    type="url"
                    value={settings.logo_url}
                    onChange={(e) => setSettings({ ...settings, logo_url: e.target.value })}
                    placeholder="https://example.com/logo.png"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Branding
                </button>
              </form>
            </div>
          )}

          {/* MEMBER SELF CHECK-IN KIOSK */}
          {view === 'checkin' && (
            <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 mt-6">
              <h2 className="font-bold text-lg mb-1">Member Self Check-In</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Enter your registered phone number to mark today's attendance.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const m = members.find((x) => x.phone === checkinPhone.trim());
                  if (!m) {
                    setCheckinMsg({ text: 'No member found with that phone number.', ok: false });
                    return;
                  }
                  if (m.status !== 'Active') {
                    setCheckinMsg({ text: 'Membership is marked as Left. Please contact front desk.', ok: false });
                    return;
                  }
                  const already = attendance.some(
                    (a) => a.member_id === m.id && a.attendance_date === TODAY_ISO
                  );
                  if (already) {
                    setCheckinMsg({ text: `Welcome back, ${m.name}! Already checked in today.`, ok: true });
                    return;
                  }
                  handleMarkAttendance(m.id, 'Self');
                  setCheckinMsg({ text: `Check-in recorded for ${m.name}. Fee status: ${m.fee_status}.`, ok: true });
                  setCheckinPhone('');
                }}
                className="space-y-3"
              >
                <input
                  type="tel"
                  required
                  value={checkinPhone}
                  onChange={(e) => setCheckinPhone(e.target.value)}
                  placeholder="+923011234501"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Mark Today's Attendance
                </button>
              </form>
              {checkinMsg && (
                <div
                  className={`mt-4 p-3 rounded-lg text-xs font-medium border ${
                    checkinMsg.ok
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                  }`}
                >
                  {checkinMsg.text}
                </div>
              )}
            </div>
          )}
        </main>

        <footer className="app-footer border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between flex-wrap gap-2">
          <span>{settings.gym_name} · Full-Stack Flask + MySQL Project</span>
          <span className="font-medium">Developed by Saad Ullah</span>
        </footer>
      </div>

      {/* ADD/EDIT MEMBER MODAL */}
      {memberModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">{editingMember ? 'Edit Member' : 'Add Member'}</h2>
              <button type="button" onClick={() => setMemberModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input type="text" required value={mName} onChange={(e) => setMName(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone (with country code)</label>
                <input type="tel" required value={mPhone} onChange={(e) => setMPhone(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Age</label>
                <input type="number" min={1} max={120} required value={mAge} onChange={(e) => setMAge(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gender</label>
                <select value={mGender} onChange={(e) => setMGender(e.target.value as Gender)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Height (cm)</label>
                <input type="number" step="0.1" min={50} required value={mHeight} onChange={(e) => setMHeight(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Weight (kg)</label>
                <input type="number" step="0.1" min={20} required value={mWeight} onChange={(e) => setMWeight(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Goal</label>
                <select value={mGoal} onChange={(e) => setMGoal(e.target.value as FitnessGoal)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  <option value="lose weight">Lose Weight</option>
                  <option value="gain muscle">Gain Muscle</option>
                  <option value="stay fit">Stay Fit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Join Date</label>
                <input type="date" required value={mJoinDate} onChange={(e) => setMJoinDate(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Monthly Gym Fee ({settings.currency_symbol})</label>
                <input type="number" min={0} step={50} required value={mMonthlyFee} onChange={(e) => setMMonthlyFee(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 font-semibold text-xs cursor-pointer">
                  <input type="checkbox" checked={mNeedsTrainer} onChange={(e) => setMNeedsTrainer(e.target.checked)} className="w-4 h-4" />
                  Needs Personal Trainer
                </label>
              </div>
              {mNeedsTrainer && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Select Trainer</label>
                  <select value={mTrainerId} onChange={(e) => setMTrainerId(e.target.value)} required className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                    <option value="">-- Choose a trainer --</option>
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.speciality}) · +{formatMoney(t.monthly_fee)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2 p-3 rounded-lg bg-slate-100 dark:bg-slate-800 flex justify-between items-center font-semibold">
                <span>Total Fee (Gym + Trainer)</span>
                <span className="tabular-nums">{formatMoney(mMonthlyFee + selectedTrainerPreviewFee)}</span>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setMemberModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                  Save Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-3">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="font-bold text-base">Delete Member Record</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
              Delete <strong>{deleteTarget.name}</strong>? All attendance, payments, and weight logs will be removed using ON DELETE CASCADE inside a transaction.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleConfirmDeleteMember} className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer">
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRAINER MODAL */}
      {trainerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <h2 className="font-bold text-lg mb-4">{editingTrainer ? 'Edit Trainer' : 'Add Trainer'}</h2>
            <form onSubmit={handleSaveTrainer} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Trainer Name</label>
                <input type="text" required value={tName} onChange={(e) => setTName(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input type="tel" value={tPhone} onChange={(e) => setTPhone(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Speciality</label>
                <input type="text" required value={tSpeciality} onChange={(e) => setTSpeciality(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Monthly Fee</label>
                  <input type="number" min={0} required value={tFee} onChange={(e) => setTFee(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Capacity</label>
                  <input type="number" min={1} required value={tCapacity} onChange={(e) => setTCapacity(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTrainerModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                  Save Trainer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <h2 className="font-bold text-lg mb-4">Record Payment</h2>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Member</label>
                <select
                  value={pMemberId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setPMemberId(id);
                    const m = members.find((x) => x.id === id);
                    if (m) setPAmount(m.monthly_fee + m.trainer_fee);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {members.filter((m) => m.status === 'Active').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({formatMoney(m.monthly_fee + m.trainer_fee)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Amount</label>
                  <input type="number" min={0} required value={pAmount} onChange={(e) => setPAmount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Method</label>
                  <select value={pMethod} onChange={(e) => setPMethod(e.target.value as PaymentMethod)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Easypaisa">Easypaisa</option>
                    <option value="JazzCash">JazzCash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select value={pStatus} onChange={(e) => setPStatus(e.target.value as FeeStatus)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  <option value="Paid">Paid</option>
                  <option value="Verified">Verified</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <input type="text" value={pNotes} onChange={(e) => setPNotes(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPaymentModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BROADCAST SUMMARY MODAL */}
      {broadcastSummary && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6">
            <h2 className="font-bold text-lg mb-3">WhatsApp Broadcast Summary</h2>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-xs text-slate-500">Total Active Members</div>
                <div className="text-xl font-bold tabular-nums">{broadcastSummary.total}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-xs text-slate-500">Console Logged / Sent</div>
                <div className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {broadcastSummary.consoleLogged}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Personalized messages were generated for every active member with their name, fee status, and amount due. In Flask, Twilio sends them live when credentials are configured or prints to console otherwise.
            </p>
            <button
              type="button"
              onClick={() => setBroadcastSummary(null)}
              className="w-full py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATIONS */}
      <div className="fixed right-4 bottom-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-lg shadow-lg border text-xs font-semibold bg-white dark:bg-slate-900 ${
              t.type === 'error'
                ? 'border-red-300 text-red-700 dark:border-red-800 dark:text-red-300'
                : 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
