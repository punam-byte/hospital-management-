import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  Appointment,
  AppointmentStatus,
  BloodGroup,
  DepartmentSummary,
  Doctor,
  DoctorStatus,
  Gender,
  HospitalOverview,
  Invoice,
  InvoiceCategory,
  InvoiceLineItem,
  InvoiceStatus,
  MedicalRecord,
  Patient,
  PatientStatus,
  PaymentMethod,
  PrescriptionItem,
  VisitType,
} from './src/types';
import {
  getTodayIsoDate,
  loadDatabase,
  pushActivity,
  resetDatabase,
  roundCurrency,
  saveDatabase,
} from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

// Allowed enums for server-side validation
const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDERS: Gender[] = ['Female', 'Male', 'Other'];
const PATIENT_STATUSES: PatientStatus[] = ['Active', 'Admitted', 'Discharged'];
const DOCTOR_STATUSES: DoctorStatus[] = ['Available', 'In Consultation', 'On Leave'];
const APPOINTMENT_STATUSES: AppointmentStatus[] = ['Scheduled', 'Checked In', 'Completed', 'Cancelled'];
const VISIT_TYPES: VisitType[] = ['Consultation', 'Follow-up', 'Checkup', 'Emergency'];
const INVOICE_CATEGORIES: InvoiceCategory[] = [
  'Consultation',
  'Laboratory',
  'Procedure',
  'Pharmacy',
  'Room & Care',
];
const PAYMENT_METHODS: PaymentMethod[] = ['Card', 'Insurance', 'Cash', 'Bank Transfer'];

function cleanString(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function recomputeInvoice(invoice: Invoice, today: string): Invoice {
  const subtotal = roundCurrency(
    invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  const taxAmount = roundCurrency(subtotal * (invoice.taxRate / 100));
  const discount = roundCurrency(Math.min(Math.max(0, invoice.discount), subtotal + taxAmount));
  const total = roundCurrency(Math.max(0, subtotal + taxAmount - discount));
  const amountPaid = roundCurrency(
    invoice.payments.reduce((sum, payment) => sum + payment.amount, 0)
  );
  const balanceDue = roundCurrency(Math.max(0, total - amountPaid));

  let status: InvoiceStatus = 'Pending';
  if (balanceDue <= 0.009) {
    status = 'Paid';
  } else if (amountPaid > 0) {
    status = 'Partial';
  } else if (invoice.dueDate < today) {
    status = 'Overdue';
  }

  return {
    ...invoice,
    subtotal,
    taxAmount,
    discount,
    total,
    amountPaid,
    balanceDue,
    status,
  };
}

function nextSequentialCode(prefix: string, existingCodes: string[], startNum: number): string {
  let maxNum = startNum;
  for (const code of existingCodes) {
    const match = /(\d+)$/.exec(code);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

// ---------- Health & Overview ----------
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'meridian-health-api' });
});

app.get('/api/overview', (_req: Request, res: Response) => {
  const db = loadDatabase();
  const today = getTodayIsoDate();

  const refreshedInvoices = db.invoices.map((inv) => recomputeInvoice(inv, today));
  const deptMap = new Map<string, DepartmentSummary>();

  for (const doctor of db.doctors) {
    const current = deptMap.get(doctor.department) ?? {
      department: doctor.department,
      doctorCount: 0,
      appointmentCount: 0,
      completedCount: 0,
    };
    current.doctorCount += 1;
    deptMap.set(doctor.department, current);
  }

  for (const apt of db.appointments) {
    if (apt.status === 'Cancelled') continue;
    const current = deptMap.get(apt.department) ?? {
      department: apt.department,
      doctorCount: 0,
      appointmentCount: 0,
      completedCount: 0,
    };
    current.appointmentCount += 1;
    if (apt.status === 'Completed') current.completedCount += 1;
    deptMap.set(apt.department, current);
  }

  const overview: HospitalOverview = {
    totalPatients: db.patients.length,
    admittedPatients: db.patients.filter((p) => p.status === 'Admitted').length,
    totalDoctors: db.doctors.length,
    availableDoctors: db.doctors.filter((d) => d.status === 'Available').length,
    appointmentsToday: db.appointments.filter((a) => a.date === today && a.status !== 'Cancelled')
      .length,
    scheduledAppointments: db.appointments.filter(
      (a) => a.status === 'Scheduled' || a.status === 'Checked In'
    ).length,
    completedAppointments: db.appointments.filter((a) => a.status === 'Completed').length,
    totalRecords: db.records.length,
    totalRevenueCollected: roundCurrency(
      refreshedInvoices.reduce((sum, inv) => sum + inv.amountPaid, 0)
    ),
    outstandingBalance: roundCurrency(
      refreshedInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0)
    ),
    overdueInvoicesCount: refreshedInvoices.filter((inv) => inv.status === 'Overdue').length,
    departments: Array.from(deptMap.values()).sort((a, b) => b.appointmentCount - a.appointmentCount),
    recentActivities: db.activities.slice(0, 12),
  };

  res.json(overview);
});

