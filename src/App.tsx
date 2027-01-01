import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Menu,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import type {
  Appointment,
  Doctor,
  HospitalOverview,
  Invoice,
  MedicalRecord,
  ModuleView,
  Patient,
} from './types';
import { api } from './lib/api';
import { AdminDashboardModule } from './components/AdminDashboardModule';
import { PatientModule } from './components/PatientModule';
import { DoctorDashboardModule } from './components/DoctorDashboardModule';
import { AppointmentsModule } from './components/AppointmentsModule';
import { MedicalRecordsModule } from './components/MedicalRecordsModule';
import { BillingModule } from './components/BillingModule';

const NAV_ITEMS: Array<{
  id: ModuleView;
  label: string;
  title: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'overview',
    label: 'Admin Dashboard',
    title: 'Admin Dashboard',
    subtitle: 'Hospital operations, department census, and staff management',
    icon: LayoutDashboard,
  },
  {
    id: 'patients',
    label: 'Patients',
    title: 'Patient Registration',
    subtitle: 'Register patients and manage demographics, insurance, and history',
    icon: Users,
  },
  {
    id: 'doctors',
    label: 'Doctor Dashboard',
    title: 'Doctor Dashboard',
    subtitle: 'Physician schedules, assigned patients, and consultation workflows',
    icon: Stethoscope,
  },
  {
    id: 'appointments',
    label: 'Appointments',
    title: 'Appointment Booking',
    subtitle: 'Book online consultations with real-time slot conflict checks',
    icon: CalendarDays,
  },
  {
    id: 'records',
    label: 'Medical Records',
    title: 'Medical Records',
    subtitle: 'Clinical diagnoses, vitals, prescriptions, and treatment history',
    icon: ClipboardList,
  },
  {
    id: 'billing',
    label: 'Billing',
    title: 'Billing Management',
    subtitle: 'Itemized hospital invoices, treatment charges, and payment tracking',
    icon: CreditCard,
  },
];

