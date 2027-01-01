import { useState } from 'react';
import { RotateCcw, Trash2, UserPlus } from 'lucide-react';
import type {
  Appointment,
  Doctor,
  DoctorStatus,
  HospitalOverview,
  ModuleView,
  Patient,
} from '../types';
import { api } from '../lib/api';
import { formatCurrency, formatRelativeTime, getTodayInputDate } from '../lib/format';
import { PersonAvatar, SlideOver, StatusLabel } from './SharedUI';

interface AdminDashboardModuleProps {
  overview: HospitalOverview;
  doctors: Doctor[];
  patients: Patient[];
  appointments: Appointment[];
  onRefresh: () => Promise<void>;
  onNavigate: (view: ModuleView) => void;
  onQuickRegisterPatient: () => void;
}

const ATRIUM_IMAGE = '/src/assets/images/meridian_hospital_atrium_1798814021022.jpg';

export function AdminDashboardModule({
  overview,
  doctors,
  patients,
  appointments,
  onRefresh,
  onNavigate,
  onQuickRegisterPatient,
}: AdminDashboardModuleProps) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [department, setDepartment] = useState('Internal Medicine');
  const [qualification, setQualification] = useState('MD');
  const [experienceYears, setExperienceYears] = useState(6);
  const [consultationFee, setConsultationFee] = useState(160);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [room, setRoom] = useState('Suite 208 · North Wing');

  const today = getTodayInputDate();
  const todayAppointments = appointments
    .filter((a) => a.date === today)
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  const patientNameById = new Map(patients.map((p) => [p.id, p.fullName]));
  const doctorNameById = new Map(doctors.map((d) => [d.id, d.fullName]));

  async function handleAddDoctor(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !specialty.trim() || !department.trim()) {
      setError('Doctor name, specialty, and department are required.');
      return;
    }

    setSubmitting(true);
    try {
      await api.createDoctor({
        fullName: fullName.trim(),
        specialty: specialty.trim(),
        department: department.trim(),
        qualification: qualification.trim() || 'MD',
        experienceYears,
        consultationFee,
        phone: phone.trim(),
        email: email.trim(),
        room: room.trim() || 'Suite 101',
        scheduleDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        status: 'Available',
      });
      setFullName('');
      setSpecialty('');
      setPhone('');
      setEmail('');
      setShowAddDoctor(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add doctor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDoctorStatus(doc: Doctor, status: DoctorStatus) {
    setError(null);
    try {
      await api.updateDoctor(doc.id, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update doctor status.');
    }
  }

  async function handleDeleteDoctor(id: string) {
    setError(null);
    try {
      await api.deleteDoctor(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove doctor.');
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    setError(null);
    try {
      await api.resetDemo();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore sample hospital data.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Calm Facility Hero Strip */}
      <div className="relative overflow-hidden rounded-md border border-[#DFE5E5] bg-[#163635] h-48 sm:h-52">
        {!heroFailed && (
          <img
            src={ATRIUM_IMAGE}
            alt="Meridian Health sunlit reception atrium"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F2423]/90 via-[#0F2423]/65 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-8">
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight max-w-xl">
            Hospital Operations Overview
          </h2>
          <p className="mt-1.5 text-sm text-white/85 max-w-lg">
            Coordinate patient intake, physician schedules, clinical records, and billing across every department.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onQuickRegisterPatient}
              className="rounded-md bg-white px-4 py-2 text-xs font-medium text-[#0F1F20] hover:bg-[#EDF2F2] transition-colors whitespace-nowrap"
            >
              Register Patient
            </button>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="rounded-md border border-white/40 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap"
            >
              Manage Appointments
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('patients')}
          className="rounded-md border border-[#DFE5E5] bg-white p-5 text-left hover:border-[#0B6B68]/50 transition-colors"
        >
          <div className="text-xs text-[#708284]">Registered Patients</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F20] tabular-nums">
            {overview.totalPatients}
          </div>
          <div className="mt-1 text-xs text-[#4C5F61] tabular-nums">
            {overview.admittedPatients} currently admitted
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('appointments')}
          className="rounded-md border border-[#DFE5E5] bg-white p-5 text-left hover:border-[#0B6B68]/50 transition-colors"
        >
          <div className="text-xs text-[#708284]">Appointments Today</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F20] tabular-nums">
            {overview.appointmentsToday}
          </div>
          <div className="mt-1 text-xs text-[#4C5F61] tabular-nums">
            {overview.scheduledAppointments} active · {overview.completedAppointments} completed total
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('doctors')}
          className="rounded-md border border-[#DFE5E5] bg-white p-5 text-left hover:border-[#0B6B68]/50 transition-colors"
        >
          <div className="text-xs text-[#708284]">Medical Staff</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F20] tabular-nums">
            {overview.totalDoctors}
          </div>
          <div className="mt-1 text-xs text-[#4C5F61] tabular-nums">
            {overview.availableDoctors} available · {overview.totalRecords} clinical records filed
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="rounded-md border border-[#DFE5E5] bg-white p-5 text-left hover:border-[#0B6B68]/50 transition-colors"
        >
          <div className="text-xs text-[#708284]">Revenue Collected</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#15803D] tabular-nums">
            {formatCurrency(overview.totalRevenueCollected)}
          </div>
          <div className="mt-1 text-xs text-[#4C5F61] tabular-nums">
            {formatCurrency(overview.outstandingBalance)} open balance
            {overview.overdueInvoicesCount > 0 ? ` · ${overview.overdueInvoicesCount} overdue` : ''}
          </div>
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Middle Split: Today's Queue + Department Census */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2 rounded-md border border-[#DFE5E5] bg-white">
          <div className="flex items-center justify-between border-b border-[#EAEFEF] px-5 py-4">
            <h3 className="text-base font-semibold text-[#0F1F20]">Today's Appointment Queue</h3>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium text-[#0B6B68] hover:underline whitespace-nowrap"
            >
              View Full Schedule
            </button>
          </div>
          {todayAppointments.length === 0 ? (
            <p className="px-5 py-10 text-sm text-[#708284]">No appointments booked for today.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EAEFEF] text-xs font-medium text-[#708284]">
                    <th className="px-5 py-2.5">Slot</th>
                    <th className="px-5 py-2.5">Patient</th>
                    <th className="px-5 py-2.5">Doctor</th>
                    <th className="px-5 py-2.5">Department</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFEF]">
                  {todayAppointments.map((apt) => (
                    <tr key={apt.id} className="hover:bg-[#F9FBFB]">
                      <td className="px-5 py-3 font-mono text-xs text-[#0F1F20] tabular-nums whitespace-nowrap">
                        {apt.timeSlot}
                      </td>
                      <td className="px-5 py-3 font-medium text-[#0F1F20]">
                        {patientNameById.get(apt.patientId) ?? 'Patient'}
                      </td>
                      <td className="px-5 py-3 text-[#4C5F61]">
                        {doctorNameById.get(apt.doctorId) ?? 'Physician'}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#708284]">{apt.department}</td>
                      <td className="px-5 py-3 text-right text-xs">
                        <StatusLabel status={apt.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-md border border-[#DFE5E5] bg-white">
          <div className="border-b border-[#EAEFEF] px-5 py-4">
            <h3 className="text-base font-semibold text-[#0F1F20]">Department Census</h3>
          </div>
          <div className="divide-y divide-[#EAEFEF]">
            {overview.departments.map((dept) => (
              <div key={dept.department} className="flex items-center justify-between px-5 py-3.5 text-sm">
                <div>
                  <div className="font-medium text-[#0F1F20]">{dept.department}</div>
                  <div className="text-xs text-[#708284] tabular-nums">
                    {dept.doctorCount} physician{dept.doctorCount === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-mono text-sm font-medium text-[#0F1F20]">
                    {dept.appointmentCount} visits
                  </div>
                  <div className="text-xs text-[#708284]">{dept.completedCount} completed</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Split: Doctor Roster Management + Activity Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2 rounded-md border border-[#DFE5E5] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEF] px-5 py-4">
            <h3 className="text-base font-semibold text-[#0F1F20]">Doctor Roster Management</h3>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowAddDoctor(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B6B68] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#085552] whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Doctor
            </button>
          </div>
          <div className="divide-y divide-[#EAEFEF]">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PersonAvatar name={doc.fullName} src={doc.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#0F1F20] truncate">
                      {doc.fullName}
                      <span className="ml-2 font-mono text-xs font-normal text-[#708284]">
                        {doc.code}
                      </span>
                    </div>
                    <div className="text-xs text-[#4C5F61] truncate">
                      {doc.specialty} · {doc.department} · {formatCurrency(doc.consultationFee)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${doc.fullName}`}
                    value={doc.status}
                    onChange={(e) => handleDoctorStatus(doc, e.target.value as DoctorStatus)}
                    className="rounded-md border border-[#DFE5E5] bg-white px-2.5 py-1 text-xs font-medium text-[#0F1F20] focus:border-[#0B6B68] focus:outline-none"
                  >
                    <option value="Available">Available</option>
                    <option value="In Consultation">In Consultation</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoctor(doc.id)}
                    aria-label={`Remove ${doc.fullName}`}
                    className="rounded-md p-1.5 text-[#708284] hover:bg-[#FDF4F4] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-[#DFE5E5] bg-white flex flex-col">
          <div className="border-b border-[#EAEFEF] px-5 py-4">
            <h3 className="text-base font-semibold text-[#0F1F20]">Recent Hospital Activity</h3>
          </div>
          <div className="flex-1 divide-y divide-[#EAEFEF]">
            {overview.recentActivities.slice(0, 8).map((item) => (
              <div key={item.id} className="px-5 py-3 text-xs">
                <p className="text-[#0F1F20] leading-relaxed">{item.summary}</p>
                <p className="mt-0.5 text-[#708284] tabular-nums">
                  {formatRelativeTime(item.timestamp)}
                </p>
              </div>
            ))}
          </div>
          <div className="border-t border-[#EAEFEF] px-5 py-3.5 flex items-center justify-between">
            <span className="text-xs text-[#708284]">Restore initial sample records</span>
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4C5F61] hover:text-[#0F1F20] disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? 'Resetting...' : 'Reset Data'}
            </button>
          </div>
        </section>
      </div>

      {/* Add Doctor Drawer */}
      <SlideOver
        open={showAddDoctor}
        onClose={() => setShowAddDoctor(false)}
        title="Add Physician to Roster"
        subtitle="New doctors become available immediately in Appointment Booking and the Doctor Dashboard."
      >
        <form onSubmit={handleAddDoctor} className="space-y-4">
          {error && (
            <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Dr. Elena Morales"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Department *</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Cardiology"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Specialty *</label>
              <input
                type="text"
                required
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="e.g., Electrophysiology"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Qualification</label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Experience (yrs)</label>
              <input
                type="number"
                min="0"
                max="70"
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Fee ($)</label>
              <input
                type="number"
                min="0"
                step="5"
                value={consultationFee}
                onChange={(e) => setConsultationFee(Number(e.target.value) || 0)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 210-4490"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Suite / Room</label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@meridianhealth.org"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEFEF] pt-5">
            <button
              type="button"
              onClick={() => setShowAddDoctor(false)}
              className="rounded-md border border-[#DFE5E5] bg-white px-4 py-2 text-sm font-medium text-[#4C5F61] hover:bg-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] disabled:opacity-60"
            >
              {submitting ? 'Adding...' : 'Add Doctor'}
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
