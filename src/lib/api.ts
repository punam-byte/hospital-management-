import type {
  Appointment,
  AppointmentStatus,
  Doctor,
  DoctorStatus,
  HospitalOverview,
  Invoice,
  MedicalRecord,
  Patient,
  PatientStatus,
  PaymentMethod,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const api = {
  getOverview: () => requestJson<HospitalOverview>('/api/overview'),
  getPatients: () => requestJson<Patient[]>('/api/patients'),
  createPatient: (payload: Omit<Patient, 'id' | 'mrn' | 'registeredAt'>) =>
    requestJson<Patient>('/api/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePatient: (id: string, payload: Partial<Patient> & { status?: PatientStatus }) =>
    requestJson<Patient>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deletePatient: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDoctors: () => requestJson<Doctor[]>('/api/doctors'),
  createDoctor: (payload: Omit<Doctor, 'id' | 'code' | 'availableSlots' | 'avatarUrl'>) =>
    requestJson<Doctor>('/api/doctors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDoctor: (
    id: string,
    payload: { status?: DoctorStatus; room?: string; phone?: string; consultationFee?: number }
  ) =>
    requestJson<Doctor>(`/api/doctors/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteDoctor: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/doctors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAppointments: () => requestJson<Appointment[]>('/api/appointments'),
  createAppointment: (payload: {
    patientId: string;
    doctorId: string;
    date: string;
    timeSlot: string;
    visitType: Appointment['visitType'];
    reason: string;
    notes?: string;
  }) =>
    requestJson<Appointment>('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAppointment: (
    id: string,
    payload: { status?: AppointmentStatus; date?: string; timeSlot?: string; notes?: string }
  ) =>
    requestJson<Appointment>(`/api/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAppointment: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/appointments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getRecords: () => requestJson<MedicalRecord[]>('/api/records'),
  createRecord: (payload: Omit<MedicalRecord, 'id' | 'code' | 'createdAt'>) =>
    requestJson<MedicalRecord>('/api/records', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRecord: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getInvoices: () => requestJson<Invoice[]>('/api/invoices'),
  createInvoice: (payload: {
    patientId: string;
    appointmentId?: string | null;
    dueDate: string;
    taxRate: number;
    discount: number;
    notes: string;
    items: Invoice['items'];
  }) =>
    requestJson<Invoice>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordPayment: (
    id: string,
    payload: { amount: number; method: PaymentMethod; reference: string }
  ) =>
    requestJson<Invoice>(`/api/invoices/${encodeURIComponent(id)}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteInvoice: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  resetDemo: () =>
    requestJson<{ reset: boolean }>('/api/reset-demo', {
      method: 'POST',
    }),
};
