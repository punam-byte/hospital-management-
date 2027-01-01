import { useMemo, useState } from 'react';
import type { Appointment, AppointmentStatus, Doctor, DoctorStatus, MedicalRecord, Patient } from '../types';
import { api } from '../lib/api';
import { calculateAge, formatShortDate, getTodayInputDate } from '../lib/format';
import { EmptyState, PersonAvatar, StatusLabel } from './SharedUI';

interface DoctorDashboardModuleProps {
  doctors: Doctor[];
  patients: Patient[];
  appointments: Appointment[];
  records: MedicalRecord[];
  onRefresh: () => Promise<void>;
  onCreateRecordForAppointment: (appointment: Appointment) => void;
  onCreateBillForPatient: (patientId: string, appointmentId?: string) => void;
}

export function DoctorDashboardModule({
  doctors,
  patients,
  appointments,
  records,
  onRefresh,
  onCreateRecordForAppointment,
  onCreateBillForPatient,
}: DoctorDashboardModuleProps) {
  const [activeDoctorId, setActiveDoctorId] = useState<string>(doctors[0]?.id ?? '');
  const [scheduleScope, setScheduleScope] = useState<'today' | 'upcoming' | 'all'>('all');
  const [error, setError] = useState<string | null>(null);
  const today = getTodayInputDate();

  const activeDoctor = useMemo(
    () => doctors.find((d) => d.id === activeDoctorId) ?? doctors[0] ?? null,
    [doctors, activeDoctorId]
  );

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) map.set(p.id, p);
    return map;
  }, [patients]);

  const doctorAppointments = useMemo(() => {
    if (!activeDoctor) return [];
    return appointments
      .filter((a) => a.doctorId === activeDoctor.id)
      .filter((a) => {
        if (scheduleScope === 'today') return a.date === today;
        if (scheduleScope === 'upcoming') return a.date >= today && a.status !== 'Cancelled';
        return true;
      })
      .sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
  }, [appointments, activeDoctor, scheduleScope, today]);

  const assignedPatients = useMemo(() => {
    if (!activeDoctor) return [];
    const ids = new Set<string>();
    for (const apt of appointments) {
      if (apt.doctorId === activeDoctor.id) ids.add(apt.patientId);
    }
    for (const rec of records) {
      if (rec.doctorId === activeDoctor.id) ids.add(rec.patientId);
    }
    return Array.from(ids)
      .map((id) => patientMap.get(id))
      .filter((p): p is Patient => Boolean(p));
  }, [activeDoctor, appointments, records, patientMap]);

  const doctorRecords = useMemo(() => {
    if (!activeDoctor) return [];
    return records.filter((r) => r.doctorId === activeDoctor.id).slice(0, 4);
  }, [activeDoctor, records]);

  async function handleDoctorStatusChange(status: DoctorStatus) {
    if (!activeDoctor) return;
    setError(null);
    try {
      await api.updateDoctor(activeDoctor.id, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update doctor availability.');
    }
  }

  async function handleAppointmentStatus(aptId: string, status: AppointmentStatus) {
    setError(null);
    try {
      await api.updateAppointment(aptId, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update appointment status.');
    }
  }

  if (!activeDoctor) {
    return (
      <EmptyState
        title="No doctors registered"
        description="Add a doctor from the Admin Dashboard to enable clinical schedules and consultations."
      />
    );
  }

  const todayCount = appointments.filter(
    (a) => a.doctorId === activeDoctor.id && a.date === today && a.status !== 'Cancelled'
  ).length;
  const completedCount = appointments.filter(
    (a) => a.doctorId === activeDoctor.id && a.status === 'Completed'
  ).length;

  return (
    <div className="space-y-6">
      {/* Physician Switcher */}
      <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
        {doctors.map((doctor) => {
          const isActive = doctor.id === activeDoctor.id;
          return (
            <button
              key={doctor.id}
              type="button"
              onClick={() => setActiveDoctorId(doctor.id)}
              className={`flex items-center gap-3 rounded-md border px-3.5 py-2 text-left transition-colors shrink-0 ${
                isActive
                  ? 'border-[#0B6B68] bg-[#E6F2F1] text-[#0F1F20]'
                  : 'border-[#DFE5E5] bg-white text-[#4C5F61] hover:text-[#0F1F20]'
              }`}
            >
              <PersonAvatar name={doctor.fullName} src={doctor.avatarUrl} size="sm" />
              <div className="min-w-0">
                <div className="text-sm font-medium whitespace-nowrap">{doctor.fullName}</div>
                <div className="text-xs text-[#708284] whitespace-nowrap">{doctor.department}</div>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Active Doctor Profile Banner */}
      <div className="rounded-md border border-[#DFE5E5] bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <PersonAvatar name={activeDoctor.fullName} src={activeDoctor.avatarUrl} size="lg" />
            <div>
              <h2 className="text-xl font-semibold text-[#0F1F20]">{activeDoctor.fullName}</h2>
              <p className="mt-1 text-sm text-[#4C5F61]">
                {activeDoctor.specialty} · {activeDoctor.qualification} · {activeDoctor.experienceYears} yrs experience
              </p>
              <p className="mt-0.5 text-xs text-[#708284] tabular-nums">
                {activeDoctor.room} · {activeDoctor.scheduleDays.join(', ')} · {activeDoctor.phone}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-6 border-r border-[#EAEFEF] pr-6">
              <div>
                <div className="text-xs text-[#708284]">Today</div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-[#0F1F20] tabular-nums">
                  {todayCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#708284]">Patients</div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-[#0F1F20] tabular-nums">
                  {assignedPatients.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#708284]">Completed</div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-[#0F1F20] tabular-nums">
                  {completedCount}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="doctor-availability" className="text-xs font-medium text-[#4C5F61]">
                Availability
              </label>
              <select
                id="doctor-availability"
                value={activeDoctor.status}
                onChange={(e) => handleDoctorStatusChange(e.target.value as DoctorStatus)}
                className="rounded-md border border-[#DFE5E5] bg-white px-3 py-1.5 text-sm font-medium text-[#0F1F20] focus:border-[#0B6B68] focus:outline-none"
              >
                <option value="Available">Available</option>
                <option value="In Consultation">In Consultation</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Appointments Queue + Assigned Patients */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Appointments Queue */}
        <section className="xl:col-span-2 rounded-md border border-[#DFE5E5] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEFEF] px-5 py-4">
            <h3 className="text-base font-semibold text-[#0F1F20]">Consultation Schedule</h3>
            <div className="flex items-center gap-1 rounded-md bg-[#EAEFEF] p-1">
              {(['today', 'upcoming', 'all'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setScheduleScope(scope)}
                  className={`rounded px-3 py-1 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                    scheduleScope === scope
                      ? 'bg-white text-[#0F1F20]'
                      : 'text-[#4C5F61] hover:text-[#0F1F20]'
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>
          </div>

          {doctorAppointments.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#708284]">
              No appointments match this schedule filter for {activeDoctor.fullName}.
            </div>
          ) : (
            <div className="divide-y divide-[#EAEFEF]">
              {doctorAppointments.map((apt) => {
                const patient = patientMap.get(apt.patientId);
                return (
                  <div
                    key={apt.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F9FBFB] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono text-xs text-[#4C5F61] tabular-nums">
                          {formatShortDate(apt.date)} · {apt.timeSlot}
                        </span>
                        <span aria-hidden="true" className="text-[#B8C4C5]">·</span>
                        <span className="text-xs text-[#708284]">{apt.visitType}</span>
                        <span aria-hidden="true" className="text-[#B8C4C5]">·</span>
                        <span className="text-xs">
                          <StatusLabel status={apt.status} />
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-medium text-[#0F1F20]">
                        {patient?.fullName ?? 'Unknown Patient'}
                        {patient ? (
                          <span className="ml-2 font-normal text-xs text-[#708284] tabular-nums">
                            {patient.mrn} · {calculateAge(patient.dateOfBirth)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-[#4C5F61]">{apt.reason}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {apt.status === 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() => handleAppointmentStatus(apt.id, 'Checked In')}
                          className="rounded-md border border-[#DFE5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#0F1F20] hover:bg-[#F5F7F7] whitespace-nowrap"
                        >
                          Check In
                        </button>
                      )}
                      {apt.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => onCreateRecordForAppointment(apt)}
                          className="rounded-md bg-[#0B6B68] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#085552] whitespace-nowrap"
                        >
                          Record Diagnosis
                        </button>
                      )}
                      {apt.status === 'Completed' && patient && (
                        <button
                          type="button"
                          onClick={() => onCreateBillForPatient(patient.id, apt.id)}
                          className="rounded-md border border-[#DFE5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#4C5F61] hover:text-[#0F1F20] whitespace-nowrap"
                        >
                          Generate Bill
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Assigned Patients & Recent Notes */}
        <div className="space-y-6">
          <section className="rounded-md border border-[#DFE5E5] bg-white">
            <div className="border-b border-[#EAEFEF] px-5 py-4">
              <h3 className="text-base font-semibold text-[#0F1F20]">Assigned Patients</h3>
            </div>
            {assignedPatients.length === 0 ? (
              <p className="px-5 py-8 text-sm text-[#708284]">No assigned patients yet.</p>
            ) : (
              <div className="divide-y divide-[#EAEFEF]">
                {assignedPatients.map((patient) => (
                  <div key={patient.id} className="px-5 py-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F1F20]">{patient.fullName}</span>
                      <span className="text-xs">
                        <StatusLabel status={patient.status} />
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#708284] tabular-nums">
                      {patient.mrn} · Blood {patient.bloodGroup} · Allergy: {patient.allergies}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-[#DFE5E5] bg-white">
            <div className="border-b border-[#EAEFEF] px-5 py-4">
              <h3 className="text-base font-semibold text-[#0F1F20]">Recent Diagnoses Filed</h3>
            </div>
            {doctorRecords.length === 0 ? (
              <p className="px-5 py-8 text-sm text-[#708284]">No clinical notes authored yet.</p>
            ) : (
              <div className="divide-y divide-[#EAEFEF]">
                {doctorRecords.map((rec) => (
                  <div key={rec.id} className="px-5 py-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F1F20] truncate">
                        {patientMap.get(rec.patientId)?.fullName ?? 'Patient'}
                      </span>
                      <span className="font-mono text-xs text-[#708284] tabular-nums shrink-0">
                        {formatShortDate(rec.visitDate)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#4C5F61]">{rec.diagnosis}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
