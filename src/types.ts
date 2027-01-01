export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type Gender = 'Female' | 'Male' | 'Other';
export type PatientStatus = 'Active' | 'Admitted' | 'Discharged';

export interface Patient {
  id: string;
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  bloodGroup: BloodGroup;
  phone: string;
  email: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insuranceProvider: string;
  insurancePolicyNumber: string;
  allergies: string;
  status: PatientStatus;
  registeredAt: string;
}

export type DoctorStatus = 'Available' | 'In Consultation' | 'On Leave';

export interface Doctor {
  id: string;
  code: string;
  fullName: string;
  specialty: string;
  department: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  phone: string;
  email: string;
  room: string;
  scheduleDays: string[];
  availableSlots: string[];
  status: DoctorStatus;
  avatarUrl: string | null;
}

export type AppointmentStatus = 'Scheduled' | 'Checked In' | 'Completed' | 'Cancelled';
export type VisitType = 'Consultation' | 'Follow-up' | 'Checkup' | 'Emergency';

export interface Appointment {
  id: string;
  code: string;
  patientId: string;
  doctorId: string;
  department: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g., "09:30"
  visitType: VisitType;
  reason: string;
  status: AppointmentStatus;
  notes: string;
  createdAt: string;
}

export interface PrescriptionItem {
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface Vitals {
  bloodPressure: string;
  heartRate: string;
  temperature: string;
  oxygenSaturation: string;
}

export interface MedicalRecord {
  id: string;
  code: string;
  patientId: string;
  doctorId: string;
  appointmentId: string | null;
  visitDate: string; // YYYY-MM-DD
  chiefComplaint: string;
  diagnosis: string;
  treatmentPlan: string;
  labSummary: string;
  followUpDate: string | null;
  vitals: Vitals;
  prescriptions: PrescriptionItem[];
  createdAt: string;
}

export type InvoiceCategory = 'Consultation' | 'Laboratory' | 'Procedure' | 'Pharmacy' | 'Room & Care';
export type InvoiceStatus = 'Pending' | 'Partial' | 'Paid' | 'Overdue';
export type PaymentMethod = 'Card' | 'Insurance' | 'Cash' | 'Bank Transfer';

export interface InvoiceLineItem {
  description: string;
  category: InvoiceCategory;
  quantity: number;
  unitPrice: number;
}

export interface PaymentEntry {
  id: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  patientId: string;
  appointmentId: string | null;
  issueDate: string;
  dueDate: string;
  items: InvoiceLineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
  payments: PaymentEntry[];
  notes: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  type: 'patient' | 'appointment' | 'record' | 'billing' | 'doctor';
  summary: string;
  timestamp: string;
}

export interface HospitalDatabase {
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  records: MedicalRecord[];
  invoices: Invoice[];
  activities: ActivityEvent[];
}

export interface DepartmentSummary {
  department: string;
  doctorCount: number;
  appointmentCount: number;
  completedCount: number;
}

export interface HospitalOverview {
  totalPatients: number;
  admittedPatients: number;
  totalDoctors: number;
  availableDoctors: number;
  appointmentsToday: number;
  scheduledAppointments: number;
  completedAppointments: number;
  totalRecords: number;
  totalRevenueCollected: number;
  outstandingBalance: number;
  overdueInvoicesCount: number;
  departments: DepartmentSummary[];
  recentActivities: ActivityEvent[];
}

export type ModuleView =
  | 'overview'
  | 'patients'
  | 'doctors'
  | 'appointments'
  | 'records'
  | 'billing';
