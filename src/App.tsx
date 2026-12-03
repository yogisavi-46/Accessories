import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api.ts';
import { AudienceAssistant } from './components/AudienceAssistant.tsx';
import { ChatbotLeads } from './components/ChatbotLeads.tsx';
import { ContentCalendar } from './components/ContentCalendar.tsx';
import { ContentStudio } from './components/ContentStudio.tsx';
import { InsightsAnalytics } from './components/InsightsAnalytics.tsx';
import { Layout, type NavTab } from './components/Layout.tsx';
import { OverviewDashboard, type OverviewData } from './components/OverviewDashboard.tsx';
import { ProductCatalog } from './components/ProductCatalog.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import type { BusinessSettings, Product } from './types.ts';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [studioProductId, setStudioProductId] = useState<number | null>(null);
  const [calendarPrefill, setCalendarPrefill] = useState<{
    title: string;
    platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
    caption: string;
    product_id: number | null;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ovRes, prodRes] = await Promise.all([
        apiRequest<OverviewData>('/api/overview'),
        apiRequest<{ products: Product[] }>('/api/products'),
      ]);
      setOverview(ovRes);
      setSettings(ovRes.settings);
      setAiConfigured(ovRes.aiConfigured);
      setProducts(prodRes.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleApproveDraft = async (id: number) => {
    await apiRequest(`/api/content-drafts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Approved' }),
    });
    await loadAll();
  };

  const handleApproveLead = async (id: number, amount: number) => {
    await apiRequest(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ order_status: 'Owner Approved Order', order_amount: amount }),
    });
    await loadAll();
  };

  const handleApplyInsightsToCalendar = async (insightsFocus: string) => {
    await apiRequest('/api/ai/calendar-plan', {
      method: 'POST',
      body: JSON.stringify({
        occasionFocus: 'Next Week Data-Backed Drop',
        insightsFocus,
        startDate: new Date().toISOString().slice(0, 10),
      }),
    });
    await loadAll();
    setActiveTab('calendar');
  };

  const pendingLeadCount = overview?.pendingLeads?.length ?? 0;

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      businessName={settings?.business_name ?? "Aurelius Men's Chains"}
      aiConfigured={aiConfigured}
      pendingCount={pendingLeadCount}
    >
      {error && (
        <div className="mb-6 p-4 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-xl flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-1 bg-rose-900/60 text-white rounded-md hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <OverviewDashboard
          data={overview}
          loading={loading}
          onNavigate={setActiveTab}
          onApproveDraft={handleApproveDraft}
          onApproveLead={handleApproveLead}
        />
      )}

      {activeTab === 'catalog' && settings && (
        <ProductCatalog
          products={products}
          settings={settings}
          onRefresh={loadAll}
          onCreateContentForProduct={(id) => {
            setStudioProductId(id);
            setActiveTab('studio');
          }}
        />
      )}

      {activeTab === 'studio' && settings && (
        <ContentStudio
          products={products}
          settings={settings}
          preselectedProductId={studioProductId}
          onDraftSaved={loadAll}
          onSendToCalendar={(payload) => {
            setCalendarPrefill(payload);
            setActiveTab('calendar');
          }}
        />
      )}

      {activeTab === 'calendar' && (
        <ContentCalendar
          products={products}
          prefillSlot={calendarPrefill}
          onClearPrefill={() => setCalendarPrefill(null)}
          onCalendarChanged={loadAll}
        />
      )}

      {activeTab === 'audience' && settings && <AudienceAssistant settings={settings} />}

      {activeTab === 'chatbot' && settings && (
        <ChatbotLeads products={products} settings={settings} onLeadsChanged={loadAll} />
      )}

      {activeTab === 'insights' && settings && (
        <InsightsAnalytics
          products={products}
          settings={settings}
          onApplyInsightsToCalendar={handleApplyInsightsToCalendar}
        />
      )}

      {activeTab === 'settings' && settings && (
        <SettingsView settings={settings} aiConfigured={aiConfigured} onSaved={loadAll} />
      )}
    </Layout>
  );
}
