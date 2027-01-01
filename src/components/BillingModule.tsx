import { useEffect, useMemo, useState } from 'react';
import { Plus, Printer, Receipt, Trash2, X } from 'lucide-react';
import type {
  Invoice,
  InvoiceCategory,
  InvoiceLineItem,
  InvoiceStatus,
  Patient,
  PaymentMethod,
} from '../types';
import { api } from '../lib/api';
import { formatCurrency, formatShortDate, getOffsetInputDate } from '../lib/format';
import { EmptyState, SlideOver, StatusLabel } from './SharedUI';

interface BillingModuleProps {
  invoices: Invoice[];
  patients: Patient[];
  onRefresh: () => Promise<void>;
  prefillPatientId?: string | null;
  prefillAppointmentId?: string | null;
  onClearPrefill?: () => void;
}

const CATEGORIES: InvoiceCategory[] = [
  'Consultation',
  'Laboratory',
  'Procedure',
  'Pharmacy',
  'Room & Care',
];
const PAYMENT_METHODS: PaymentMethod[] = ['Card', 'Insurance', 'Cash', 'Bank Transfer'];
const STATUS_FILTERS: Array<'All' | InvoiceStatus> = ['All', 'Pending', 'Partial', 'Paid', 'Overdue'];

export function BillingModule({
  invoices,
  patients,
  onRefresh,
  prefillPatientId,
  prefillAppointmentId,
  onClearPrefill,
}: BillingModuleProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Invoice form state
  const [patientId, setPatientId] = useState(patients[0]?.id ?? '');
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState(getOffsetInputDate(14));
  const [taxRate, setTaxRate] = useState(5);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { description: 'Specialist Consultation', category: 'Consultation', quantity: 1, unitPrice: 180 },
  ]);

  // Payment entry state
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Card');
  const [payReference, setPayReference] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillPatientId) {
      setPatientId(prefillPatientId);
      setAppointmentId(prefillAppointmentId ?? null);
      setShowCreate(true);
      onClearPrefill?.();
    }
  }, [prefillPatientId, prefillAppointmentId, onClearPrefill]);

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) map.set(p.id, p);
    return map;
  }, [patients]);

  const filtered = useMemo(
    () => invoices.filter((inv) => (statusFilter === 'All' ? true : inv.status === statusFilter)),
    [invoices, statusFilter]
  );

  const selectedInvoice = invoices.find((i) => i.id === selectedId) ?? null;

  const totals = useMemo(() => {
    const collected = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);
    const outstanding = invoices.reduce((sum, inv) => sum + inv.balanceDue, 0);
    const overdue = invoices
      .filter((inv) => inv.status === 'Overdue')
      .reduce((sum, inv) => sum + inv.balanceDue, 0);
    return { collected, outstanding, overdue };
  }, [invoices]);

  const formSubtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const formTax = formSubtotal * (taxRate / 100);
  const formTotal = Math.max(0, formSubtotal + formTax - discount);

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const validItems = items.filter((it) => it.description.trim().length > 0 && it.quantity > 0);
    if (!patientId || validItems.length === 0) {
      setError('Select a patient and include at least one valid line item.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createInvoice({
        patientId,
        appointmentId,
        dueDate,
        taxRate,
        discount,
        notes: notes.trim(),
        items: validItems,
      });
      setShowCreate(false);
      setAppointmentId(null);
      setNotes('');
      setDiscount(0);
      setItems([
        { description: 'Specialist Consultation', category: 'Consultation', quantity: 1, unitPrice: 180 },
      ]);
      await onRefresh();
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create invoice.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice) return;
    setPayError(null);
    const numeric = Number(payAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPayError('Enter a valid payment amount greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await api.recordPayment(selectedInvoice.id, {
        amount: numeric,
        method: payMethod,
        reference: payReference.trim() || `PAY-${Date.now().toString().slice(-6)}`,
      });
      setPayAmount('');
      setPayReference('');
      await onRefresh();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteInvoice(id: string) {
    try {
      await api.deleteInvoice(id);
      if (selectedId === id) setSelectedId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete invoice.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-[#DFE5E5] bg-white px-5 py-4">
          <div className="text-xs text-[#708284]">Collected Revenue</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#15803D] tabular-nums">
            {formatCurrency(totals.collected)}
          </div>
          <div className="mt-0.5 text-xs text-[#708284]">
            {invoices.filter((i) => i.status === 'Paid').length} invoices paid in full
          </div>
        </div>
        <div className="rounded-md border border-[#DFE5E5] bg-white px-5 py-4">
          <div className="text-xs text-[#708284]">Outstanding Balance</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#0F1F20] tabular-nums">
            {formatCurrency(totals.outstanding)}
          </div>
          <div className="mt-0.5 text-xs text-[#708284]">
            {invoices.filter((i) => i.balanceDue > 0).length} open invoices awaiting settlement
          </div>
        </div>
        <div className="rounded-md border border-[#DFE5E5] bg-white px-5 py-4">
          <div className="text-xs text-[#708284]">Overdue Receivables</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">
            {formatCurrency(totals.overdue)}
          </div>
          <div className="mt-0.5 text-xs text-[#708284]">
            {invoices.filter((i) => i.status === 'Overdue').length} invoices past due date
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter invoices by status"
          className="flex items-center gap-1 rounded-md bg-[#EAEFEF] p-1 w-fit overflow-x-auto"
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

        <button
          type="button"
          onClick={() => {
            setError(null);
            if (!patientId && patients[0]) setPatientId(patients[0].id);
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap shrink-0"
        >
          <Receipt className="h-4 w-4" />
          New Invoice
        </button>
      </div>

      {/* Invoices Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No invoices match this filter"
          description="Create an itemized bill for consultations, lab diagnostics, pharmacy items, or inpatient care."
          actionLabel="New Invoice"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#DFE5E5] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DFE5E5] bg-[#FAFCFC] text-xs font-medium text-[#4C5F61]">
                <th className="px-5 py-3">Invoice</th>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Due Date</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Paid</th>
                <th className="px-5 py-3 text-right">Balance Due</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFEF]">
              {filtered.map((inv) => {
                const patient = patientMap.get(inv.patientId);
                return (
                  <tr
                    key={inv.id}
                    onClick={() => {
                      setPayError(null);
                      setPayAmount(inv.balanceDue > 0 ? inv.balanceDue.toFixed(2) : '');
                      setSelectedId(inv.id);
                    }}
                    className="cursor-pointer hover:bg-[#F5F8F8] transition-colors"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-[#0F1F20] tabular-nums whitespace-nowrap">
                      {inv.invoiceNumber}
                      <div className="mt-0.5 font-sans font-normal text-[#708284]">
                        Issued {formatShortDate(inv.issueDate)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#0F1F20]">
                        {patient?.fullName ?? 'Unknown Patient'}
                      </div>
                      <div className="mt-0.5 text-xs text-[#708284]">
                        {inv.items.length} line item{inv.items.length === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-[#4C5F61] tabular-nums whitespace-nowrap">
                      {formatShortDate(inv.dueDate)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-sm text-[#0F1F20] tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.total)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-sm text-[#15803D] tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.amountPaid)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-sm font-medium text-[#0F1F20] tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.balanceDue)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs">
                      <StatusLabel status={inv.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Invoice Detail & Payment Drawer */}
      <SlideOver
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedId(null)}
        title={selectedInvoice?.invoiceNumber ?? ''}
        subtitle={
          selectedInvoice
            ? `Issued ${formatShortDate(selectedInvoice.issueDate)} · Due ${formatShortDate(selectedInvoice.dueDate)}`
            : undefined
        }
        widthClass="max-w-2xl"
      >
        {selectedInvoice && (() => {
          const patient = patientMap.get(selectedInvoice.patientId);
          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#0F1F20]">
                    {patient?.fullName ?? 'Unknown Patient'}
                  </div>
                  <div className="text-xs text-[#708284]">
                    {patient?.mrn ?? '—'} · {patient?.insuranceProvider ?? 'Self-Pay'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs mr-2">
                    <StatusLabel status={selectedInvoice.status} />
                  </span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DFE5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#0F1F20] hover:bg-[#F5F7F7]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteInvoice(selectedInvoice.id)}
                    aria-label="Delete invoice"
                    className="rounded-md border border-[#DFE5E5] p-1.5 text-[#B91C1C] hover:bg-[#FDF4F4]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Line Items */}
              <table className="w-full text-left text-sm border-y border-[#EAEFEF]">
                <thead>
                  <tr className="border-b border-[#EAEFEF] text-xs font-medium text-[#708284]">
                    <th className="py-2.5">Description</th>
                    <th className="py-2.5">Category</th>
                    <th className="py-2.5 text-right">Qty</th>
                    <th className="py-2.5 text-right">Unit</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFEF]">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 text-[#0F1F20]">{item.description}</td>
                      <td className="py-2.5 text-xs text-[#708284]">{item.category}</td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs tabular-nums">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs font-medium text-[#0F1F20] tabular-nums">
                        {formatCurrency(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals Breakdown */}
              <dl className="ml-auto w-full max-w-xs space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#4C5F61]">Subtotal</dt>
                  <dd className="font-mono tabular-nums">{formatCurrency(selectedInvoice.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#4C5F61]">Tax ({selectedInvoice.taxRate}%)</dt>
                  <dd className="font-mono tabular-nums">{formatCurrency(selectedInvoice.taxAmount)}</dd>
                </div>
                {selectedInvoice.discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-[#4C5F61]">Discount</dt>
                    <dd className="font-mono text-[#15803D] tabular-nums">
                      -{formatCurrency(selectedInvoice.discount)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#EAEFEF] pt-2 font-semibold text-[#0F1F20]">
                  <dt>Total</dt>
                  <dd className="font-mono tabular-nums">{formatCurrency(selectedInvoice.total)}</dd>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <dt>Amount Paid</dt>
                  <dd className="font-mono tabular-nums">
                    {formatCurrency(selectedInvoice.amountPaid)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#EAEFEF] pt-2 font-semibold text-[#0F1F20]">
                  <dt>Balance Due</dt>
                  <dd className="font-mono tabular-nums">
                    {formatCurrency(selectedInvoice.balanceDue)}
                  </dd>
                </div>
              </dl>

              {selectedInvoice.notes && (
                <p className="text-xs text-[#4C5F61] border-t border-[#EAEFEF] pt-4">
                  Note: {selectedInvoice.notes}
                </p>
              )}

              {/* Payment History */}
              <div className="border-t border-[#EAEFEF] pt-5">
                <h3 className="text-sm font-semibold text-[#0F1F20]">Payment History</h3>
                {selectedInvoice.payments.length === 0 ? (
                  <p className="mt-2 text-xs text-[#708284]">No payments recorded yet.</p>
                ) : (
                  <div className="mt-2 divide-y divide-[#EAEFEF]">
                    {selectedInvoice.payments.map((pay) => (
                      <div key={pay.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <span className="font-medium text-[#0F1F20]">{pay.method}</span>
                          <span className="mx-2 text-[#B8C4C5]">·</span>
                          <span className="font-mono text-[#708284]">{pay.reference}</span>
                          <span className="mx-2 text-[#B8C4C5]">·</span>
                          <span className="text-[#708284] tabular-nums">
                            {formatShortDate(pay.date)}
                          </span>
                        </div>
                        <span className="font-mono font-medium text-[#15803D] tabular-nums">
                          {formatCurrency(pay.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Record Payment Form */}
              {selectedInvoice.balanceDue > 0 && (
                <form
                  onSubmit={handleRecordPayment}
                  className="border-t border-[#EAEFEF] pt-5 space-y-3 no-print"
                >
                  <h3 className="text-sm font-semibold text-[#0F1F20]">Record Payment</h3>
                  {payError && (
                    <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-3 py-2 text-xs text-[#B91C1C]">
                      {payError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs text-[#4C5F61] mb-1">Amount (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={selectedInvoice.balanceDue}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#4C5F61] mb-1">Method</label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                        className="w-full rounded-md border border-[#DFE5E5] bg-white px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#4C5F61] mb-1">Reference</label>
                      <input
                        type="text"
                        placeholder="TXN / Claim ID"
                        value={payReference}
                        onChange={(e) => setPayReference(e.target.value)}
                        className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] disabled:opacity-60"
                    >
                      {submitting ? 'Applying...' : 'Apply Payment'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })()}
      </SlideOver>

      {/* New Invoice Slide-Over */}
      <SlideOver
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Hospital Invoice"
        subtitle="Totals, tax, and remaining balance are recalculated securely on save."
        widthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-5">
          {error && (
            <div className="rounded-md border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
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
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-[#EAEFEF] pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#0F1F20]">Treatment Charges</h3>
              <button
                type="button"
                onClick={() =>
                  setItems([
                    ...items,
                    { description: '', category: 'Laboratory', quantity: 1, unitPrice: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0B6B68] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Line Item
              </button>
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1.1fr_0.6fr_0.9fr_auto]"
                >
                  <input
                    type="text"
                    required
                    placeholder="Charge description"
                    value={item.description}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setItems(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2.5 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  />
                  <select
                    value={item.category}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], category: e.target.value as InvoiceCategory };
                      setItems(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] bg-white px-2 py-1.5 text-xs focus:border-[#0B6B68] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], quantity: Number(e.target.value) || 1 };
                      setItems(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#0B6B68] focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], unitPrice: Number(e.target.value) || 0 };
                      setItems(next);
                    }}
                    className="rounded-md border border-[#DFE5E5] px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#0B6B68] focus:outline-none"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      aria-label="Remove line item"
                      className="rounded-md p-1.5 text-[#708284] hover:text-[#B91C1C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 border-t border-[#EAEFEF] pt-4">
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1">Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="30"
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C5F61] mb-1">Discount ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="w-full rounded-md border border-[#DFE5E5] px-3 py-1.5 font-mono text-sm tabular-nums focus:border-[#0B6B68] focus:outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1 flex flex-col justify-end text-right">
              <div className="text-xs text-[#708284]">Estimated Total</div>
              <div className="font-mono text-xl font-semibold text-[#0F1F20] tabular-nums">
                {formatCurrency(formTotal)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4C5F61] mb-1.5">Billing Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Insurance submission details or payment instructions"
              className="w-full rounded-md border border-[#DFE5E5] px-3 py-2 text-sm focus:border-[#0B6B68] focus:outline-none"
            />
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
              {submitting ? 'Issuing...' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
