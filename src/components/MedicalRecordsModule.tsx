import { useEffect, useMemo, useState } from 'react';
import { FilePlus2, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import type { Appointment, Doctor, MedicalRecord, Patient, PrescriptionItem } from '../types';
import { api } from '../lib/api';
import { calculateAge, formatShortDate, getTodayInputDate } from '../lib/format';
import { EmptyState, SlideOver } from './SharedUI';

interface MedicalRecordsModuleProps {
  records: MedicalRecord[];
  patients: Patient[];
  doctors: Doctor[];
  onRefresh: () => Promise<void>;
  prefillPatientId?: string | null;
  prefillAppointment?: Appointment | null;
  onClearPrefill?: () => void;
}

const EMPTY_RX: PrescriptionItem = {
  medication: '',
  dosage: '',
  frequency: '',
  duration: '',
};

export function MedicalRecordsModule({
  records,
  patients,
  doctors,
  onRefresh,
  prefillPatientId,
  prefillAppointment,
  onClearPrefill,
}: MedicalRecordsModuleProps) {
  const [search, setSearch] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [patientId, setPatientId] = useState(patients[0]?.id ?? '');
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? '');
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const [visitDate, setVisitDate] = useState(getTodayInputDate());
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [labSummary, setLabSummary] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [bloodPressure, setBloodPressure] = useState('120/80 mmHg');
  const [heartRate, setHeartRate] = useState('72 bpm');
  const [temperature, setTemperature] = useState('36.6 °C');
  const [oxygenSaturation, setOxygenSaturation] = useState('98%');
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([{ ...EMPTY_RX }]);

  useEffect(() => {
    if (prefillAppointment) {
      setPatientId(prefillAppointment.patientId);
      setDoctorId(prefillAppointment.doctorId);
      setAppointmentId(prefillAppointment.id);
      setChiefComplaint(prefillAppointment.reason);
      setVisitDate(prefillAppointment.date);
      setShowCreate(true);
      onClearPrefill?.();
    } else if (prefillPatientId) {
      setPatientId(prefillPatientId);
      setAppointmentId(null);
      setShowCreate(true);
      onClearPrefill?.();
    }
  }, [prefillAppointment, prefillPatientId, onClearPrefill]);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (!q) return true;
      const patientName = patientMap.get(rec.patientId)?.fullName.toLowerCase() ?? '';
      const doctorName = doctorMap.get(rec.doctorId)?.fullName.toLowerCase() ?? '';
      return (
        rec.code.toLowerCase().includes(q) ||
        rec.diagnosis.toLowerCase().includes(q) ||
        rec.chiefComplaint.toLowerCase().includes(q) ||
        patientName.includes(q) ||
        doctorName.includes(q)
      );
    });
  }, [records, search, patientMap, doctorMap]);

  const selectedRecord = records.find((r) => r.id === selectedRecordId) ?? null;

  function resetForm() {
    setAppointmentId(null);
    setChiefComplaint('');
    setDiagnosis('');
    setTreatmentPlan('');
    setLabSummary('');
    setFollowUpDate('');
    setVisitDate(getTodayInputDate());
    setBloodPressure('120/80 mmHg');
    setHeartRate('72 bpm');
    setTemperature('36.6 °C');
    setOxygenSaturation('98%');
    setPrescriptions([{ ...EMPTY_RX }]);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!patientId || !doctorId || !diagnosis.trim() || !treatmentPlan.trim()) {
      setError('Patient, doctor, diagnosis, and treatment plan are required.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createRecord({
        patientId,
        doctorId,
        appointmentId,
        visitDate,
        chiefComplaint: chiefComplaint.trim() || 'Clinical evaluation',
        diagnosis: diagnosis.trim(),
        treatmentPlan: treatmentPlan.trim(),
        labSummary: labSummary.trim() || 'No laboratory results attached.',
        followUpDate: followUpDate || null,
        vitals: {
          bloodPressure: bloodPressure.trim(),
          heartRate: heartRate.trim(),
          temperature: temperature.trim(),
          oxygenSaturation: oxygenSaturation.trim(),
        },
        prescriptions: prescriptions.filter((rx) => rx.medication.trim().length > 0),
      });
      resetForm();
      setShowCreate(false);
      await onRefresh();
      setSelectedRecordId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medical record.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteRecord(id);
      if (selectedRecordId === id) setSelectedRecordId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove medical record.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#708284]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search record ID, patient, doctor, or diagnosis"
            className="w-full rounded-md border border-[#DFE5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#0F1F20] placeholder:text-[#708284] focus:border-[#0B6B68] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            if (!patientId && patients[0]) setPatientId(patients[0].id);
            if (!doctorId && doctors[0]) setDoctorId(doctors[0].id);
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="h-4 w-4" />
          New Medical Record
        </button>
      </div>

      {/* Records List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No medical records found"
          description="Document patient visits, diagnoses, lab summaries, and prescriptions in one structured clinical history."
          actionLabel="New Medical Record"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#DFE5E5] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DFE5E5] bg-[#FAFCFC] text-xs font-medium text-[#4C5F61]">
                <th className="px-5 py-3">Record</th>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Diagnosis & Treatment</th>
                <th className="px-5 py-3">Prescriptions</th>
                <th className="px-5 py-3">Attending Physician</th>
                <th className="px-5 py-3 text-right">Visit Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFEF]">
              {filtered.map((rec) => {
                const patient = patientMap.get(rec.patientId);
                const doctor = doctorMap.get(rec.doctorId);
                return (
                  <tr
                    key={rec.id}
                    onClick={() => setSelectedRecordId(rec.id)}
                    className="cursor-pointer hover:bg-[#F5F8F8] transition-colors"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs text-[#4C5F61] tabular-nums whitespace-nowrap">
                      {rec.code}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#0F1F20]">
                        {patient?.fullName ?? 'Unknown Patient'}
                      </div>
                      <div className="mt-0.5 text-xs text-[#708284] font-mono tabular-nums">
                        {patient?.mrn ?? '—'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 max-w-[300px]">
                      <div className="font-medium text-[#0F1F20]">{rec.diagnosis}</div>
                      <div className="mt-0.5 text-xs text-[#4C5F61] truncate">{rec.treatmentPlan}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#4C5F61] tabular-nums whitespace-nowrap">
                      {rec.prescriptions.length > 0
                        ? `${rec.prescriptions.length} item${rec.prescriptions.length === 1 ? '' : 's'} · ${rec.prescriptions[0].medication}`
                        : 'None prescribed'}
                    </td>
                    <td className="px-5 py-3.5 text-[#4C5F61] whitespace-nowrap">
                      {doctor?.fullName ?? 'Attending Physician'}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs font-mono text-[#708284] tabular-nums whitespace-nowrap">
                      {formatShortDate(rec.visitDate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Viewer Slide-Over */}
      <SlideOver
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecordId(null)}
        title={selectedRecord?.diagnosis ?? ''}
        subtitle={
          selectedRecord
            ? `${selectedRecord.code} · Visit ${formatShortDate(selectedRecord.visitDate)}`
            : undefined
        }
        widthClass="max-w-2xl"
      >
        {selectedRecord && (() => {
          const patient = patientMap.get(selectedRecord.patientId);
          const doctor = doctorMap.get(selectedRecord.doctorId);
          return (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm text-[#4C5F61]">
                  <span className="font-medium text-[#0F1F20]">
                    {patient?.fullName ?? 'Unknown Patient'}
                  </span>
                  {patient ? ` · ${patient.mrn} · ${calculateAge(patient.dateOfBirth)}` : ''}
                  {doctor ? ` · Attended by ${doctor.fullName}` : ''}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DFE5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#0F1F20] hover:bg-[#F5F7F7]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedRecord.id)}
                    aria-label="Delete medical record"
                    className="rounded-md border border-[#DFE5E5] p-1.5 text-[#B91C1C] hover:bg-[#FDF4F4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Vitals Strip */}
              <div className="grid grid-cols-2 gap-4 border-y border-[#EAEFEF] py-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[#708284]">Blood Pressure</div>
                  <div className="mt-0.5 font-mono text-sm font-medium text-[#0F1F20] tabular-nums">
                    {selectedRecord.vitals.bloodPressure}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#708284]">Heart Rate</div>
                  <div className="mt-0.5 font-mono text-sm font-medium text-[#0F1F20] tabular-nums">
                    {selectedRecord.vitals.heartRate}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#708284]">Temperature</div>
                  <div className="mt-0.5 font-mono text-sm font-medium text-[#0F1F20] tabular-nums">
                    {selectedRecord.vitals.temperature}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#708284]">SpO2</div>
                  <div className="mt-0.5 font-mono text-sm font-medium text-[#0F1F20] tabular-nums">
                    {selectedRecord.vitals.oxygenSaturation}
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <h3 className="text-xs font-medium text-[#708284]">Chief Complaint</h3>
                  <p className="mt-1 text-[#0F1F20] leading-relaxed">{selectedRecord.chiefComplaint}</p>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-[#708284]">Treatment Plan</h3>
                  <p className="mt-1 text-[#0F1F20] leading-relaxed">{selectedRecord.treatmentPlan}</p>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-[#708284]">Laboratory & Diagnostics</h3>
                  <p className="mt-1 text-[#0F1F20] leading-relaxed">{selectedRecord.labSummary}</p>
                </div>
                {selectedRecord.followUpDate && (
                  <div>
                    <h3 className="text-xs font-medium text-[#708284]">Recommended Follow-Up</h3>
                    <p className="mt-1 font-medium text-[#0B6B68] tabular-nums">
                      {formatShortDate(selectedRecord.followUpDate)}
                    </p>
                  </div>
                )}
              </div>

              {/* Prescriptions */}
              <div className="border-t border-[#EAEFEF] pt-5">
                <h3 className="text-sm font-semibold text-[#0F1F20]">Prescriptions</h3>
                {selectedRecord.prescriptions.length === 0 ? (
                  <p className="mt-2 text-sm text-[#708284]">No medications prescribed at this visit.</p>
                ) : (
                  <table className="mt-3 w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#EAEFEF] text-[#708284]">
                        <th className="py-2 font-medium">Medication</th>
                        <th className="py-2 font-medium">Dosage</th>
                        <th className="py-2 font-medium">Frequency</th>
                        <th className="py-2 text-right font-medium">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAEFEF]">
                      {selectedRecord.prescriptions.map((rx, idx) => (
                        <tr key={`${rx.medication}-${idx}`}>
                          <td className="py-2.5 font-medium text-[#0F1F20]">{rx.medication}</td>
                          <td className="py-2.5 text-[#4C5F61]">{rx.dosage || '—'}</td>
                          <td className="py-2.5 text-[#4C5F61]">{rx.frequency || '—'}</td>
                          <td className="py-2.5 text-right text-[#4C5F61] tabular-nums">
                            {rx.duration || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          );
        })()}
      </SlideOver>

      {/* New Medical Record Slide-Over */}
      <SlideOver
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Medical Record"
        subtitle={
          appointmentId
            ? 'Linked appointment will be marked Completed automatically upon saving.'
            : 'Document diagnosis, vitals, lab findings, and prescriptions.'
        }
        widthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Patient *</label>
              <select
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Attending Doctor *</label>
              <select
                required
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Visit Date</label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-y border-[#EAEFEF] py-4">
            <div>
              <label className="block text-xs text-[#708284] mb-1">Blood Pressure</label>
              <input
                type="text"
                value={bloodPressure}
                onChange={(e) => setBloodPressure(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-2.5 py-1.5 font-mono text-xs focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#708284] mb-1">Heart Rate</label>
              <input
                type="text"
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-2.5 py-1.5 font-mono text-xs focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#708284] mb-1">Temperature</label>
              <input
                type="text"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-2.5 py-1.5 font-mono text-xs focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#708284] mb-1">SpO2</label>
              <input
                type="text"
                value={oxygenSaturation}
                onChange={(e) => setOxygenSaturation(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-2.5 py-1.5 font-mono text-xs focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Chief Complaint</label>
            <input
              type="text"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Primary symptoms reported by patient"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Diagnosis *</label>
            <input
              type="text"
              required
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Primary clinical diagnosis"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Treatment Plan *</label>
            <textarea
              required
              rows={3}
              value={treatmentPlan}
              onChange={(e) => setTreatmentPlan(e.target.value)}
              placeholder="Care instructions, procedures, and lifestyle guidance"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">
                Laboratory / Imaging Summary
              </label>
              <input
                type="text"
                value={labSummary}
                onChange={(e) => setLabSummary(e.target.value)}
                placeholder="Key lab results or imaging notes"
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Follow-Up Date</label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          {/* Prescriptions Editor */}
          <div className="border-t border-[#EAEFEF] pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#0F1F20]">Prescriptions</h3>
              <button
                type="button"
                onClick={() => setPrescriptions([...prescriptions, { ...EMPTY_RX }])}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0B6B68] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Medication
              </button>
            </div>
            <div className="space-y-2">
              {prescriptions.map((rx, index) => (
                <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr_1.4fr_1fr_auto]">
                  <input
                    type="text"
                    placeholder="Medication"
                    value={rx.medication}
                    onChange={(e) => {
                      const next = [...prescriptions];
                      next[index] = { ...next[index], medication: e.target.value };
                      setPrescriptions(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2.5 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Dosage"
                    value={rx.dosage}
                    onChange={(e) => {
                      const next = [...prescriptions];
                      next[index] = { ...next[index], dosage: e.target.value };
                      setPrescriptions(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2.5 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Frequency"
                    value={rx.frequency}
                    onChange={(e) => {
                      const next = [...prescriptions];
                      next[index] = { ...next[index], frequency: e.target.value };
                      setPrescriptions(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2.5 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Duration"
                    value={rx.duration}
                    onChange={(e) => {
                      const next = [...prescriptions];
                      next[index] = { ...next[index], duration: e.target.value };
                      setPrescriptions(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2.5 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  />
                  {prescriptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPrescriptions(prescriptions.filter((_, i) => i !== index))}
                      aria-label="Remove medication"
                      className="rounded-md p-1.5 text-[#708284] hover:text-[#B91C1C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#EAEFEF] pt-5">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-[#DFE5E5] bg-white px-4 py-2 text-sm font-medium text-[#4C5F61] hover:bg-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Medical Record'}
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
