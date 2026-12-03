import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarPlus, Plus, Sparkles, Star, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { BusinessSettings, CustomerReview, Lead, PostAnalytic, Product } from '../types.ts';

interface InsightsAnalyticsProps {
  products: Product[];
  settings: BusinessSettings;
  onApplyInsightsToCalendar: (insightsFocus: string) => Promise<void>;
}

export const InsightsAnalytics: React.FC<InsightsAnalyticsProps> = ({
  products,
  settings,
  onApplyInsightsToCalendar,
}) => {
  const [analytics, setAnalytics] = useState<PostAnalytic[]>([]);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // AI Report State
  const [report, setReport] = useState<{
    weekly_summary: string;
    promote_next_week: string;
    restock_suggestions: string;
    calendar_improvements: string;
  } | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [applyingCalendar, setApplyingCalendar] = useState(false);

  // Log Post Form
  const [postTitle, setPostTitle] = useState('');
  const [platform, setPlatform] = useState<'Instagram' | 'WhatsApp' | 'Facebook Marketplace'>('Instagram');
  const [contentType, setContentType] = useState<'Post' | 'Reel' | 'Offer'>('Reel');
  const [productId, setProductId] = useState<string>(products[0] ? String(products[0].id) : '');
  const [reach, setReach] = useState('1500');
  const [likes, setLikes] = useState('120');
  const [saves, setSaves] = useState('45');
  const [dms, setDms] = useState('14');

  // Add Review Form
  const [revName, setRevName] = useState('');
  const [revProdId, setRevProdId] = useState<string>(products[0] ? String(products[0].id) : '');
  const [revRating, setRevRating] = useState('5');
  const [revComment, setRevComment] = useState('');

  const loadData = async () => {
    try {
      const [anRes, leadRes] = await Promise.all([
        apiRequest<{ analytics: PostAnalytic[]; reviews: CustomerReview[] }>('/api/analytics'),
        apiRequest<{ leads: Lead[] }>('/api/leads'),
      ]);
      setAnalytics(anRes.analytics);
      setReviews(anRes.reviews);
      setLeads(leadRes.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const bestPost = useMemo(() => {
    if (analytics.length === 0) return null;
    return [...analytics].sort((a, b) => b.reach + b.dms * 25 - (a.reach + a.dms * 25))[0];
  }, [analytics]);

  const productInterestData = useMemo(() => {
    return products.map((p) => {
      const enquiries = leads.filter((l) => l.product_id === p.id).length;
      const postDms = analytics
        .filter((a) => a.product_id === p.id)
        .reduce((s, a) => s + a.dms, 0);
      return {
        name: p.name.split(' ').slice(0, 2).join(' '),
        enquiries: enquiries + postDms,
        stock: p.stock_qty,
      };
    });
  }, [products, leads, analytics]);

  const handleAddPostLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (postTitle.trim().length < 2) {
      setError('Post title is required.');
      return;
    }
    try {
      await apiRequest('/api/analytics', {
        method: 'POST',
        body: JSON.stringify({
          post_title: postTitle.trim(),
          platform,
          content_type: contentType,
          product_id: productId ? Number(productId) : null,
          posted_date: new Date().toISOString().slice(0, 10),
          reach: Number(reach),
          likes: Number(likes),
          saves: Number(saves),
          dms: Number(dms),
        }),
      });
      setPostTitle('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log post metrics.');
    }
  };

  const handleDeleteAnalytic = async (id: number) => {
    await apiRequest(`/api/analytics/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (revName.trim().length < 2 || revComment.trim().length < 3) {
      setError('Customer name and comment are required.');
      return;
    }
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: revName.trim(),
          product_id: revProdId ? Number(revProdId) : null,
          rating: Number(revRating),
          comment: revComment.trim(),
          platform: 'Customer Feedback',
        }),
      });
      setRevName('');
      setRevComment('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review.');
    }
  };

  const handleGenerateReport = async () => {
    setError(null);
    setNotice(null);
    setGeneratingReport(true);
    try {
      const res = await apiRequest<{
        mode: 'live-ai' | 'demo';
        notice?: string;
        weekly_summary: string;
        promote_next_week: string;
        restock_suggestions: string;
        calendar_improvements: string;
      }>('/api/ai/insights', { method: 'POST' });

      setReport({
        weekly_summary: res.weekly_summary,
        promote_next_week: res.promote_next_week,
        restock_suggestions: res.restock_suggestions,
        calendar_improvements: res.calendar_improvements,
      });
      if (res.notice) setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI report.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleApplyToCalendar = async () => {
    if (!report) return;
    setApplyingCalendar(true);
    try {
      await onApplyInsightsToCalendar(`${report.promote_next_week} ${report.calendar_improvements}`);
    } finally {
      setApplyingCalendar(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            AI Insights & Recommendations
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Track post reach, likes, saves, DMs, product interest, customer reviews, and generate your next weekly plan
          </p>
        </div>

        <button
          type="button"
          disabled={generatingReport}
          onClick={handleGenerateReport}
          className="px-4 py-2.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{generatingReport ? 'Analyzing Data...' : 'Generate Weekly AI Report'}</span>
        </button>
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

      {/* AI Weekly Report Output */}
      {report && (
        <section className="bg-[#111114] border border-zinc-700 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Weekly Performance Report & Action Plan
              </h2>
              <p className="text-xs text-zinc-400">
                Generated from {settings.business_name} store metrics and customer feedback
              </p>
            </div>
            <button
              type="button"
              disabled={applyingCalendar}
              onClick={handleApplyToCalendar}
              className="px-3.5 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>{applyingCalendar ? 'Generating...' : 'Apply to Next Calendar'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
            <div className="space-y-1">
              <div className="text-xs font-medium text-zinc-400">Weekly Summary</div>
              <p className="text-zinc-200 leading-relaxed">{report.weekly_summary}</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-zinc-400">Promote Next Week</div>
              <p className="text-zinc-200 leading-relaxed">{report.promote_next_week}</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-zinc-400">What to Stock Next</div>
              <p className="text-zinc-200 leading-relaxed">{report.restock_suggestions}</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-zinc-400">Calendar Improvements</div>
              <p className="text-zinc-200 leading-relaxed">{report.calendar_improvements}</p>
            </div>
          </div>
        </section>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-white">
              Post Engagement & DMs
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Reach vs Saves & DMs across logged posts
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...analytics].reverse().map((a) => ({
                  name: a.post_title.split(' ').slice(0, 2).join(' '),
                  reach: a.reach,
                  saves: a.saves,
                  dms: a.dms,
                }))}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} />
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
                <Bar dataKey="saves" name="Saves" fill="#71717a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-white">
              Product Interest vs Available Stock
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Combined lead enquiries & post DMs against current stock
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productInterestData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} tickLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    borderColor: '#3f3f46',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f4f4f5',
                  }}
                />
                <Bar dataKey="enquiries" name="Interest (DMs + Leads)" fill="#f4f4f5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="stock" name="Stock Qty" fill="#52525b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Best Post Highlight + Log Post Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Tracked Post Performance Log
            </h2>
            {bestPost && (
              <span className="text-xs text-emerald-400">
                Top Post: {bestPost.post_title}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-400">
                  <th className="py-2.5 pr-3 font-medium">Post</th>
                  <th className="py-2.5 px-2 font-medium">Type</th>
                  <th className="py-2.5 px-2 font-medium text-right">Reach</th>
                  <th className="py-2.5 px-2 font-medium text-right">Likes</th>
                  <th className="py-2.5 px-2 font-medium text-right">Saves</th>
                  <th className="py-2.5 px-2 font-medium text-right">DMs</th>
                  <th className="py-2.5 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {analytics.map((row) => (
                  <tr key={row.id} className="hover:bg-zinc-900/40">
                    <td className="py-2.5 pr-3">
                      <div className="text-zinc-100 font-medium">{row.post_title}</div>
                      <div className="text-[11px] text-zinc-500">
                        {row.platform} · <span className="font-mono">{row.posted_date}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-zinc-300">{row.content_type}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-white">
                      {row.reach.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-300">
                      {row.likes}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-300">
                      {row.saves}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-400">
                      {row.dms}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteAnalytic(row.id)}
                        className="text-zinc-500 hover:text-rose-400 p-1"
                        aria-label="Delete post metric"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Log Post Form */}
        <section className="lg:col-span-5 bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">Log Post Results</h2>
          <p className="text-xs text-zinc-400">
            Enter real insights from your Instagram, WhatsApp, or Marketplace posts.
          </p>
          <form onSubmit={handleAddPostLog} className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Post Title *</label>
              <input
                type="text"
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="e.g., Silver Cuban Layering Reel"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Platform</label>
                <select
                  value={platform}
                  onChange={(e) =>
                    setPlatform(e.target.value as 'Instagram' | 'WhatsApp' | 'Facebook Marketplace')
                  }
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-white"
                >
                  <option value="Instagram">Instagram</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Facebook Marketplace">Marketplace</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Format</label>
                <select
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value as 'Post' | 'Reel' | 'Offer')}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-white"
                >
                  <option value="Reel">Reel</option>
                  <option value="Post">Post</option>
                  <option value="Offer">Offer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Product</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-white"
                >
                  <option value="">General</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Reach</label>
                <input
                  type="number"
                  min="0"
                  value={reach}
                  onChange={(e) => setReach(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Likes</label>
                <input
                  type="number"
                  min="0"
                  value={likes}
                  onChange={(e) => setLikes(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Saves</label>
                <input
                  type="number"
                  min="0"
                  value={saves}
                  onChange={(e) => setSaves(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">DMs</label>
                <input
                  type="number"
                  min="0"
                  value={dms}
                  onChange={(e) => setDms(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 text-xs font-medium bg-zinc-900 border border-zinc-700 text-white rounded-lg hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Post Performance</span>
            </button>
          </form>
        </section>
      </div>

      {/* Customer Reviews & Comments */}
      <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-base font-semibold text-white">
            Customer Reviews & Feedback
          </h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-zinc-500">No customer reviews logged yet.</p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {reviews.map((rev) => (
                <div key={rev.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white">
                      {rev.customer_name} ·{' '}
                      <span className="text-zinc-400 font-normal">
                        {rev.product_name || 'General'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-amber-400">
                      <Star className="w-3 h-3 fill-amber-400" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleAddReview} className="lg:col-span-5 space-y-3 border-t lg:border-t-0 lg:border-l border-zinc-800 pt-4 lg:pt-0 lg:pl-6">
          <h3 className="font-display text-sm font-semibold text-white">Store Customer Comment</h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={revName}
              onChange={(e) => setRevName(e.target.value)}
              placeholder="Customer name"
              className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
            />
            <select
              value={revRating}
              onChange={(e) => setRevRating(e.target.value)}
              className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>
          <select
            value={revProdId}
            onChange={(e) => setRevProdId(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            required
            value={revComment}
            onChange={(e) => setRevComment(e.target.value)}
            placeholder="Paste customer review or DM comment..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="w-full py-2 text-xs font-medium bg-zinc-900 border border-zinc-700 text-white rounded-lg hover:bg-zinc-800"
          >
            Save Customer Review
          </button>
        </form>
      </section>
    </div>
  );
};