// ---------- Patients ----------
app.get('/api/patients', (req: Request, res: Response) => {
  const db = loadDatabase();
  const q = cleanString(req.query.q, 100).toLowerCase();
  const statusFilter = cleanString(req.query.status, 30);

  let results = db.patients;
  if (q) {
    results = results.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
    );
  }
  if (statusFilter && PATIENT_STATUSES.includes(statusFilter as PatientStatus)) {
    results = results.filter((p) => p.status === statusFilter);
  }
  res.json(results);
});

app.get('/api/patients/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const today = getTodayIsoDate();
  res.json({
    patient,
    appointments: db.appointments.filter((a) => a.patientId === patient.id),
    records: db.records.filter((r) => r.patientId === patient.id),
    invoices: db.invoices
      .filter((inv) => inv.patientId === patient.id)
      .map((inv) => recomputeInvoice(inv, today)),
  });
});

app.post('/api/patients', (req: Request, res: Response) => {
  const db = loadDatabase();
  const fullName = cleanString(req.body?.fullName, 120);
  const dateOfBirth = cleanString(req.body?.dateOfBirth, 20);
  const gender = cleanString(req.body?.gender, 20) as Gender;
  const bloodGroup = cleanString(req.body?.bloodGroup, 10) as BloodGroup;
  const phone = cleanString(req.body?.phone, 40);
  const email = cleanString(req.body?.email, 120);
  const address = cleanString(req.body?.address, 240);
  const emergencyContactName = cleanString(req.body?.emergencyContactName, 120);
  const emergencyContactPhone = cleanString(req.body?.emergencyContactPhone, 40);
  const insuranceProvider = cleanString(req.body?.insuranceProvider, 120) || 'Self-Pay';
  const insurancePolicyNumber = cleanString(req.body?.insurancePolicyNumber, 80) || 'N/A';
  const allergies = cleanString(req.body?.allergies, 240) || 'None reported';
  const statusInput = cleanString(req.body?.status, 20) as PatientStatus;
  const status: PatientStatus = PATIENT_STATUSES.includes(statusInput) ? statusInput : 'Active';

  if (!fullName || !phone || !dateOfBirth || !isIsoDate(dateOfBirth)) {
    res.status(400).json({ error: 'Full name, valid date of birth, and phone number are required.' });
    return;
  }
  if (!GENDERS.includes(gender) || !BLOOD_GROUPS.includes(bloodGroup)) {
    res.status(400).json({ error: 'Valid gender and blood group are required.' });
    return;
  }

  const newPatient: Patient = {
    id: `pat-${randomUUID().slice(0, 8)}`,
    mrn: nextSequentialCode('MH', db.patients.map((p) => p.mrn), 2048),
    fullName,
    dateOfBirth,
    gender,
    bloodGroup,
    phone,
    email,
    address,
    emergencyContactName,
    emergencyContactPhone,
    insuranceProvider,
    insurancePolicyNumber,
    allergies,
    status,
    registeredAt: getTodayIsoDate(),
  };

  db.patients.unshift(newPatient);
  pushActivity(db, 'patient', `${newPatient.fullName} registered as a new patient (${newPatient.mrn}).`);
  saveDatabase(db);
  res.status(201).json(newPatient);
});

