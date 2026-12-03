import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Bell, CheckCircle2, Clock } from 'lucide-react';
import type { BusinessSettings, CalendarEvent, ContentDraft, Lead, PostAnalytic } from '../types.ts';
import type { NavTab } from './Layout.tsx';

export interface OverviewData {
  settings: BusinessSettings;
  aiConfigured: boolean;
  kpis: {
    totalProducts: number;
    lowStockCount: number;
    totalEnquiries: number;
    approvedOrdersCount: number;
    confirmedRevenue: number;
    totalReach: number;
    totalDms: number;
  };
  pendingDrafts: ContentDraft[];
  pendingLeads: Lead[];
  upcomingReminders: CalendarEvent[];
  analytics: PostAnalytic[];
}

interface OverviewDashboardProps {
  data: OverviewData | null;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onApproveDraft: (id: number) => Promise<void>;
  onApproveLead: (id: number, amount: number) => Promise<void>;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  data,
  loading,
  onNavigate,
  onApproveDraft,
  onApproveLead,
}) => {
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('monthly');
  const [busyId, setBusyId] = useState<string | null>(null);

  const chartData = useMemo(() => {
    if (!data?.analytics) return [];
    const sorted = [...data.analytics].sort((a, b) => a.posted_date.localeCompare(b.posted_date));
    if (timeframe === 'weekly') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 10);
      const cutoffStr = cutoff.toISOString().slice(0, 10);
      const recent = sorted.filter((a) => a.posted_date >= cutoffStr);
      const source = recent.length > 0 ? recent : sorted.slice(-3);
      return source.map((item) => ({
        label: item.posted_date.slice(5),
        title: item.post_title,
        reach: item.reach,
        engagement: item.likes + item.saves,
        dms: item.dms,
      }));
    }
    return sorted.map((item) => ({
      label: item.posted_date.slice(5),
      title: item.post_title,
      reach: item.reach,
      engagement: item.likes + item.saves,
      dms: item.dms,
    }));
  }, [data, timeframe]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-[#111114] border border-zinc-800 animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-xl bg-[#111114] border border-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (!data) return null;

  const { kpis, settings, pendingDrafts, pendingLeads, upcomingReminders } = data;
  const currency = settings.currency_symbol || '₹';

  const handleDraftApprove = async (id: number) => {
    setBusyId(`draft-${id}`);
    try {
      await onApproveDraft(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleLeadApprove = async (lead: Lead) => {
    setBusyId(`lead-${lead.id}`);
    try {
      await onApproveLead(lead.id, lead.order_amount);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Business Growth Overview
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            {settings.tagline} · {settings.locality}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0"
          >
            Manage Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate('chatbot')}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            Open DM Chatbot
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Active Catalog</div>
          <div className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
            {kpis.totalProducts}
          </div>
          <div className="text-xs text-zinc-500 mt-2">
            {kpis.lowStockCount > 0 ? (
              <span className="text-amber-400">{kpis.lowStockCount} low or out of stock</span>
            ) : (
              'All items stocked'
            )}
          </div>
        </div>

        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Customer Enquiries</div>
          <div className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
            {kpis.totalEnquiries}
          </div>
          <div className="text-xs text-zinc-500 mt-2">
            {pendingLeads.length} awaiting owner review
          </div>
        </div>

        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Approved Orders</div>
          <div className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
            {kpis.approvedOrdersCount}
          </div>
          <div className="text-xs text-emerald-400 font-mono tabular-nums mt-2">
            {currency}
            {kpis.confirmedRevenue.toLocaleString()} confirmed
          </div>
        </div>

        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-400">Tracked Content Reach</div>
          <div className="font-mono text-2xl font-semibold text-white mt-2 tabular-nums">
            {kpis.totalReach.toLocaleString()}
          </div>
          <div className="text-xs text-zinc-500 font-mono tabular-nums mt-2">
            {kpis.totalDms} DMs logged
          </div>
        </div>
      </div>

      {/* Analytics Chart + Reminders Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Content Reach & Engagement
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Store-tracked post performance (Reach vs Likes + Saves)
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setTimeframe('weekly')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === 'weekly'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('monthly')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === 'monthly'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-sm text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
              <p>No post performance entries logged yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="mt-3 text-xs text-white underline underline-offset-4"
              >
                Log your first post result
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="label" stroke="#71717a" fontSize={12} tickLine={false} />
                  <YAxis stroke="#71717a" fontSize={12} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#3f3f46',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f4f4f5',
                    }}
                  />
                  <Bar dataKey="reach" name="Reach" fill="#f4f4f5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="engagement" name="Likes + Saves" fill="#71717a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Upcoming Reminders */}
        <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Upcoming Reminders</h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingReminders.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-zinc-500">
              <Bell className="w-5 h-5 mb-2 text-zinc-600" />
              <p>No active posting reminders.</p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {upcomingReminders.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-zinc-100 leading-snug">
                      {item.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-400 mt-1 font-mono tabular-nums">
                    <span>{item.content_type}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.scheduled_date.slice(5)} {item.scheduled_time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Owner Approval Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Content Drafts */}
        <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Content Awaiting Owner Approval
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                No post is marked ready without your review
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="text-xs text-zinc-400 hover:text-white whitespace-nowrap shrink-0"
            >
              Open Studio
            </button>
          </div>

          {pendingDrafts.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
              All saved content drafts have been reviewed.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {pendingDrafts.slice(0, 4).map((draft) => (
                <div key={draft.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs text-zinc-400">
                      {draft.platform} · {draft.language}
                      {draft.product_name ? ` · ${draft.product_name}` : ''}
                    </div>
                    <p className="text-sm text-zinc-200 mt-1 line-clamp-2">{draft.caption}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `draft-${draft.id}`}
                    onClick={() => handleDraftApprove(draft.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pending Customer Leads */}
        <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Leads Awaiting Order Confirmation
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Review customer enquiries before confirming orders
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('chatbot')}
              className="text-xs text-zinc-400 hover:text-white whitespace-nowrap shrink-0"
            >
              All Leads
            </button>
          </div>

          {pendingLeads.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
              No pending leads awaiting confirmation.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {pendingLeads.slice(0, 4).map((lead) => (
                <div key={lead.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">
                      {lead.customer_name}{' '}
                      <span className="font-mono text-xs text-zinc-400 font-normal">
                        · {lead.phone}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5 truncate">
                      {lead.product_interest} ·{' '}
                      <span className="font-mono tabular-nums text-zinc-200">
                        {currency}
                        {Number(lead.order_amount || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `lead-${lead.id}`}
                    onClick={() => handleLeadApprove(lead)}
                    className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Confirm Order
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
