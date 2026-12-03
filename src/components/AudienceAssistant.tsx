import React, { useEffect, useState } from 'react';
import { Check, Copy, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { AudienceProfile, BusinessSettings } from '../types.ts';

interface AudienceAssistantProps {
  settings: BusinessSettings;
}

const AGE_GROUPS = ['18–24', '20–32', '25–38', 'Wedding Grooms & Groomsmen (23–35)'];
const STYLES = [
  'Minimalist Streetwear',
  'Wedding & Festive Kurta Layering',
  'Smart Casual & Office',
  'Athleisure & Daily Wear',
];

export const AudienceAssistant: React.FC<AudienceAssistantProps> = ({ settings }) => {
  const [profiles, setProfiles] = useState<AudienceProfile[]>([]);
  const [ageGroup, setAgeGroup] = useState(AGE_GROUPS[1]);
  const [styleFocus, setStyleFocus] = useState(STYLES[0]);
  const [locality, setLocality] = useState(settings.locality || 'Bengaluru & Pan-India');
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadProfiles = async () => {
    try {
      const res = await apiRequest<{ profiles: AudienceProfile[] }>('/api/audience');
      setProfiles(res.profiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audience segments.');
    }
  };

  useEffect(() => {
    loadProfiles();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (locality.trim().length < 2) {
      setError('Enter a target city, neighborhood, or region.');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{
        mode: 'live-ai' | 'demo';
        notice?: string;
        profile: AudienceProfile;
      }>('/api/ai/audience', {
        method: 'POST',
        body: JSON.stringify({
          ageGroup,
          styleFocus,
          locality: locality.trim(),
        }),
      });
      if (res.notice) setNotice(res.notice);
      await loadProfiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate audience strategy.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyTags = async (id: number, tags: string) => {
    await navigator.clipboard.writeText(tags);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/audience/${id}`, { method: 'DELETE' });
    await loadProfiles();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Audience & Reach Assistant
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Expand beyond friends & family with targeted buyer personas, local hashtags, posting windows, and micro-influencer outreach playbooks
        </p>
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

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-white">
          Build Target Reach Segment
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Age Group</label>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            >
              {AGE_GROUPS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Style Focus</label>
            <select
              value={styleFocus}
              onChange={(e) => setStyleFocus(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            >
              {STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Target Locality / City
            </label>
            <input
              type="text"
              required
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g., Indiranagar Bengaluru, Mumbai"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-zinc-500">
            Provides discovery criteria and evergreen/seasonal strategies (no fabricated live social scraping).
          </span>
          <button
            type="submit"
            disabled={generating}
            className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{generating ? 'Building Strategy...' : 'Generate Reach Strategy'}</span>
          </button>
        </div>
      </form>

      {/* Saved Segments */}
      {profiles.length === 0 ? (
        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-10 text-center text-xs text-zinc-500">
          No audience segments generated yet. Use the form above to build your first target reach plan.
        </div>
      ) : (
        <div className="space-y-5">
          {profiles.map((profile) => (
            <article
              key={profile.id}
              className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {profile.segment_name}
                  </h3>
                  <div className="text-xs text-zinc-400 mt-1">
                    Age {profile.age_group} · {profile.style_focus} · {profile.locality}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(profile.id)}
                  className="p-2 text-zinc-500 hover:text-rose-400 rounded-lg"
                  aria-label="Delete segment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-medium text-zinc-400 mb-1">
                      Recommended Posting Windows
                    </div>
                    <p className="text-sm text-zinc-100 font-mono">{profile.best_times}</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-medium text-zinc-400">
                        Recommended Hashtag Stack
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyTags(profile.id, profile.recommended_hashtags)}
                        className="text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1"
                      >
                        {copiedId === profile.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === profile.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-xs font-mono text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-lg p-3 leading-relaxed">
                      {profile.recommended_hashtags}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-medium text-zinc-400 mb-1">
                      Local Micro-Influencer Discovery Playbook
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-line leading-relaxed">
                      {profile.micro_influencers}
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-zinc-400 mb-1">
                      Competitor Insights & Differentiation
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-line leading-relaxed">
                      {profile.competitor_notes}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