app.patch('/api/patients/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.patients.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const current = db.patients[idx];
  const nextStatus = cleanString(req.body?.status, 20) as PatientStatus;
  const nextGender = cleanString(req.body?.gender, 20) as Gender;
  const nextBlood = cleanString(req.body?.bloodGroup, 10) as BloodGroup;
  const nextDob = cleanString(req.body?.dateOfBirth, 20);

  const updated: Patient = {
    ...current,
    fullName: req.body?.fullName !== undefined ? cleanString(req.body.fullName, 120) || current.fullName : current.fullName,
    dateOfBirth: nextDob && isIsoDate(nextDob) ? nextDob : current.dateOfBirth,
    gender: GENDERS.includes(nextGender) ? nextGender : current.gender,
    bloodGroup: BLOOD_GROUPS.includes(nextBlood) ? nextBlood : current.bloodGroup,
    phone: req.body?.phone !== undefined ? cleanString(req.body.phone, 40) || current.phone : current.phone,
    email: req.body?.email !== undefined ? cleanString(req.body.email, 120) : current.email,
    address: req.body?.address !== undefined ? cleanString(req.body.address, 240) : current.address,
    emergencyContactName:
      req.body?.emergencyContactName !== undefined
        ? cleanString(req.body.emergencyContactName, 120)
        : current.emergencyContactName,
    emergencyContactPhone:
      req.body?.emergencyContactPhone !== undefined
        ? cleanString(req.body.emergencyContactPhone, 40)
        : current.emergencyContactPhone,
    insuranceProvider:
      req.body?.insuranceProvider !== undefined
        ? cleanString(req.body.insuranceProvider, 120) || 'Self-Pay'
        : current.insuranceProvider,
    insurancePolicyNumber:
      req.body?.insurancePolicyNumber !== undefined
        ? cleanString(req.body.insurancePolicyNumber, 80) || 'N/A'
        : current.insurancePolicyNumber,
    allergies:
      req.body?.allergies !== undefined
        ? cleanString(req.body.allergies, 240) || 'None reported'
        : current.allergies,
    status: PATIENT_STATUSES.includes(nextStatus) ? nextStatus : current.status,
  };

  db.patients[idx] = updated;
  pushActivity(db, 'patient', `Updated patient record for ${updated.fullName} (${updated.status}).`);
  saveDatabase(db);
  res.json(updated);
});

app.delete('/api/patients/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.patients.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const [removed] = db.patients.splice(idx, 1);
  pushActivity(db, 'patient', `Removed patient profile ${removed.fullName} (${removed.mrn}).`);
  saveDatabase(db);
  res.json({ deleted: true, id: removed.id });
});

// ---------- Doctors ----------
app.get('/api/doctors', (_req: Request, res: Response) => {
  const db = loadDatabase();
  res.json(db.doctors);
});

app.post('/api/doctors', (req: Request, res: Response) => {
  const db = loadDatabase();
  const fullName = cleanString(req.body?.fullName, 120);
  const specialty = cleanString(req.body?.specialty, 100);
  const department = cleanString(req.body?.department, 80);
  const qualification = cleanString(req.body?.qualification, 80) || 'MD';
  const phone = cleanString(req.body?.phone, 40);
  const email = cleanString(req.body?.email, 120);
  const room = cleanString(req.body?.room, 80) || 'Suite 101';
  const experienceYears = Number(req.body?.experienceYears ?? 5);
  const consultationFee = Number(req.body?.consultationFee ?? 150);
  const statusInput = cleanString(req.body?.status, 30) as DoctorStatus;
  const status: DoctorStatus = DOCTOR_STATUSES.includes(statusInput) ? statusInput : 'Available';

  if (!fullName || !specialty || !department) {
    res.status(400).json({ error: 'Doctor name, specialty, and department are required.' });
    return;
  }
  if (!isValidNumber(experienceYears, 0, 70) || !isValidNumber(consultationFee, 0, 5000)) {
    res.status(400).json({ error: 'Experience years and consultation fee must be valid numbers.' });
    return;
  }

  const scheduleDaysRaw = Array.isArray(req.body?.scheduleDays) ? req.body.scheduleDays : [];
  const scheduleDays = scheduleDaysRaw
    .map((d: unknown) => cleanString(d, 10))
    .filter((d: string) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(d));

  const newDoctor: Doctor = {
    id: `doc-${randomUUID().slice(0, 8)}`,
    code: nextSequentialCode('DR', db.doctors.map((d) => d.code), 106),
    fullName: fullName.startsWith('Dr.') ? fullName : `Dr. ${fullName}`,
    specialty,
    department,
    qualification,
    experienceYears: Math.round(experienceYears),
    consultationFee: roundCurrency(consultationFee),
    phone,
    email,
    room,
    scheduleDays: scheduleDays.length > 0 ? scheduleDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    availableSlots: ['09:00', '10:00', '11:00', '13:30', '14:30', '15:30'],
    status,
    avatarUrl: null,
  };

  db.doctors.push(newDoctor);
  pushActivity(db, 'doctor', `${newDoctor.fullName} joined ${newDoctor.department} (${newDoctor.code}).`);
  saveDatabase(db);
  res.status(201).json(newDoctor);
});

