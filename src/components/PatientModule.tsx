import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import type {
  Appointment,
  BloodGroup,
  Doctor,
  Gender,
  Invoice,
  MedicalRecord,
  Patient,
  PatientStatus,
} from '../types';
import { api } from '../lib/api';
import { calculateAge, formatCurrency, formatShortDate } from '../lib/format';
import { EmptyState, SlideOver, StatusLabel } from './SharedUI';

interface PatientModuleProps {
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  records: MedicalRecord[];
  invoices: Invoice[];
  onRefresh: () => Promise<void>;
  onQuickBook: (patientId: string) => void;
  onQuickRecord: (patientId: string) => void;
  onQuickBill: (patientId: string) => void;
  openRegisterOnMount?: boolean;
  onClearRegisterTrigger?: () => void;
}

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDERS: Gender[] = ['Female', 'Male', 'Other'];
const STATUS_FILTERS: Array<'All' | PatientStatus> = ['All', 'Active', 'Admitted', 'Discharged'];

const EMPTY_FORM = {
  fullName: '',
  dateOfBirth: '1990-01-15',
  gender: 'Female' as Gender,
  bloodGroup: 'O+' as BloodGroup,
  phone: '',
  email: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  insuranceProvider: '',
  insurancePolicyNumber: '',
  allergies: '',
  status: 'Active' as PatientStatus,
};

