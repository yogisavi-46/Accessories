import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, CheckCircle2, Film, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { CalendarEvent, Product } from '../types.ts';

interface ContentCalendarProps {
  products: Product[];
  prefillSlot: {
    title: string;
    platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
    caption: string;
    product_id: number | null;
  } | null;
  onClearPrefill: () => void;
  onCalendarChanged: () => Promise<void>;
}

const OCCASIONS = [
  'Wedding & Festive Season',
  'Diwali / Eid Gifting Drop',
  'Weekend Streetwear Layering',
  'Valentine / Anniversary Gifting',
];

export const ContentCalendar: React.FC<ContentCalendarProps> = ({
  products,
  prefillSlot,
  onClearPrefill,
  onCalendarChanged,
}) => {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'All' | 'Post' | 'Reel' | 'Offer'>('All');
  const [occasionFocus, setOccasionFocus] = useState(OCCASIONS[0]);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<'Post' | 'Reel' | 'Offer'>('Post');
  const [formPlatform, setFormPlatform] = useState<'Instagram' | 'WhatsApp' | 'Facebook Marketplace'>('Instagram');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTime, setFormTime] = useState('19:30');
  const [formOccasion, setFormOccasion] = useState('Everyday Styling');
  const [formHook, setFormHook] = useState('');
  const [formScript, setFormScript] = useState('');
  const [formCaption, setFormCaption] = useState('');
  const [formProductId, setFormProductId] = useState<string>('');

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ events: CalendarEvent[] }>('/api/calendar');
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (prefillSlot) {
      setFormTitle(prefillSlot.title);
      setFormPlatform(prefillSlot.platform);
      setFormCaption(prefillSlot.caption);
      setFormProductId(prefillSlot.product_id ? String(prefillSlot.product_id) : '');
      setFormType('Post');
      setCreateOpen(true);
      onClearPrefill();
    }
  }, [prefillSlot, onClearPrefill]);

  const counts = useMemo(() => {
    const posts = events.filter((e) => e.content_type === 'Post').length;
    const reels = events.filter((e) => e.content_type === 'Reel').length;
    const offers = events.filter((e) => e.content_type === 'Offer').length;
    return { posts, reels, offers };
  }, [events]);

  const dueReminders = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    return events.filter(
      (e) =>
        e.reminder_enabled === 1 &&
        e.status !== 'Completed' &&
        (e.scheduled_date === today || e.scheduled_date === tomorrow)
    );
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (typeFilter === 'All') return events;
    return events.filter((e) => e.content_type === typeFilter);
  }, [events, typeFilter]);

  const handleGenerateWeeklyPlan = async () => {
    setError(null);
    setNotice(null);
    setGenerating(true);
    try {
      const res = await apiRequest<{
        mode: 'live-ai' | 'demo';
        notice?: string;
        events: CalendarEvent[];
      }>('/api/ai/calendar-plan', {
        method: 'POST',
        body: JSON.stringify({
          occasionFocus,
          startDate: new Date().toISOString().slice(0, 10),
        }),
      });
      if (res.notice) setNotice(res.notice);
      await loadEvents();
      await onCalendarChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate weekly plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (formTitle.trim().length < 2) {
      setError('Title is required.');
      return;
    }

    try {
      await apiRequest('/api/calendar', {
        method: 'POST',
        body: JSON.stringify({
          title: formTitle.trim(),
          content_type: formType,
          platform: formPlatform,
          scheduled_date: formDate,
          scheduled_time: formTime,
          occasion_tag: formOccasion,
          reel_hook: formHook,
          reel_script: formScript,
          caption: formCaption,
          reminder_enabled: true,
          status: 'Planned',
          product_id: formProductId ? Number(formProductId) : null,
        }),
      });
      setCreateOpen(false);
      setFormTitle('');
      setFormHook('');
      setFormScript('');
      setFormCaption('');
      await loadEvents();
      await onCalendarChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add calendar item.');
    }
  };

  const handleToggleReminder = async (ev: CalendarEvent) => {
    await apiRequest(`/api/calendar/${ev.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ reminder_enabled: ev.reminder_enabled === 1 ? false : true }),
    });
    await loadEvents();
    await onCalendarChanged();
  };

  const handleUpdateStatus = async (ev: CalendarEvent, status: 'Planned' | 'Approved' | 'Completed') => {
    const res = await apiRequest<{ event: CalendarEvent }>(`/api/calendar/${ev.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (selectedEvent?.id === ev.id) {
      setSelectedEvent(res.event);
    }
    await loadEvents();
    await onCalendarChanged();
  };

  const handleSaveDetailEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    await apiRequest(`/api/calendar/${selectedEvent.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: selectedEvent.title,
        scheduled_date: selectedEvent.scheduled_date,
        scheduled_time: selectedEvent.scheduled_time,
        reel_hook: selectedEvent.reel_hook,
        reel_script: selectedEvent.reel_script,
        caption: selectedEvent.caption,
        status: selectedEvent.status,
      }),
    });
    setSelectedEvent(null);
    await loadEvents();
    await onCalendarChanged();
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
    if (selectedEvent?.id === id) setSelectedEvent(null);
    await loadEvents();
    await onCalendarChanged();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            AI Content Calendar
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Weekly cadence planner (~3 Posts, 2 Reels, 1 Offer) with Reel scripts, seasonal promos, and reminders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={occasionFocus}
            onChange={(e) => setOccasionFocus(e.target.value)}
            className="bg-[#111114] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
          >
            {OCCASIONS.map((occ) => (
              <option key={occ} value={occ}>
                {occ}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateWeeklyPlan}
            className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{generating ? 'Planning Week...' : 'Generate Weekly Plan'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-3.5 py-2 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Slot</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3.5 text-xs text-zinc-300 bg-zinc-900 border border-zinc-700 rounded-lg">
          {notice}
        </div>
      )}

      {/* Active Due Reminders */}
      {dueReminders.length > 0 && (
        <div className="bg-[#111114] border border-zinc-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Bell className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-white">
                Posting Reminders Due (Today / Tomorrow)
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">
                {dueReminders.map((r) => `${r.title} (${r.scheduled_date} at ${r.scheduled_time})`).join(' · ')}
              </div>
            </div>
          </div>
          <span className="text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
            Manual posting with owner approval
          </span>
        </div>
      )}

      {/* Weekly Mix Summary & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-xs text-zinc-400 font-mono tabular-nums">
          <span>
            Posts: <strong className="text-white">{counts.posts}</strong> (target 3/wk)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Reels: <strong className="text-white">{counts.reels}</strong> (target 2/wk)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Offers: <strong className="text-white">{counts.offers}</strong> (target 1/wk)
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111114] border border-zinc-800 rounded-lg">
          {(['All', 'Post', 'Reel', 'Offer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === t ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Schedule List */}
      <section className="bg-[#111114] border border-zinc-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-zinc-500">Loading schedule...</div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-zinc-400">No scheduled items in this view.</p>
            <button
              type="button"
              onClick={handleGenerateWeeklyPlan}
              className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg"
            >
              Generate 6-Slot Weekly Plan
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-900/40 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
                    <span className="text-white font-semibold">{ev.scheduled_date}</span>
                    <span>{ev.scheduled_time}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-zinc-300">{ev.content_type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{ev.platform}</span>
                    {ev.occasion_tag && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans text-zinc-400">{ev.occasion_tag}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-sans font-medium ${
                        ev.status === 'Approved'
                          ? 'text-emerald-400'
                          : ev.status === 'Completed'
                            ? 'text-zinc-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-semibold text-white">{ev.title}</h3>

                  {ev.reel_hook && (
                    <p className="text-xs text-zinc-300">
                      <span className="text-zinc-500">Reel Hook:</span> {ev.reel_hook}
                    </p>
                  )}
                  {ev.caption && (
                    <p className="text-xs text-zinc-400 line-clamp-1">{ev.caption}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleReminder(ev)}
                    className={`p-2 rounded-lg border transition-colors ${
                      ev.reminder_enabled === 1
                        ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
                        : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'
                    }`}
                    title={ev.reminder_enabled === 1 ? 'Reminder enabled' : 'Reminder muted'}
                    aria-label="Toggle reminder"
                  >
                    {ev.reminder_enabled === 1 ? (
                      <Bell className="w-3.5 h-3.5" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{ev.content_type === 'Reel' ? 'Script & Edit' : 'Details'}</span>
                  </button>

                  {ev.status === 'Planned' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(ev, 'Approved')}
                      className="px-3 py-1.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  )}

                  {ev.status === 'Approved' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(ev, 'Completed')}
                      className="px-3 py-1.5 text-xs font-medium bg-zinc-800 text-zinc-200 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
                    >
                      Mark Posted
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(ev.id)}
                    className="p-2 text-zinc-500 hover:text-rose-400 rounded-lg"
                    aria-label={`Delete ${ev.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Event Detail & Reel Script Drawer Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {selectedEvent.content_type} Details & Script
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDetailEdits} className="p-6 space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Title</label>
                <input
                  type="text"
                  value={selectedEvent.title}
                  onChange={(e) => setSelectedEvent({ ...selectedEvent, title: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Date</label>
                  <input
                    type="date"
                    value={selectedEvent.scheduled_date}
                    onChange={(e) =>
                      setSelectedEvent({ ...selectedEvent, scheduled_date: e.target.value })
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Time</label>
                  <input
                    type="time"
                    value={selectedEvent.scheduled_time}
                    onChange={(e) =>
                      setSelectedEvent({ ...selectedEvent, scheduled_time: e.target.value })
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
              </div>

              {selectedEvent.content_type === 'Reel' && (
                <>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Reel Opening Hook</label>
                    <input
                      type="text"
                      value={selectedEvent.reel_hook}
                      onChange={(e) =>
                        setSelectedEvent({ ...selectedEvent, reel_hook: e.target.value })
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Short Shooting Script (30s)
                    </label>
                    <textarea
                      rows={4}
                      value={selectedEvent.reel_script}
                      onChange={(e) =>
                        setSelectedEvent({ ...selectedEvent, reel_script: e.target.value })
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Caption</label>
                <textarea
                  rows={3}
                  value={selectedEvent.caption}
                  onChange={(e) => setSelectedEvent({ ...selectedEvent, caption: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="px-4 py-2 text-xs text-zinc-400 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Slot Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Add Content Slot</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="p-6 space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Festive Cuban Link Reel"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Format</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as 'Post' | 'Reel' | 'Offer')}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    <option value="Post">Post</option>
                    <option value="Reel">Reel</option>
                    <option value="Offer">Offer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Platform</label>
                  <select
                    value={formPlatform}
                    onChange={(e) =>
                      setFormPlatform(
                        e.target.value as 'Instagram' | 'WhatsApp' | 'Facebook Marketplace'
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Facebook Marketplace">Facebook Marketplace</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Time</label>
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Occasion Tag</label>
                  <input
                    type="text"
                    value={formOccasion}
                    onChange={(e) => setFormOccasion(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Linked Product</label>
                  <select
                    value={formProductId}
                    onChange={(e) => setFormProductId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    <option value="">None</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formType === 'Reel' && (
                <>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Reel Hook</label>
                    <input
                      type="text"
                      value={formHook}
                      onChange={(e) => setFormHook(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Reel Script</label>
                    <textarea
                      rows={3}
                      value={formScript}
                      onChange={(e) => setFormScript(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Caption</label>
                <textarea
                  rows={3}
                  value={formCaption}
                  onChange={(e) => setFormCaption(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200"
                >
                  Add to Calendar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