app.patch('/api/doctors/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.doctors.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  const current = db.doctors[idx];
  const nextStatus = cleanString(req.body?.status, 30) as DoctorStatus;
  const nextFee = req.body?.consultationFee !== undefined ? Number(req.body.consultationFee) : current.consultationFee;

  const updated: Doctor = {
    ...current,
    status: DOCTOR_STATUSES.includes(nextStatus) ? nextStatus : current.status,
    room: req.body?.room !== undefined ? cleanString(req.body.room, 80) || current.room : current.room,
    phone: req.body?.phone !== undefined ? cleanString(req.body.phone, 40) : current.phone,
    consultationFee: isValidNumber(nextFee, 0, 5000) ? roundCurrency(nextFee) : current.consultationFee,
  };

  db.doctors[idx] = updated;
  pushActivity(db, 'doctor', `${updated.fullName} status updated to ${updated.status}.`);
  saveDatabase(db);
  res.json(updated);
});

app.delete('/api/doctors/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.doctors.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  const [removed] = db.doctors.splice(idx, 1);
  pushActivity(db, 'doctor', `Removed ${removed.fullName} from active doctor roster.`);
  saveDatabase(db);
  res.json({ deleted: true, id: removed.id });
});

// ---------- Appointments ----------
app.get('/api/appointments', (req: Request, res: Response) => {
  const db = loadDatabase();
  const doctorId = cleanString(req.query.doctorId, 40);
  const patientId = cleanString(req.query.patientId, 40);
  const date = cleanString(req.query.date, 20);
  const status = cleanString(req.query.status, 30);

  let results = [...db.appointments];
  if (doctorId) results = results.filter((a) => a.doctorId === doctorId);
  if (patientId) results = results.filter((a) => a.patientId === patientId);
  if (date && isIsoDate(date)) results = results.filter((a) => a.date === date);
  if (status && APPOINTMENT_STATUSES.includes(status as AppointmentStatus)) {
    results = results.filter((a) => a.status === status);
  }

  results.sort((a, b) => `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`));
  res.json(results);
});

app.post('/api/appointments', (req: Request, res: Response) => {
  const db = loadDatabase();
  const patientId = cleanString(req.body?.patientId, 40);
  const doctorId = cleanString(req.body?.doctorId, 40);
  const date = cleanString(req.body?.date, 20);
  const timeSlot = cleanString(req.body?.timeSlot, 10);
  const visitTypeInput = cleanString(req.body?.visitType, 30) as VisitType;
  const visitType: VisitType = VISIT_TYPES.includes(visitTypeInput) ? visitTypeInput : 'Consultation';
  const reason = cleanString(req.body?.reason, 300);
  const notes = cleanString(req.body?.notes, 500);

  const patient = db.patients.find((p) => p.id === patientId);
  const doctor = db.doctors.find((d) => d.id === doctorId);
  if (!patient || !doctor) {
    res.status(400).json({ error: 'Valid patient and doctor must be selected.' });
    return;
  }
  if (!date || !isIsoDate(date) || !timeSlot || !/^\d{2}:\d{2}$/.test(timeSlot)) {
    res.status(400).json({ error: 'Valid appointment date and time slot are required.' });
    return;
  }
  if (!reason) {
    res.status(400).json({ error: 'Please provide a reason for the visit.' });
    return;
  }

  const conflict = db.appointments.find(
    (a) =>
      a.doctorId === doctorId &&
      a.date === date &&
      a.timeSlot === timeSlot &&
      a.status !== 'Cancelled'
  );
  if (conflict) {
    res.status(409).json({
      error: `${doctor.fullName} is already booked on ${date} at ${timeSlot}. Please choose another slot.`,
    });
    return;
  }

  const newAppointment: Appointment = {
    id: `apt-${randomUUID().slice(0, 8)}`,
    code: nextSequentialCode('APT', db.appointments.map((a) => a.code), 8110),
    patientId: patient.id,
    doctorId: doctor.id,
    department: doctor.department,
    date,
    timeSlot,
    visitType,
    reason,
    status: 'Scheduled',
    notes,
    createdAt: getTodayIsoDate(),
  };

  db.appointments.unshift(newAppointment);
  pushActivity(
    db,
    'appointment',
    `Booked ${patient.fullName} with ${doctor.fullName} for ${date} at ${timeSlot}.`
  );
  saveDatabase(db);
  res.status(201).json(newAppointment);
});

