import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { BusinessSettings } from '../types.ts';

interface SettingsViewProps {
  settings: BusinessSettings;
  aiConfigured: boolean;
  onSaved: () => Promise<void>;
}

const LOCAL_LANGUAGES = ['Hindi', 'Tamil', 'Marathi', 'Telugu', 'Kannada', 'Bengali', 'Gujarati', 'Spanish', 'Arabic'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  aiConfigured,
  onSaved,
}) => {
  const [form, setForm] = useState<BusinessSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    if (form.business_name.trim().length < 2) {
      setError('Business name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await onSaved();
      setSavedMsg('Business details and language preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Business Settings & Preferences
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Configure your store identity, local language for AI Content Studio, and delivery policy for the DM Chatbot
        </p>
      </div>

      {error && (
        <div className="p-3.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="p-3.5 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Business Name *
            </label>
            <input
              type="text"
              required
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Tagline
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              City / Locality
            </label>
            <input
              type="text"
              value={form.locality}
              onChange={(e) => setForm({ ...form, locality: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Currency Symbol
            </label>
            <input
              type="text"
              value={form.currency_symbol}
              onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Local Language (AI Studio)
            </label>
            <select
              value={form.local_language}
              onChange={(e) => setForm({ ...form, local_language: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            >
              {LOCAL_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              WhatsApp Number
            </label>
            <input
              type="text"
              value={form.whatsapp_number}
              onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Instagram Handle
            </label>
            <input
              type="text"
              value={form.instagram_handle}
              onChange={(e) => setForm({ ...form, instagram_handle: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Delivery & COD Policy (Used strictly by Customer DM Chatbot)
          </label>
          <textarea
            rows={3}
            value={form.delivery_policy}
            onChange={(e) => setForm({ ...form, delivery_policy: e.target.value })}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Honest API & Mode Status */}
      <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-3 text-xs text-zinc-300">
        <h2 className="font-display text-base font-semibold text-white">
          AI & Integration Boundaries
        </h2>
        <p>
          <strong>Gemini AI Status:</strong>{' '}
          {aiConfigured ? (
            <span className="text-emerald-400">
              Live Gemini API active via server environment variable.
            </span>
          ) : (
            <span className="text-amber-400">
              Demo Mode active. Configure GEMINI_API_KEY in Secrets to enable live Gemini generation.
            </span>
          )}
        </p>
        <p className="text-zinc-400">
          <strong>Manual Social Publishing & Analytics:</strong> To protect your brand and avoid faking external social metrics, content requires owner approval in Content Studio or Calendar and is copied/downloaded for manual posting. Post performance metrics in Insights are logged directly from your store records.
        </p>
      </section>
    </div>
  );
};
