import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, RotateCcw, Send, Trash2, UserPlus } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { BusinessSettings, ChatMessage, Lead, Product } from '../types.ts';
import { ProductImage } from './ProductImage.tsx';

interface ChatbotLeadsProps {
  products: Product[];
  settings: BusinessSettings;
  onLeadsChanged: () => Promise<void>;
}

const SAMPLE_QUESTIONS = [
  'What is the price and material of your Silver Cuban chain?',
  'Is the Gold Figaro chain sweatproof for wedding wear?',
  'Do you sell solid 24K gold chains?',
  'How fast is delivery and is COD available?',
];

const LEAD_STATUSES = [
  'All',
  'New Enquiry',
  'Contacted',
  'Owner Approved Order',
  'Fulfilled',
  'Cancelled',
] as const;

export const ChatbotLeads: React.FC<ChatbotLeadsProps> = ({
  products,
  settings,
  onLeadsChanged,
}) => {
  const [subTab, setSubTab] = useState<'chatbot' | 'leads'>('chatbot');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMsg, setInputMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  // Lead Capture Form
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [selectedProdId, setSelectedProdId] = useState<string>(
    products[0] ? String(products[0].id) : ''
  );
  const [custNotes, setCustNotes] = useState('');
  const [leadSaving, setLeadSaving] = useState(false);
  const [leadSuccess, setLeadSuccess] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);

  // Leads Management
  const [leads, setLeads] = useState<Lead[]>([]);
  const [statusFilter, setStatusFilter] = useState<(typeof LEAD_STATUSES)[number]>('All');
  const [busyLeadId, setBusyLeadId] = useState<number | null>(null);

  const currency = settings.currency_symbol || '₹';

  const loadChat = async () => {
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>('/api/chat');
      setMessages(res.messages);
    } catch {
      // ignore
    }
  };

  const loadLeads = async () => {
    try {
      const res = await apiRequest<{ leads: Lead[] }>('/api/leads');
      setLeads(res.leads);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadChat();
    loadLeads();
  }, []);

  const productMap = useMemo(() => {
    const map = new Map<number, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const sendMessage = async (textToSend?: string) => {
    const msg = (textToSend ?? inputMsg).trim();
    if (!msg) return;
    setChatError(null);
    setChatNotice(null);
    if (!textToSend) setInputMsg('');
    setSending(true);

    try {
      const res = await apiRequest<{
        mode: 'live-ai' | 'demo';
        notice?: string;
        reply: string;
        matchedProducts: Product[];
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ sessionId: 'default-storefront', message: msg }),
      });
      if (res.notice) setChatNotice(res.notice);
      await loadChat();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Chatbot failed to reply.');
    } finally {
      setSending(false);
    }
  };

  const handleResetChat = async () => {
    await apiRequest('/api/chat?sessionId=default-storefront', { method: 'DELETE' });
    setMessages([]);
    setChatNotice(null);
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    setLeadSuccess(null);

    const digits = custPhone.replace(/\D/g, '');
    if (custName.trim().length < 2) {
      setLeadError('Please enter customer name (at least 2 characters).');
      return;
    }
    if (digits.length < 7 || digits.length > 15) {
      setLeadError('Enter a valid phone number (7 to 15 digits).');
      return;
    }
    const prod = products.find((p) => String(p.id) === selectedProdId) ?? null;
    if (!prod && custNotes.trim().length < 2) {
      setLeadError('Select a product or describe product interest.');
      return;
    }

    setLeadSaving(true);
    try {
      await apiRequest('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: custName.trim(),
          phone: custPhone.trim(),
          product_id: prod?.id ?? null,
          product_interest: prod ? prod.name : 'Custom Accessory Enquiry',
          source: 'AI DM Chatbot',
          notes: custNotes.trim(),
          order_amount: prod?.price ?? 0,
        }),
      });
      setCustName('');
      setCustPhone('');
      setCustNotes('');
      setLeadSuccess('Customer enquiry saved! Review and confirm the order in Lead Management.');
      await loadLeads();
      await onLeadsChanged();
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Failed to save enquiry.');
    } finally {
      setLeadSaving(false);
    }
  };

  const handleUpdateLeadStatus = async (lead: Lead, order_status: Lead['order_status']) => {
    setBusyLeadId(lead.id);
    try {
      await apiRequest(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status }),
      });
      await loadLeads();
      await onLeadsChanged();
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleDeleteLead = async (id: number) => {
    await apiRequest(`/api/leads/${id}`, { method: 'DELETE' });
    await loadLeads();
    await onLeadsChanged();
  };

  const filteredLeads = useMemo(() => {
    if (statusFilter === 'All') return leads;
    return leads.filter((l) => l.order_status === statusFilter);
  }, [leads, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            AI Customer DM Chatbot & Lead Capture
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Answers customer DMs strictly from your live SQLite catalog, captures enquiries, and requires owner confirmation for final orders
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111114] border border-zinc-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('chatbot')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'chatbot' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            DM Assistant & Capture
          </button>
          <button
            type="button"
            onClick={() => setSubTab('leads')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'leads' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Leads & Orders ({leads.length})
          </button>
        </div>
      </div>

      {subTab === 'chatbot' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Catalog-Grounded AI Chatbot */}
          <section className="lg:col-span-7 bg-[#111114] border border-zinc-800 rounded-xl flex flex-col h-[600px]">
            <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">
                  {settings.business_name} · DM Assistant
                </div>
                <div className="text-xs text-zinc-400">
                  Connected to {products.length} live products · Never invents specs or prices
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetChat}
                className="px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white border border-zinc-800 rounded-lg inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>

            {chatNotice && (
              <div className="px-5 py-2 text-[11px] text-zinc-300 bg-zinc-900 border-b border-zinc-800">
                {chatNotice}
              </div>
            )}
            {chatError && (
              <div className="px-5 py-2 text-xs text-rose-300 bg-rose-950/60 border-b border-rose-800">
                {chatError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
                  <MessageSquare className="w-7 h-7 text-zinc-500" />
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-white">
                      Test Your Catalog-Connected DM Bot
                    </div>
                    <p className="text-xs text-zinc-400">
                      Ask about price, material, stock, or delivery. Try asking about an unlisted item (like solid 24K gold) to verify it never fabricates answers.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q)}
                        className="px-3 py-1.5 text-xs bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600 rounded-lg text-left"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  let refIds: number[] = [];
                  if (m.referenced_products) {
                    try {
                      refIds = JSON.parse(m.referenced_products);
                    } catch {
                      refIds = [];
                    }
                  }
                  const matchedProds = refIds
                    .map((id) => productMap.get(id))
                    .filter((p): p is Product => Boolean(p));

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.sender === 'customer' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-line ${
                          m.sender === 'customer'
                            ? 'bg-white text-zinc-950'
                            : 'bg-zinc-900 border border-zinc-800 text-zinc-100'
                        }`}
                      >
                        {m.message}
                      </div>

                      {matchedProds.length > 0 && (
                        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-[90%]">
                          {matchedProds.map((prod) => (
                            <div
                              key={prod.id}
                              className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 flex items-center gap-2.5"
                            >
                              <ProductImage
                                src={prod.image_url}
                                alt={prod.name}
                                className="w-11 h-11 rounded object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-white truncate">
                                  {prod.name}
                                </div>
                                <div className="text-[11px] font-mono text-zinc-300 tabular-nums">
                                  {currency}
                                  {prod.price.toLocaleString()} · {prod.availability}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3.5 border-t border-zinc-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Ask about price, material, delivery, or stock..."
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
              />
              <button
                type="submit"
                disabled={sending || !inputMsg.trim()}
                className="px-4 py-2.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Replying...' : 'Send'}</span>
              </button>
            </form>
          </section>

          {/* Right: Customer Lead Capture Form */}
          <section className="lg:col-span-5 bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-zinc-300" />
              <h2 className="font-display text-base font-semibold text-white">
                Capture Customer Enquiry
              </h2>
            </div>
            <p className="text-xs text-zinc-400">
              Customers submit their contact details and product interest. Enquiries appear in Lead Management for owner order confirmation.
            </p>

            {leadError && (
              <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg">
                {leadError}
              </div>
            )}
            {leadSuccess && (
              <div className="p-3 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800 rounded-lg">
                {leadSuccess}
              </div>
            )}

            <form onSubmit={handleSubmitLead} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="e.g., Aman Sharma"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Phone / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Product Interest *
                </label>
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({currency}
                      {p.price.toLocaleString()} · {p.availability})
                    </option>
                  ))}
                  <option value="">Other / Custom Request</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Size / Delivery Notes
                </label>
                <textarea
                  rows={3}
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  placeholder="Preferred chain length (20/22 inch), ring size, or delivery locality..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <button
                type="submit"
                disabled={leadSaving}
                className="w-full py-2.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50"
              >
                {leadSaving ? 'Saving Enquiry...' : 'Submit Customer Enquiry'}
              </button>
            </form>
          </section>
        </div>
      ) : (
        /* Tab 2: Lead Management & Owner Confirmation */
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#111114] border border-zinc-800 rounded-lg overflow-x-auto w-fit max-w-full">
            {LEAD_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <section className="bg-[#111114] border border-zinc-800 rounded-xl overflow-hidden">
            {filteredLeads.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-500">
                No customer leads in this status filter.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800">
                {filteredLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-semibold text-white">
                          {lead.customer_name}
                        </span>
                        <span className="font-mono text-xs text-zinc-400">{lead.phone}</span>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            lead.order_status === 'Owner Approved Order' ||
                            lead.order_status === 'Fulfilled'
                              ? 'text-emerald-400'
                              : lead.order_status === 'Cancelled'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {lead.order_status}
                        </span>
                      </div>

                      <div className="text-xs text-zinc-300">
                        Interested in: <strong>{lead.product_interest}</strong> ·{' '}
                        <span className="font-mono tabular-nums">
                          {currency}
                          {Number(lead.order_amount || 0).toLocaleString()}
                        </span>{' '}
                        · Source: {lead.source}
                      </div>

                      {lead.notes && (
                        <div className="text-xs text-zinc-500">Note: {lead.notes}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {lead.order_status !== 'Owner Approved Order' &&
                        lead.order_status !== 'Fulfilled' &&
                        lead.order_status !== 'Cancelled' && (
                          <>
                            {lead.order_status === 'New Enquiry' && (
                              <button
                                type="button"
                                disabled={busyLeadId === lead.id}
                                onClick={() => handleUpdateLeadStatus(lead, 'Contacted')}
                                className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 whitespace-nowrap"
                              >
                                Mark Contacted
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyLeadId === lead.id}
                              onClick={() => handleUpdateLeadStatus(lead, 'Owner Approved Order')}
                              className="px-3.5 py-1.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Owner Confirm Order</span>
                            </button>
                          </>
                        )}

                      {lead.order_status === 'Owner Approved Order' && (
                        <button
                          type="button"
                          disabled={busyLeadId === lead.id}
                          onClick={() => handleUpdateLeadStatus(lead, 'Fulfilled')}
                          className="px-3.5 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 whitespace-nowrap"
                        >
                          Mark Dispatched
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteLead(lead.id)}
                        className="p-2 text-zinc-500 hover:text-rose-400 rounded-lg"
                        aria-label={`Delete lead ${lead.customer_name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