export function PatientModule({
  patients,
  doctors,
  appointments,
  records,
  invoices,
  onRefresh,
  onQuickBook,
  onQuickRecord,
  onQuickBill,
  openRegisterOnMount,
  onClearRegisterTrigger,
}: PatientModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | PatientStatus>('All');
  const [showRegister, setShowRegister] = useState(Boolean(openRegisterOnMount));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (openRegisterOnMount) {
      setShowRegister(true);
      onClearRegisterTrigger?.();
    }
  }, [openRegisterOnMount, onClearRegisterTrigger]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((patient) => {
      if (statusFilter !== 'All' && patient.status !== statusFilter) return false;
      if (!q) return true;
      return (
        patient.fullName.toLowerCase().includes(q) ||
        patient.mrn.toLowerCase().includes(q) ||
        patient.phone.toLowerCase().includes(q) ||
        patient.email.toLowerCase().includes(q)
      );
    });
  }, [patients, search, statusFilter]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedId) ?? null,
    [patients, selectedId]
  );

  const doctorNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of doctors) map.set(d.id, d.fullName);
    return map;
  }, [doctors]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim() || !form.phone.trim() || !form.dateOfBirth) {
      setError('Full name, date of birth, and phone number are required.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createPatient(form);
      setForm(EMPTY_FORM);
      setShowRegister(false);
      await onRefresh();
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register patient.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(patient: Patient, nextStatus: PatientStatus) {
    setActionError(null);
    try {
      await api.updatePatient(patient.id, { status: nextStatus });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update patient status.');
    }
  }

  async function handleDelete(patient: Patient) {
    setActionError(null);
    try {
      await api.deletePatient(patient.id);
      if (selectedId === patient.id) setSelectedId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to remove patient.');
    }
  }

  const patientAppointments = selectedPatient
    ? appointments.filter((a) => a.patientId === selectedPatient.id)
    : [];
  const patientRecords = selectedPatient
    ? records.filter((r) => r.patientId === selectedPatient.id)
    : [];
  const patientInvoices = selectedPatient
    ? invoices.filter((i) => i.patientId === selectedPatient.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#708284]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, MRN, phone, or email"
              className="w-full rounded-md border border-[#DFE5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#0F1F20] placeholder:text-[#708284] focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter patients by status"
            className="flex items-center gap-1 rounded-md bg-[#EAEFEF] p-1 w-fit"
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
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowRegister(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Register Patient
        </button>
      </div>

      {actionError && (
        <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
          {actionError}
        </div>
      )}

      {/* Patient Directory Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching patients"
          description="Register a new patient to create their medical record number, contact file, and insurance profile."
          actionLabel="Register Patient"
          onAction={() => setShowRegister(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#DFE5E5] bg-white">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DFE5E5] bg-[#FAFCFC] text-xs font-medium text-[#4C5F61]">
                <th className="px-5 py-3">MRN</th>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Age / Sex</th>
                <th className="px-5 py-3">Blood Group</th>
                <th className="px-5 py-3">Contact</th>
                <th className="px-5 py-3">Insurance</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFEF]">
              {filtered.map((patient) => (
                <tr
                  key={patient.id}
                  onClick={() => setSelectedId(patient.id)}
                  className="cursor-pointer hover:bg-[#F5F8F8] transition-colors"
                >
                  <td className="px-5 py-3.5 font-mono text-xs text-[#4C5F61] tabular-nums whitespace-nowrap">
                    {patient.mrn}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-[#0F1F20]">{patient.fullName}</div>
                    {patient.allergies && patient.allergies !== 'None reported' && (
                      <div className="mt-0.5 text-xs text-[#B45309]">Allergy: {patient.allergies}</div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-[#4C5F61] whitespace-nowrap tabular-nums">
                    {calculateAge(patient.dateOfBirth)} · {patient.gender}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs font-medium text-[#0F1F20] whitespace-nowrap">
                    {patient.bloodGroup}
                  </td>
                  <td className="px-5 py-3.5 text-[#4C5F61]">
                    <div className="tabular-nums whitespace-nowrap">{patient.phone}</div>
                    <div className="mt-0.5 text-xs text-[#708284] truncate max-w-[180px]">
                      {patient.email || '—'}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-[#4C5F61] whitespace-nowrap">
                    {patient.insuranceProvider}
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <StatusLabel status={patient.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right text-xs text-[#708284] tabular-nums whitespace-nowrap">
                    {formatShortDate(patient.registeredAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Registration Drawer */}
      <SlideOver
        open={showRegister}
        onClose={() => setShowRegister(false)}
        title="New Patient Registration"
        subtitle="Creates a permanent medical record number (MRN) and contact profile."
        widthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g., Jordan Patel"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Date of Birth *</label>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Blood Group</label>
              <select
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value as BloodGroup })}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Patient Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PatientStatus })}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                <option value="Active">Active (Outpatient)</option>
                <option value="Admitted">Admitted (Inpatient)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Phone Number *</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="(555) 234-5678"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="patient@example.com"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Home Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street, unit, city"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-[#EAEFEF] pt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <h3 className="sm:col-span-2 text-sm font-semibold text-[#0F1F20]">
              Emergency Contact & Insurance
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Emergency Contact</label>
              <input
                type="text"
                value={form.emergencyContactName}
                onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                placeholder="Full name"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Emergency Phone</label>
              <input
                type="tel"
                value={form.emergencyContactPhone}
                onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                placeholder="(555) 987-6543"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Insurance Provider</label>
              <input
                type="text"
                value={form.insuranceProvider}
                onChange={(e) => setForm({ ...form, insuranceProvider: e.target.value })}
                placeholder="e.g., BlueCross Horizon"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Policy Number</label>
              <input
                type="text"
                value={form.insurancePolicyNumber}
                onChange={(e) => setForm({ ...form, insurancePolicyNumber: e.target.value })}
                placeholder="e.g., BCH-104299"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Known Allergies</label>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                placeholder="None reported"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEFEF] pt-5">
            <button
              type="button"
              onClick={() => setShowRegister(false)}
              className="rounded-md border border-[#DFE5E5] bg-white px-4 py-2 text-sm font-medium text-[#4C5F61] hover:bg-[#F5F7F7] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Saving...' : 'Complete Registration'}
            </button>
          </div>
        </form>
      </SlideOver>

      {/* Patient Chart Slide-Over */}
      <SlideOver
        open={Boolean(selectedPatient)}
        onClose={() => setSelectedId(null)}
        title={selectedPatient?.fullName ?? ''}
        subtitle={
          selectedPatient
            ? `${selectedPatient.mrn} · ${calculateAge(selectedPatient.dateOfBirth)} · ${selectedPatient.gender} · Blood Group ${selectedPatient.bloodGroup}`
            : undefined
        }
        widthClass="max-w-2xl"
      >
        {selectedPatient && (
          <div className="space-y-7">
            {/* Quick Cross-Module Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = selectedPatient.id;
                  setSelectedId(null);
                  onQuickBook(id);
                }}
                className="rounded-md bg-[#0B6B68] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap"
              >
                Book Appointment
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedPatient.id;
                  setSelectedId(null);
                  onQuickRecord(id);
                }}
                className="rounded-md border border-[#DFE5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#0F1F20] hover:bg-[#F5F7F7] transition-colors whitespace-nowrap"
              >
                Add Medical Record
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedPatient.id;
                  setSelectedId(null);
                  onQuickBill(id);
                }}
                className="rounded-md border border-[#DFE5E5] bg-white px-3.5 py-2 text-xs font-medium text-[#0F1F20] hover:bg-[#F5F7F7] transition-colors whitespace-nowrap"
              >
                Create Invoice
              </button>

              <div className="ml-auto flex items-center gap-2">
                <select
                  aria-label="Update patient status"
                  value={selectedPatient.status}
                  onChange={(e) => handleStatusChange(selectedPatient, e.target.value as PatientStatus)}
                  className="rounded-md border border-[#DFE5E5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F1F20] focus:border-[#0B6B68] focus:outline-none"
                >
                  <option value="Active">Active</option>
                  <option value="Admitted">Admitted</option>
                  <option value="Discharged">Discharged</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleDelete(selectedPatient)}
                  aria-label="Remove patient"
                  className="rounded-md border border-[#DFE5E5] p-1.5 text-[#B91C1C] hover:bg-[#FDF4F4] transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Demographics & Contact */}
            <dl className="grid grid-cols-1 gap-4 border-y border-[#EAEFEF] py-5 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-xs text-[#708284]">Phone & Email</dt>
                <dd className="mt-1 text-[#0F1F20] tabular-nums">
                  {selectedPatient.phone}
                  {selectedPatient.email ? ` · ${selectedPatient.email}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#708284]">Date of Birth</dt>
                <dd className="mt-1 text-[#0F1F20] tabular-nums">
                  {formatShortDate(selectedPatient.dateOfBirth)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#708284]">Address</dt>
                <dd className="mt-1 text-[#0F1F20]">{selectedPatient.address || 'Not provided'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#708284]">Emergency Contact</dt>
                <dd className="mt-1 text-[#0F1F20]">
                  {selectedPatient.emergencyContactName || 'Not provided'}
                  {selectedPatient.emergencyContactPhone ? ` · ${selectedPatient.emergencyContactPhone}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#708284]">Insurance</dt>
                <dd className="mt-1 text-[#0F1F20]">
                  {selectedPatient.insuranceProvider}
                  {selectedPatient.insurancePolicyNumber !== 'N/A'
                    ? ` · ${selectedPatient.insurancePolicyNumber}`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#708284]">Known Allergies</dt>
                <dd
                  className={`mt-1 font-medium ${
                    selectedPatient.allergies !== 'None reported' ? 'text-[#B45309]' : 'text-[#0F1F20]'
                  }`}
                >
                  {selectedPatient.allergies}
                </dd>
              </div>
            </dl>

            {/* Appointments */}
            <section>
              <h3 className="text-sm font-semibold text-[#0F1F20]">
                Appointments ({patientAppointments.length})
              </h3>
              {patientAppointments.length === 0 ? (
                <p className="mt-2 text-sm text-[#708284]">No appointments scheduled yet.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#EAEFEF] border-y border-[#EAEFEF]">
                  {patientAppointments.map((apt) => (
                    <div key={apt.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <div>
                        <div className="font-medium text-[#0F1F20]">
                          {doctorNameById.get(apt.doctorId) ?? 'Attending Physician'} · {apt.department}
                        </div>
                        <div className="mt-0.5 text-xs text-[#708284] tabular-nums">
                          {formatShortDate(apt.date)} at {apt.timeSlot} · {apt.visitType}
                        </div>
                      </div>
                      <div className="text-xs">
                        <StatusLabel status={apt.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Medical Records */}
            <section>
              <h3 className="text-sm font-semibold text-[#0F1F20]">
                Medical History ({patientRecords.length})
              </h3>
              {patientRecords.length === 0 ? (
                <p className="mt-2 text-sm text-[#708284]">No clinical records filed yet.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#EAEFEF] border-y border-[#EAEFEF]">
                  {patientRecords.map((rec) => (
                    <div key={rec.id} className="py-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium text-[#0F1F20]">{rec.diagnosis}</span>
                        <span className="text-xs font-mono text-[#708284] tabular-nums">
                          {formatShortDate(rec.visitDate)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4C5F61]">{rec.treatmentPlan}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Billing Summary */}
            <section>
              <h3 className="text-sm font-semibold text-[#0F1F20]">
                Billing Invoices ({patientInvoices.length})
              </h3>
              {patientInvoices.length === 0 ? (
                <p className="mt-2 text-sm text-[#708284]">No invoices issued for this patient.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#EAEFEF] border-y border-[#EAEFEF]">
                  {patientInvoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <div>
                        <div className="font-mono text-xs text-[#0F1F20] tabular-nums">
                          {inv.invoiceNumber}
                        </div>
                        <div className="mt-0.5 text-xs text-[#708284] tabular-nums">
                          Issued {formatShortDate(inv.issueDate)} · Balance {formatCurrency(inv.balanceDue)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-medium text-[#0F1F20] tabular-nums">
                          {formatCurrency(inv.total)}
                        </div>
                        <div className="text-xs">
                          <StatusLabel status={inv.status} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