app.patch('/api/appointments/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.appointments.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const current = db.appointments[idx];
  const nextStatus = cleanString(req.body?.status, 30) as AppointmentStatus;
  const nextDate = cleanString(req.body?.date, 20);
  const nextTime = cleanString(req.body?.timeSlot, 10);

  const effectiveDate = nextDate && isIsoDate(nextDate) ? nextDate : current.date;
  const effectiveTime = nextTime && /^\d{2}:\d{2}$/.test(nextTime) ? nextTime : current.timeSlot;
  const effectiveStatus = APPOINTMENT_STATUSES.includes(nextStatus) ? nextStatus : current.status;

  if (
    effectiveStatus !== 'Cancelled' &&
    (effectiveDate !== current.date || effectiveTime !== current.timeSlot)
  ) {
    const conflict = db.appointments.find(
      (a) =>
        a.id !== current.id &&
        a.doctorId === current.doctorId &&
        a.date === effectiveDate &&
        a.timeSlot === effectiveTime &&
        a.status !== 'Cancelled'
    );
    if (conflict) {
      res.status(409).json({ error: 'Selected date and time slot is already booked.' });
      return;
    }
  }

  const updated: Appointment = {
    ...current,
    date: effectiveDate,
    timeSlot: effectiveTime,
    status: effectiveStatus,
    notes: req.body?.notes !== undefined ? cleanString(req.body.notes, 500) : current.notes,
  };

  db.appointments[idx] = updated;
  const patientName = db.patients.find((p) => p.id === updated.patientId)?.fullName ?? 'Patient';
  pushActivity(db, 'appointment', `Appointment ${updated.code} (${patientName}) marked ${updated.status}.`);
  saveDatabase(db);
  res.json(updated);
});

app.delete('/api/appointments/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.appointments.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  const [removed] = db.appointments.splice(idx, 1);
  pushActivity(db, 'appointment', `Deleted appointment ${removed.code}.`);
  saveDatabase(db);
  res.json({ deleted: true, id: removed.id });
});

// ---------- Medical Records ----------
app.get('/api/records', (req: Request, res: Response) => {
  const db = loadDatabase();
  const patientId = cleanString(req.query.patientId, 40);
  const doctorId = cleanString(req.query.doctorId, 40);

  let results = [...db.records];
  if (patientId) results = results.filter((r) => r.patientId === patientId);
  if (doctorId) results = results.filter((r) => r.doctorId === doctorId);
  results.sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  res.json(results);
});

