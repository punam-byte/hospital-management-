import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Trash2 } from 'lucide-react';
import type { Appointment, AppointmentStatus, Doctor, Patient, VisitType } from '../types';
import { api } from '../lib/api';
import { formatCurrency, formatShortDate, getTodayInputDate } from '../lib/format';
import { EmptyState, PersonAvatar, SlideOver, StatusLabel } from './SharedUI';

interface AppointmentsModuleProps {
  appointments: Appointment[];
  patients: Patient[];
  doctors: Doctor[];
  onRefresh: () => Promise<void>;
  preselectPatientId?: string | null;
  onClearPreselect?: () => void;
  onRecordDiagnosis: (appointment: Appointment) => void;
}

const VISIT_TYPES: VisitType[] = ['Consultation', 'Follow-up', 'Checkup', 'Emergency'];
const STATUS_FILTERS: Array<'All' | AppointmentStatus> = [
  'All',
  'Scheduled',
  'Checked In',
  'Completed',
  'Cancelled',
];

export function AppointmentsModule({
  appointments,
  patients,
  doctors,
  onRefresh,
  preselectPatientId,
  onClearPreselect,
  onRecordDiagnosis,
}: AppointmentsModuleProps) {
  const today = getTodayInputDate();
  const [showBooking, setShowBooking] = useState(Boolean(preselectPatientId));
  const [statusFilter, setStatusFilter] = useState<'All' | AppointmentStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [patientId, setPatientId] = useState(preselectPatientId ?? patients[0]?.id ?? '');
  const [selectedDept, setSelectedDept] = useState('All');
  const [doctorId, setDoctorId] = useState(
    doctors.find((d) => d.status !== 'On Leave')?.id ?? doctors[0]?.id ?? ''
  );
  const [date, setDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('Consultation');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (preselectPatientId) {
      setPatientId(preselectPatientId);
      setShowBooking(true);
      onClearPreselect?.();
    }
  }, [preselectPatientId, onClearPreselect]);

  const departments = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.department))).sort(),
    [doctors]
  );

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) map.set(p.id, p);
    return map;
  }, [patients]);

  const doctorMap = useMemo(() => {
    const map = new Map<string, Doctor>();
    for (const d of doctors) map.set(d.id, d);
    return map;
  }, [doctors]);

  const bookableDoctors = useMemo(() => {
    if (selectedDept === 'All') return doctors;
    return doctors.filter((d) => d.department === selectedDept);
  }, [doctors, selectedDept]);

  const activeBookingDoctor = doctorMap.get(doctorId) ?? bookableDoctors[0] ?? null;

  const takenSlots = useMemo(() => {
    if (!activeBookingDoctor || !date) return new Set<string>();
    const set = new Set<string>();
    for (const apt of appointments) {
      if (
        apt.doctorId === activeBookingDoctor.id &&
        apt.date === date &&
        apt.status !== 'Cancelled'
      ) {
        set.add(apt.timeSlot);
      }
    }
    return set;
  }, [appointments, activeBookingDoctor, date]);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((a) => (statusFilter === 'All' ? true : a.status === statusFilter))
      .filter((a) => (departmentFilter === 'All' ? true : a.department === departmentFilter))
      .sort((a, b) => `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`));
  }, [appointments, statusFilter, departmentFilter]);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!patientId || !activeBookingDoctor) {
      setFormError('Select both a patient and an attending doctor.');
      return;
    }
    if (!timeSlot) {
      setFormError('Choose an available appointment time slot.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Provide a brief reason for the appointment.');
      return;
    }

    setSubmitting(true);
    try {
      await api.createAppointment({
        patientId,
        doctorId: activeBookingDoctor.id,
        date,
        timeSlot,
        visitType,
        reason: reason.trim(),
        notes: notes.trim(),
      });
      setTimeSlot('');
      setReason('');
      setNotes('');
      setShowBooking(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to book appointment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(id: string, status: AppointmentStatus) {
    setError(null);
    try {
      await api.updateAppointment(id, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update appointment.');
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deleteAppointment(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete appointment.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter appointments by status"
            className="flex items-center gap-1 rounded-md bg-[#EAEFEF] p-1 overflow-x-auto"
          >
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab}
                onClick={() => setStatusFilter(tab)}
                className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === tab
                    ? 'bg-white text-[#0F1F20]'
                    : 'text-[#4C5F61] hover:text-[#0F1F20]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-xs font-medium text-[#0F1F20] focus:border-[#0B6B68] focus:outline-none"
          >
            <option value="All">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            if (!patientId && patients[0]) setPatientId(patients[0].id);
            setShowBooking(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap shrink-0"
        >
          <CalendarPlus className="h-4 w-4" />
          Book Appointment
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Appointments Table */}
      {filteredAppointments.length === 0 ? (
        <EmptyState
          title="No appointments found"
          description="Schedule a new patient consultation with any available hospital specialist."
          actionLabel="Book Appointment"
          onAction={() => setShowBooking(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#DFE5E5] bg-white">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DFE5E5] bg-[#FAFCFC] text-xs font-medium text-[#4C5F61]">
                <th className="px-5 py-3">Date & Slot</th>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Doctor & Department</th>
                <th className="px-5 py-3">Reason</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFEF]">
              {filteredAppointments.map((apt) => {
                const patient = patientMap.get(apt.patientId);
                const doctor = doctorMap.get(apt.doctorId);
                return (
                  <tr key={apt.id} className="hover:bg-[#F9FBFB] transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-[#0F1F20] tabular-nums">
                        {formatShortDate(apt.date)} · {apt.timeSlot}
                      </div>
                      <div className="mt-0.5 text-xs text-[#708284] font-mono tabular-nums">
                        {apt.code} · {apt.visitType}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#0F1F20]">
                        {patient?.fullName ?? 'Unknown Patient'}
                      </div>
                      <div className="mt-0.5 text-xs text-[#708284] font-mono tabular-nums">
                        {patient?.mrn ?? '—'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#0F1F20]">
                        {doctor?.fullName ?? 'Unknown Doctor'}
                      </div>
                      <div className="mt-0.5 text-xs text-[#708284]">{apt.department}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#4C5F61] max-w-[220px]">
                      {apt.reason}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <StatusLabel status={apt.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {apt.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(apt.id, 'Checked In')}
                            className="text-xs font-medium text-[#0B6B68] hover:underline whitespace-nowrap"
                          >
                            Check In
                          </button>
                        )}
                        {(apt.status === 'Scheduled' || apt.status === 'Checked In') && (
                          <>
                            <button
                              type="button"
                              onClick={() => onRecordDiagnosis(apt)}
                              className="text-xs font-medium text-[#0F1F20] hover:underline whitespace-nowrap"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(apt.id, 'Cancelled')}
                              className="text-xs font-medium text-[#B91C1C] hover:underline whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {apt.status === 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(apt.id)}
                            aria-label={`Delete appointment ${apt.code}`}
                            className="text-[#708284] hover:text-[#B91C1C] p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Online Appointment Booking Slide-Over */}
      <SlideOver
        open={showBooking}
        onClose={() => setShowBooking(false)}
        title="Online Appointment Booking"
        subtitle="Select a specialist and real-time open slot to confirm the visit."
        widthClass="max-w-2xl"
      >
        <form onSubmit={handleBook} className="space-y-6">
          {formError && (
            <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Patient *</label>
              <select
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Department</label>
              <select
                value={selectedDept}
                onChange={(e) => {
                  const dept = e.target.value;
                  setSelectedDept(dept);
                  const nextDoc =
                    dept === 'All'
                      ? doctors[0]
                      : doctors.find((d) => d.department === dept);
                  if (nextDoc) {
                    setDoctorId(nextDoc.id);
                    setTimeSlot('');
                  }
                }}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                <option value="All">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Doctor Picker */}
          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-2">
              Select Attending Doctor *
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {bookableDoctors.map((doc) => {
                const selected = activeBookingDoctor?.id === doc.id;
                const onLeave = doc.status === 'On Leave';
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={onLeave}
                    onClick={() => {
                      setDoctorId(doc.id);
                      setTimeSlot('');
                    }}
                    className={`flex items-center gap-3 rounded-md border p-3 text-left transition-colors ${
                      onLeave
                        ? 'cursor-not-allowed border-[#EAEFEF] bg-[#F8FAFA] opacity-60'
                        : selected
                          ? 'border-[#0B6B68] bg-[#E6F2F1]'
                          : 'border-[#DFE5E5] bg-white hover:bg-[#F9FBFB]'
                    }`}
                  >
                    <PersonAvatar name={doc.fullName} src={doc.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[#0F1F20]">{doc.fullName}</div>
                      <div className="truncate text-xs text-[#4C5F61]">
                        {doc.department} · {formatCurrency(doc.consultationFee)}
                      </div>
                      {onLeave && (
                        <div className="text-xs font-medium text-[#B45309]">On Leave</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Time Slots */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Date *</label>
              <input
                type="date"
                required
                min={today}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTimeSlot('');
                }}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Visit Type</label>
              <select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value as VisitType)}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                {VISIT_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeBookingDoctor && (
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-2">
                Available Time Slots for {formatShortDate(date)} *
              </label>
              <div className="flex flex-wrap gap-2">
                {activeBookingDoctor.availableSlots.map((slot) => {
                  const booked = takenSlots.has(slot);
                  const active = timeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={booked}
                      onClick={() => setTimeSlot(slot)}
                      className={`rounded-md border px-3.5 py-2 font-mono text-xs tabular-nums transition-colors ${
                        booked
                          ? 'cursor-not-allowed border-[#EAEFEF] bg-[#F3F5F5] text-[#9AA8A9] line-through'
                          : active
                            ? 'border-[#0B6B68] bg-[#0B6B68] text-white'
                            : 'border-[#DFE5E5] bg-white text-[#0F1F20] hover:border-[#0B6B68]'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              {takenSlots.size > 0 && (
                <p className="mt-2 text-xs text-[#708284]">
                  Crossed-out times are already reserved for {activeBookingDoctor.fullName}.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">
              Reason for Visit *
            </label>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Symptoms, routine checkup, or follow-up reason"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">
              Intake Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Bring prior lab reports"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEFEF] pt-5">
            <button
              type="button"
              onClick={() => setShowBooking(false)}
              className="rounded-md border border-[#DFE5E5] bg-white px-4 py-2 text-sm font-medium text-[#4C5F61] hover:bg-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] disabled:opacity-60"
            >
              {submitting ? 'Confirming...' : 'Confirm Appointment'}
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