export default function App() {
  const [view, setView] = useState<ModuleView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<HospitalOverview | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cross-module quick action triggers
  const [triggerRegisterPatient, setTriggerRegisterPatient] = useState(false);
  const [preselectBookPatientId, setPreselectBookPatientId] = useState<string | null>(null);
  const [prefillRecordPatientId, setPrefillRecordPatientId] = useState<string | null>(null);
  const [prefillRecordAppointment, setPrefillRecordAppointment] = useState<Appointment | null>(null);
  const [prefillBillPatientId, setPrefillBillPatientId] = useState<string | null>(null);
  const [prefillBillAppointmentId, setPrefillBillAppointmentId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, pat, doc, apt, rec, inv] = await Promise.all([
        api.getOverview(),
        api.getPatients(),
        api.getDoctors(),
        api.getAppointments(),
        api.getRecords(),
        api.getInvoices(),
      ]);
      setOverview(ov);
      setPatients(pat);
      setDoctors(doc);
      setAppointments(apt);
      setRecords(rec);
      setInvoices(inv);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to reach the hospital backend server.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeNav = NAV_ITEMS.find((item) => item.id === view) ?? NAV_ITEMS[0];

  function navigateTo(nextView: ModuleView) {
    setView(nextView);
    setMobileMenuOpen(false);
  }

  function handleQuickRegisterPatient() {
    setTriggerRegisterPatient(true);
    navigateTo('patients');
  }

  function handleQuickBook(patientId: string) {
    setPreselectBookPatientId(patientId);
    navigateTo('appointments');
  }

  function handleQuickRecordForPatient(patientId: string) {
    setPrefillRecordAppointment(null);
    setPrefillRecordPatientId(patientId);
    navigateTo('records');
  }

  function handleQuickRecordForAppointment(appointment: Appointment) {
    setPrefillRecordPatientId(null);
    setPrefillRecordAppointment(appointment);
    navigateTo('records');
  }

  function handleQuickBill(patientId: string, appointmentId?: string) {
    setPrefillBillPatientId(patientId);
    setPrefillBillAppointmentId(appointmentId ?? null);
    navigateTo('billing');
  }

  return (
    <div className="min-h-screen bg-[#F5F7F7] text-[#0F1F20] flex">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F1F20]/30 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-[#DFE5E5] bg-white transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#EAEFEF] px-5">
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="24" height="24" rx="5" fill="#0B6B68" />
              <path d="M12 6.5V17.5M6.5 12H17.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <span className="font-display text-base font-semibold tracking-tight text-[#0F1F20]">
              Meridian Health
            </span>
          </button>

          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-[#4C5F61] hover:bg-[#F5F7F7] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Hospital modules" className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E6F2F1] text-[#0B6B68]'
                    : 'text-[#4C5F61] hover:bg-[#F5F7F7] hover:text-[#0F1F20]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#EAEFEF] px-5 py-4 text-xs text-[#708284]">
          <div className="font-medium text-[#0F1F20]">Meridian General Hospital</div>
          <div className="mt-0.5 tabular-nums">
            {patients.length} patients · {doctors.length} physicians
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#DFE5E5] bg-white px-4 sm:px-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-[#4C5F61] hover:bg-[#F5F7F7] lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold text-[#0F1F20]">{activeNav.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#708284] whitespace-nowrap">
              {new Intl.DateTimeFormat('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              }).format(new Date())}
            </span>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1280px]">
            {loading ? (
              <div className="space-y-4">
                <div className="h-44 rounded-md border border-[#DFE5E5] bg-white animate-pulse" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-24 rounded-md border border-[#DFE5E5] bg-white animate-pulse"
                    />
                  ))}
                </div>
              </div>
            ) : loadError ? (
              <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] p-6 text-sm text-[#B91C1C]">
                <p className="font-medium">Unable to load hospital data</p>
                <p className="mt-1">{loadError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    void loadAll();
                  }}
                  className="mt-4 rounded-md bg-[#B91C1C] px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B]"
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
                {view === 'overview' && overview && (
                  <AdminDashboardModule
                    overview={overview}
                    doctors={doctors}
                    patients={patients}
                    appointments={appointments}
                    onRefresh={loadAll}
                    onNavigate={navigateTo}
                    onQuickRegisterPatient={handleQuickRegisterPatient}
                  />
                )}

                {view === 'patients' && (
                  <PatientModule
                    patients={patients}
                    doctors={doctors}
                    appointments={appointments}
                    records={records}
                    invoices={invoices}
                    onRefresh={loadAll}
                    onQuickBook={handleQuickBook}
                    onQuickRecord={handleQuickRecordForPatient}
                    onQuickBill={(pid) => handleQuickBill(pid)}
                    openRegisterOnMount={triggerRegisterPatient}
                    onClearRegisterTrigger={() => setTriggerRegisterPatient(false)}
                  />
                )}

                {view === 'doctors' && (
                  <DoctorDashboardModule
                    doctors={doctors}
                    patients={patients}
                    appointments={appointments}
                    records={records}
                    onRefresh={loadAll}
                    onCreateRecordForAppointment={handleQuickRecordForAppointment}
                    onCreateBillForPatient={handleQuickBill}
                  />
                )}

                {view === 'appointments' && (
                  <AppointmentsModule
                    appointments={appointments}
                    patients={patients}
                    doctors={doctors}
                    onRefresh={loadAll}
                    preselectPatientId={preselectBookPatientId}
                    onClearPreselect={() => setPreselectBookPatientId(null)}
                    onRecordDiagnosis={handleQuickRecordForAppointment}
                  />
                )}

                {view === 'records' && (
                  <MedicalRecordsModule
                    records={records}
                    patients={patients}
                    doctors={doctors}
                    onRefresh={loadAll}
                    prefillPatientId={prefillRecordPatientId}
                    prefillAppointment={prefillRecordAppointment}
                    onClearPrefill={() => {
                      setPrefillRecordPatientId(null);
                      setPrefillRecordAppointment(null);
                    }}
                  />
                )}

                {view === 'billing' && (
                  <BillingModule
                    invoices={invoices}
                    patients={patients}
                    onRefresh={loadAll}
                    prefillPatientId={prefillBillPatientId}
                    prefillAppointmentId={prefillBillAppointmentId}
                    onClearPrefill={() => {
                      setPrefillBillPatientId(null);
                      setPrefillBillAppointmentId(null);
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