app.post('/api/records', (req: Request, res: Response) => {
  const db = loadDatabase();
  const patientId = cleanString(req.body?.patientId, 40);
  const doctorId = cleanString(req.body?.doctorId, 40);
  const appointmentIdRaw = cleanString(req.body?.appointmentId, 40);
  const appointmentId = appointmentIdRaw || null;
  const visitDateRaw = cleanString(req.body?.visitDate, 20);
  const visitDate = visitDateRaw && isIsoDate(visitDateRaw) ? visitDateRaw : getTodayIsoDate();
  const chiefComplaint = cleanString(req.body?.chiefComplaint, 300);
  const diagnosis = cleanString(req.body?.diagnosis, 240);
  const treatmentPlan = cleanString(req.body?.treatmentPlan, 1000);
  const labSummary = cleanString(req.body?.labSummary, 500);
  const followUpRaw = cleanString(req.body?.followUpDate, 20);
  const followUpDate = followUpRaw && isIsoDate(followUpRaw) ? followUpRaw : null;

  const patient = db.patients.find((p) => p.id === patientId);
  const doctor = db.doctors.find((d) => d.id === doctorId);
  if (!patient || !doctor) {
    res.status(400).json({ error: 'Valid patient and attending doctor are required.' });
    return;
  }
  if (!diagnosis || !treatmentPlan) {
    res.status(400).json({ error: 'Diagnosis and treatment plan are required.' });
    return;
  }

  const rawRx = Array.isArray(req.body?.prescriptions) ? req.body.prescriptions : [];
  const prescriptions: PrescriptionItem[] = rawRx
    .slice(0, 15)
    .map((item: Record<string, unknown>) => ({
      medication: cleanString(item?.medication, 120),
      dosage: cleanString(item?.dosage, 60),
      frequency: cleanString(item?.frequency, 80),
      duration: cleanString(item?.duration, 60),
    }))
    .filter((rx: PrescriptionItem) => rx.medication.length > 0);

  const newRecord: MedicalRecord = {
    id: `rec-${randomUUID().slice(0, 8)}`,
    code: nextSequentialCode('MR', db.records.map((r) => r.code), 5011),
    patientId: patient.id,
    doctorId: doctor.id,
    appointmentId,
    visitDate,
    chiefComplaint: chiefComplaint || 'Routine evaluation',
    diagnosis,
    treatmentPlan,
    labSummary: labSummary || 'No laboratory results attached.',
    followUpDate,
    vitals: {
      bloodPressure: cleanString(req.body?.vitals?.bloodPressure, 30) || '120/80 mmHg',
      heartRate: cleanString(req.body?.vitals?.heartRate, 30) || '72 bpm',
      temperature: cleanString(req.body?.vitals?.temperature, 30) || '36.6 °C',
      oxygenSaturation: cleanString(req.body?.vitals?.oxygenSaturation, 30) || '98%',
    },
    prescriptions,
    createdAt: new Date().toISOString(),
  };

  db.records.unshift(newRecord);

  // If tied to an appointment, mark it completed automatically
  if (appointmentId) {
    const apt = db.appointments.find((a) => a.id === appointmentId);
    if (apt && apt.status !== 'Cancelled') {
      apt.status = 'Completed';
    }
  }

  pushActivity(db, 'record', `${doctor.fullName} added medical record ${newRecord.code} for ${patient.fullName}.`);
  saveDatabase(db);
  res.status(201).json(newRecord);
});

app.delete('/api/records/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.records.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Medical record not found.' });
    return;
  }
  const [removed] = db.records.splice(idx, 1);
  pushActivity(db, 'record', `Deleted medical record ${removed.code}.`);
  saveDatabase(db);
  res.json({ deleted: true, id: removed.id });
});

// ---------- Billing & Invoices ----------
app.get('/api/invoices', (req: Request, res: Response) => {
  const db = loadDatabase();
  const today = getTodayIsoDate();
  const statusFilter = cleanString(req.query.status, 20);
  const patientId = cleanString(req.query.patientId, 40);

  let results = db.invoices.map((inv) => recomputeInvoice(inv, today));
  if (patientId) results = results.filter((inv) => inv.patientId === patientId);
  if (statusFilter && ['Pending', 'Partial', 'Paid', 'Overdue'].includes(statusFilter)) {
    results = results.filter((inv) => inv.status === statusFilter);
  }
  results.sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  res.json(results);
});

app.post('/api/invoices', (req: Request, res: Response) => {
  const db = loadDatabase();
  const today = getTodayIsoDate();
  const patientId = cleanString(req.body?.patientId, 40);
  const appointmentId = cleanString(req.body?.appointmentId, 40) || null;
  const dueDateRaw = cleanString(req.body?.dueDate, 20);
  const dueDate = dueDateRaw && isIsoDate(dueDateRaw) ? dueDateRaw : today;
  const taxRate = Number(req.body?.taxRate ?? 5);
  const discount = Number(req.body?.discount ?? 0);
  const notes = cleanString(req.body?.notes, 400);

  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) {
    res.status(400).json({ error: 'Valid patient is required.' });
    return;
  }
  if (!isValidNumber(taxRate, 0, 30) || !isValidNumber(discount, 0, 100000)) {
    res.status(400).json({ error: 'Tax rate and discount must be valid non-negative numbers.' });
    return;
  }

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const items: InvoiceLineItem[] = rawItems
    .slice(0, 20)
    .map((item: Record<string, unknown>) => {
      const cat = cleanString(item?.category, 30) as InvoiceCategory;
      const quantity = Number(item?.quantity);
      const unitPrice = Number(item?.unitPrice);
      return {
        description: cleanString(item?.description, 160),
        category: INVOICE_CATEGORIES.includes(cat) ? cat : 'Consultation',
        quantity: isValidNumber(quantity, 1, 999) ? Math.round(quantity) : 0,
        unitPrice: isValidNumber(unitPrice, 0, 100000) ? roundCurrency(unitPrice) : -1,
      };
    })
    .filter((it: InvoiceLineItem) => it.description.length > 0 && it.quantity > 0 && it.unitPrice >= 0);

  if (items.length === 0) {
    res.status(400).json({ error: 'Add at least one valid billing line item.' });
    return;
  }

  const baseInvoice: Invoice = {
    id: `inv-${randomUUID().slice(0, 8)}`,
    invoiceNumber: nextSequentialCode('INV-2027', db.invoices.map((i) => i.invoiceNumber), 106),
    patientId: patient.id,
    appointmentId,
    issueDate: today,
    dueDate,
    items,
    subtotal: 0,
    taxRate: roundCurrency(taxRate),
    taxAmount: 0,
    discount: roundCurrency(discount),
    total: 0,
    amountPaid: 0,
    balanceDue: 0,
    status: 'Pending',
    payments: [],
    notes,
    createdAt: new Date().toISOString(),
  };

  const finalInvoice = recomputeInvoice(baseInvoice, today);
  db.invoices.unshift(finalInvoice);
  pushActivity(
    db,
    'billing',
    `Issued invoice ${finalInvoice.invoiceNumber} ($${finalInvoice.total.toFixed(2)}) for ${patient.fullName}.`
  );
  saveDatabase(db);
  res.status(201).json(finalInvoice);
});

app.post('/api/invoices/:id/payments', (req: Request, res: Response) => {
  const db = loadDatabase();
  const today = getTodayIsoDate();
  const idx = db.invoices.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }

  const current = recomputeInvoice(db.invoices[idx], today);
  const amount = Number(req.body?.amount);
  const methodInput = cleanString(req.body?.method, 30) as PaymentMethod;
  const method: PaymentMethod = PAYMENT_METHODS.includes(methodInput) ? methodInput : 'Card';
  const reference = cleanString(req.body?.reference, 80) || `PAY-${Date.now().toString().slice(-6)}`;

  if (!isValidNumber(amount, 0.01, current.balanceDue + 0.01)) {
    res.status(400).json({
      error: `Payment amount must be between $0.01 and $${current.balanceDue.toFixed(2)}.`,
    });
    return;
  }

  const appliedAmount = roundCurrency(Math.min(amount, current.balanceDue));
  current.payments.push({
    id: `pay-${randomUUID().slice(0, 8)}`,
    amount: appliedAmount,
    method,
    date: today,
    reference,
  });

  const updated = recomputeInvoice(current, today);
  db.invoices[idx] = updated;
  pushActivity(
    db,
    'billing',
    `Recorded $${appliedAmount.toFixed(2)} payment (${method}) on ${updated.invoiceNumber}.`
  );
  saveDatabase(db);
  res.json(updated);
});

app.delete('/api/invoices/:id', (req: Request, res: Response) => {
  const db = loadDatabase();
  const idx = db.invoices.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  const [removed] = db.invoices.splice(idx, 1);
  pushActivity(db, 'billing', `Deleted invoice ${removed.invoiceNumber}.`);
  saveDatabase(db);
  res.json({ deleted: true, id: removed.id });
});

// Reset sample hospital records (admin convenience)
app.post('/api/reset-demo', (_req: Request, res: Response) => {
  const fresh = resetDatabase();
  res.json({ reset: true, patients: fresh.patients.length, doctors: fresh.doctors.length });
});

// Reject unknown API endpoints cleanly
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Start server with Vite dev middleware or static dist serving
async function startServer(): Promise<void> {
  loadDatabase();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/src/assets', express.static(assetsDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Health server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Meridian Health server:', err);
  process.exit(1);
});
