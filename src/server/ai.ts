import { GoogleGenAI, Type } from '@google/genai';
import type { BusinessSettings, Lead, PostAnalytic, Product, CustomerReview } from '../types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

export function isAiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || attempt === retries) {
        break;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function extractInlineImagePart(dataUrl?: string | null) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return {
    inlineData: {
      mimeType: match[1],
      data: match[2],
    },
  };
}

export interface GeneratedContentResult {
  mode: 'live-ai' | 'demo';
  notice?: string;
  english: {
    caption: string;
    description: string;
    hashtags: string;
  };
  localLanguage: {
    languageName: string;
    caption: string;
    description: string;
    hashtags: string;
  };
}

export async function generateContentCopy(params: {
  product: Product | null;
  customTopic: string;
  platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
  tone: string;
  settings: BusinessSettings;
  imageDataUrl?: string | null;
}): Promise<GeneratedContentResult> {
  const { product, customTopic, platform, tone, settings, imageDataUrl } = params;
  const localLang = settings.local_language || 'Hindi';

  if (!isAiConfigured()) {
    const title = product ? product.name : customTopic || 'Signature Men\'s Chain';
    const priceText = product ? `${settings.currency_symbol}${product.price.toLocaleString()}` : 'Special Drop Price';
    const matText = product ? product.material : '316L Surgical Stainless Steel';
    return {
      mode: 'demo',
      notice: `Demo Mode active (GEMINI_API_KEY not configured). Showing catalog-grounded ${platform} template in English & ${localLang}.`,
      english: {
        caption:
          platform === 'WhatsApp'
            ? `*${title}* — ${priceText}\nCrafted in ${matText}. Sweatproof daily wear with 24h dispatch from ${settings.locality}. Reply to reserve yours!`
            : platform === 'Facebook Marketplace'
              ? `${title} | ${matText} | ${priceText} — Brand new, tarnish-resistant men's accessory. Ready for pickup or fast delivery in ${settings.locality}.`
              : `Built for weight, built for every collar. The ${title} in ${matText} — ${priceText}. DM to order or reserve via WhatsApp.`,
        description: product
          ? `${product.description} Available now (${product.availability}) at ${priceText}. ${settings.delivery_policy}`
          : `Premium men's accessory crafted in ${matText}. ${settings.delivery_policy}`,
        hashtags: `#MensChains #MensAccessories #${settings.business_name.replace(/[^a-zA-Z0-9]/g, '')} #StreetwearStyle #DailyLinks`,
      },
      localLanguage: {
        languageName: localLang,
        caption: `[${localLang} Preview] ${title} (${matText}) — ${priceText}. Daily wear, sweatproof finish aur fast delivery ${settings.locality} mein. Order karne ke liye DM karein!`,
        description: `[${localLang} Preview] ${title} abhi stock mein hai (${priceText}). ${settings.delivery_policy}`,
        hashtags: `#MensFashionIndia #MensChainStyle #LocalStyle #WeddingAndFestiveLook`,
      },
    };
  }

  const ai = getAiClient();
  const promptText = `
You are an expert marketing copywriter for "${settings.business_name}" (${settings.tagline}), a small men's chains and accessories business in ${settings.locality}.
Generate ready-to-review social marketing copy for platform: ${platform}.
Tone: ${tone}.
Currency symbol: ${settings.currency_symbol}.
Local language requested: ${localLang} (write natural, conversational, culturally accurate ${localLang} script or widely used romanized/script mix suitable for local shoppers).

Product / Subject context:
${product ? `
- Name: ${product.name}
- Category: ${product.category}
- Price: ${settings.currency_symbol}${product.price}
- Material: ${product.material}
- Description: ${product.description}
- Availability: ${product.availability} (${product.stock_qty} units)
` : `- Custom Subject: ${customTopic}`}
- Delivery policy: ${settings.delivery_policy}

Rules:
- Never invent fake discounts, certifications, or specs not listed above.
- Tailor length and formatting to ${platform} (Instagram = punchy hook + CTA; WhatsApp = clear broadcast format with price & reply CTA; Facebook Marketplace = clear local listing headline + material + delivery).
- Provide both English and ${localLang} versions.
`;

  const imagePart = extractInlineImagePart(imageDataUrl);
  const contents = imagePart ? { parts: [imagePart, { text: promptText }] } : promptText;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            englishCaption: { type: Type.STRING },
            englishDescription: { type: Type.STRING },
            englishHashtags: { type: Type.STRING },
            localCaption: { type: Type.STRING },
            localDescription: { type: Type.STRING },
            localHashtags: { type: Type.STRING },
          },
          required: [
            'englishCaption',
            'englishDescription',
            'englishHashtags',
            'localCaption',
            'localDescription',
            'localHashtags',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim());
  return {
    mode: 'live-ai',
    english: {
      caption: parsed.englishCaption || '',
      description: parsed.englishDescription || '',
      hashtags: parsed.englishHashtags || '',
    },
    localLanguage: {
      languageName: localLang,
      caption: parsed.localCaption || '',
      description: parsed.localDescription || '',
      hashtags: parsed.localHashtags || '',
    },
  };
}

export interface GeneratedCalendarItem {
  title: string;
  content_type: 'Post' | 'Reel' | 'Offer';
  platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
  day_offset: number;
  scheduled_time: string;
  occasion_tag: string;
  reel_hook: string;
  reel_script: string;
  caption: string;
  product_id: number | null;
}

export async function generateWeeklyCalendarPlan(params: {
  products: Product[];
  settings: BusinessSettings;
  occasionFocus: string;
  insightsFocus: string;
}): Promise<{ mode: 'live-ai' | 'demo'; notice?: string; items: GeneratedCalendarItem[] }> {
  const { products, settings, occasionFocus, insightsFocus } = params;
  const firstProd = products[0] ?? null;
  const secondProd = products[1] ?? firstProd;
  const thirdProd = products[2] ?? firstProd;

  if (!isAiConfigured()) {
    return {
      mode: 'demo',
      notice: 'Demo Mode active (GEMINI_API_KEY not configured). Generated a structured 6-slot weekly plan (3 Posts, 2 Reels, 1 Offer).',
      items: [
        {
          title: `${firstProd?.name ?? 'Cuban Chain'} Daily Layering Reel`,
          content_type: 'Reel',
          platform: 'Instagram',
          day_offset: 0,
          scheduled_time: '19:30',
          occasion_tag: occasionFocus || 'Everyday Layering',
          reel_hook: 'One chain looks plain. Two lengths change the entire outfit.',
          reel_script: '0-3s: Fast clasp snap shot. 3-15s: Show 20" + 22" stacking distance over black tee. 15-25s: Sweatproof water splash proof. 25-30s: CTA "DM STACK for price".',
          caption: `Clean steel weight built for daily wear. ${firstProd ? `${settings.currency_symbol}${firstProd.price}` : ''} · DM to order.`,
          product_id: firstProd?.id ?? null,
        },
        {
          title: `Macro Material Showcase: ${thirdProd?.name ?? 'Signet Ring'}`,
          content_type: 'Post',
          platform: 'Instagram',
          day_offset: 1,
          scheduled_time: '18:30',
          occasion_tag: 'Craft & Material',
          reel_hook: '',
          reel_script: '',
          caption: `Brushed texture and balanced weight. Swipe for sizing & care details.`,
          product_id: thirdProd?.id ?? null,
        },
        {
          title: `${occasionFocus || 'Wedding & Festive'} Kurta Chain Styling`,
          content_type: 'Reel',
          platform: 'Instagram',
          day_offset: 2,
          scheduled_time: '20:00',
          occasion_tag: occasionFocus || 'Wedding & Festive Season',
          reel_hook: 'What to wear on your neck for sangeet & reception nights.',
          reel_script: '0-4s: Black kurta collar close-up. 4-14s: Put on gold Figaro chain showing clean collar contrast. 14-24s: Show movement under warm lights. 24-30s: Delivery timeline callout.',
          caption: `Elevate ethnic & evening fits without loud bling. Ready to ship in ${settings.locality}.`,
          product_id: secondProd?.id ?? null,
        },
        {
          title: 'Local Marketplace Listing: Ready-to-Ship Chains',
          content_type: 'Post',
          platform: 'Facebook Marketplace',
          day_offset: 3,
          scheduled_time: '13:00',
          occasion_tag: 'Local Reach',
          reel_hook: '',
          reel_script: '',
          caption: `Tarnish-resistant 316L steel men's chains available in ${settings.locality}. ${settings.delivery_policy}`,
          product_id: firstProd?.id ?? null,
        },
        {
          title: `${occasionFocus || 'Festive'} Combo Offer Broadcast`,
          content_type: 'Offer',
          platform: 'WhatsApp',
          day_offset: 4,
          scheduled_time: '11:30',
          occasion_tag: occasionFocus || 'Festive & Gifting',
          reel_hook: '',
          reel_script: '',
          caption: `Weekend Combo: Pair any chain + bracelet for complimentary gift box packaging & priority dispatch.`,
          product_id: secondProd?.id ?? null,
        },
        {
          title: 'Customer Fit & Review Spotlight',
          content_type: 'Post',
          platform: 'Instagram',
          day_offset: 5,
          scheduled_time: '19:00',
          occasion_tag: 'Social Proof',
          reel_hook: '',
          reel_script: '',
          caption: `Real fit checks from customers across ${settings.locality}. Built not to turn green or fade.`,
          product_id: thirdProd?.id ?? null,
        },
      ],
    };
  }

  const ai = getAiClient();
  const catalogSummary = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: `${settings.currency_symbol}${p.price}`,
    material: p.material,
    availability: p.availability,
  }));

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `
Plan a 1-week social content calendar for "${settings.business_name}" in ${settings.locality}.
Create EXACTLY 6 items: 3 Posts, 2 Reels, and 1 Offer spread across days 0 to 6 (day_offset 0..6).
Occasion / Festival / Wedding focus: ${occasionFocus || 'Upcoming Festival & Wedding Season'}.
Performance insights to incorporate: ${insightsFocus || 'Focus on short styling Reels and high-margin chains'}.
Product Catalog (only reference IDs from this list): ${JSON.stringify(catalogSummary)}

For each Reel, include a punchy reel_hook and a structured 30-second shooting script (reel_script).
For Posts and Offers, leave reel_hook and reel_script as empty strings "".
Keep platforms distributed across Instagram, WhatsApp, and Facebook Marketplace.
`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              content_type: { type: Type.STRING },
              platform: { type: Type.STRING },
              day_offset: { type: Type.INTEGER },
              scheduled_time: { type: Type.STRING },
              occasion_tag: { type: Type.STRING },
              reel_hook: { type: Type.STRING },
              reel_script: { type: Type.STRING },
              caption: { type: Type.STRING },
              product_id: { type: Type.INTEGER },
            },
            required: ['title', 'content_type', 'platform', 'day_offset', 'scheduled_time', 'occasion_tag', 'reel_hook', 'reel_script', 'caption'],
          },
        },
      },
    })
  );

  const rawItems = JSON.parse((response.text ?? '[]').trim()) as Array<Record<string, unknown>>;
  const validIds = new Set(products.map((p) => p.id));
  const items: GeneratedCalendarItem[] = rawItems.slice(0, 7).map((item, idx) => {
    const ct = item.content_type === 'Reel' || item.content_type === 'Offer' ? item.content_type : 'Post';
    const plat =
      item.platform === 'WhatsApp' || item.platform === 'Facebook Marketplace' ? item.platform : 'Instagram';
    const pid = typeof item.product_id === 'number' && validIds.has(item.product_id) ? item.product_id : null;
    return {
      title: String(item.title || `Content Slot ${idx + 1}`),
      content_type: ct,
      platform: plat,
      day_offset: Math.max(0, Math.min(6, Number(item.day_offset ?? idx))),
      scheduled_time: String(item.scheduled_time || '19:00'),
      occasion_tag: String(item.occasion_tag || occasionFocus || 'Weekly Feature'),
      reel_hook: String(item.reel_hook || ''),
      reel_script: String(item.reel_script || ''),
      caption: String(item.caption || ''),
      product_id: pid,
    };
  });

  return { mode: 'live-ai', items };
}

export async function generateAudienceStrategy(params: {
  ageGroup: string;
  styleFocus: string;
  locality: string;
  products: Product[];
  settings: BusinessSettings;
}) {
  const { ageGroup, styleFocus, locality, products, settings } = params;

  if (!isAiConfigured()) {
    return {
      mode: 'demo' as const,
      notice: 'Demo Mode active (GEMINI_API_KEY not configured). Showing structured audience & local discovery strategy.',
      segment_name: `${styleFocus} Buyers (${ageGroup})`,
      best_times: 'Tue & Thu 7:30 PM – 9:00 PM · Sat 11:30 AM · Sun 8:00 PM',
      recommended_hashtags: `#MensChains${locality.replace(/[^a-zA-Z0-9]/g, '')} #MensAccessoriesIndia #${styleFocus.replace(/[^a-zA-Z0-9]/g, '')}Style #SteelChains #GroomingAndStyle`,
      micro_influencers: `Outreach Playbook (Discovery Criteria — not live scraped profiles):\n1. Search local ${locality} men's grooming, sneaker, and café-fit creators with 5K–30K followers (3%+ comment engagement).\n2. Offer 1 complimentary chain + 15% referral code in exchange for a 20s "Get Ready With Me" Reel.\n3. Partner with local barbershops and menswear boutiques for QR display stands.`,
      competitor_notes: `Competitor Positioning Insights (Strategic Checklist):\n- Most small sellers post dark, blurry flat-lays with hidden prices ("DM for price"). Beat them by listing transparent ${settings.currency_symbol} pricing, macro metal clasp details, and sweatproof care guarantees.\n- Run Facebook Marketplace listings specifically targeting ${locality} ZIP codes to capture buyers beyond friends & family.`,
    };
  }

  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `
Create an Audience & Local Reach strategy for "${settings.business_name}", a small men's chains & accessories store trying to grow beyond friends and family.
Target parameters:
- Age group: ${ageGroup}
- Style focus: ${styleFocus}
- Target locality: ${locality}
- Top products: ${products.map((p) => `${p.name} (${settings.currency_symbol}${p.price})`).join(', ')}

IMPORTANT HONESTY RULE:
- Do NOT invent fake real-world influencer usernames, fake follower counts, or claim to have live-scraped social trend APIs.
- Instead, provide actionable micro-influencer discovery criteria, local partnership categories (e.g., barbers, streetwear stylists, wedding photographers in ${locality}), outreach templates, evergreen & seasonal hashtag recommendations, optimal posting windows, and competitor differentiation strategies.
`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            segment_name: { type: Type.STRING },
            best_times: { type: Type.STRING },
            recommended_hashtags: { type: Type.STRING },
            micro_influencers: { type: Type.STRING },
            competitor_notes: { type: Type.STRING },
          },
          required: ['segment_name', 'best_times', 'recommended_hashtags', 'micro_influencers', 'competitor_notes'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim());
  return {
    mode: 'live-ai' as const,
    segment_name: String(parsed.segment_name || `${styleFocus} (${ageGroup})`),
    best_times: String(parsed.best_times || ''),
    recommended_hashtags: String(parsed.recommended_hashtags || ''),
    micro_influencers: String(parsed.micro_influencers || ''),
    competitor_notes: String(parsed.competitor_notes || ''),
  };
}

export async function generateCatalogChatbotReply(params: {
  userMessage: string;
  history: Array<{ sender: string; message: string }>;
  products: Product[];
  settings: BusinessSettings;
}): Promise<{
  mode: 'live-ai' | 'demo';
  notice?: string;
  reply: string;
  matchedProductIds: number[];
  suggestLeadCapture: boolean;
}> {
  const { userMessage, history, products, settings } = params;
  const q = userMessage.toLowerCase();

  // Helper to match catalog products strictly
  const matched = products.filter((p) => {
    const words = `${p.name} ${p.category} ${p.material}`.toLowerCase();
    return q.split(/\s+/).some((tok) => tok.length >= 3 && words.includes(tok));
  });

  if (!isAiConfigured()) {
    // Strictly grounded deterministic demo responder using ONLY actual DB rows
    if (matched.length > 0) {
      const top = matched.slice(0, 2);
      const details = top
        .map(
          (p) =>
            `${p.name} (${settings.currency_symbol}${p.price.toLocaleString()}) — Material: ${p.material}. Status: ${p.availability} (${p.stock_qty} available).`
        )
        .join('\n');
      return {
        mode: 'demo',
        notice: 'Demo Mode active (GEMINI_API_KEY not configured). Answering strictly from live SQLite catalog.',
        reply: `Here is what we currently have in our catalog:\n${details}\n\nDelivery Policy: ${settings.delivery_policy}\n\nWould you like to leave your name and phone number so the owner can confirm your order?`,
        matchedProductIds: top.map((p) => p.id),
        suggestLeadCapture: true,
      };
    }

    if (q.includes('deliver') || q.includes('ship') || q.includes('cod')) {
      return {
        mode: 'demo',
        notice: 'Demo Mode active (GEMINI_API_KEY not configured).',
        reply: `${settings.delivery_policy}\n\nWhich piece from our catalog are you interested in? I can save your enquiry for the owner right away.`,
        matchedProductIds: [],
        suggestLeadCapture: true,
      };
    }

    if (q.includes('price') || q.includes('catalog') || q.includes('all') || q.includes('chain') || q.includes('ring') || q.includes('bracelet')) {
      const list = products
        .map((p) => `• ${p.name}: ${settings.currency_symbol}${p.price.toLocaleString()} (${p.availability})`)
        .join('\n');
      return {
        mode: 'demo',
        notice: 'Demo Mode active (GEMINI_API_KEY not configured).',
        reply: `Here is our current live catalog at ${settings.business_name}:\n${list}\n\nShare which item catches your eye, or submit your contact details below to reserve one.`,
        matchedProductIds: products.slice(0, 3).map((p) => p.id),
        suggestLeadCapture: true,
      };
    }

    return {
      mode: 'demo',
      notice: 'Demo Mode active (GEMINI_API_KEY not configured).',
      reply: `Thanks for messaging ${settings.business_name}! I can answer questions strictly based on our live catalog (chains, rings, and bracelets), pricing, materials, stock availability, and delivery (${settings.delivery_policy}). If you want a custom request or want to order, please submit your name and phone number in the enquiry form.`,
      matchedProductIds: [],
      suggestLeadCapture: true,
    };
  }

  const ai = getAiClient();
  const catalogContext = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: `${settings.currency_symbol}${p.price}`,
    material: p.material,
    description: p.description,
    stock_qty: p.stock_qty,
    availability: p.availability,
  }));

  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.sender === 'customer' ? 'Customer' : 'Assistant'}: ${h.message}`)
    .join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `
Recent conversation:
${recentHistory}

Latest Customer Message: "${userMessage}"
`,
      config: {
        systemInstruction: `
You are the Customer DM Assistant for "${settings.business_name}" located in ${settings.locality}.
WhatsApp: ${settings.whatsapp_number}, Instagram: ${settings.instagram_handle}.
Delivery Policy: ${settings.delivery_policy}

STRICT GROUNDING RULES (CRITICAL):
1. You may ONLY state prices, materials, stock quantities, availability, and product descriptions from the LIVE CATALOG JSON below.
2. NEVER invent products, sizes, warranties, discounts, or delivery promises not explicitly listed in the catalog or delivery policy.
3. If the customer asks about an item, material, or specification NOT in the catalog, clearly say it is not currently listed in our catalog, mention our closest available item if relevant, and invite them to submit the Lead Capture form (name, phone, product interest) so the owner can follow up.
4. Keep replies friendly, concise (2-4 short sentences), and ready for Instagram/WhatsApp DM.
5. Set suggestLeadCapture = true whenever the customer shows buying intent, asks to order, asks about custom sizing, or asks about an unavailable item.

LIVE CATALOG JSON:
${JSON.stringify(catalogContext)}
`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            matchedProductIds: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
            },
            suggestLeadCapture: { type: Type.BOOLEAN },
          },
          required: ['reply', 'matchedProductIds', 'suggestLeadCapture'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim());
  const validIds = new Set(products.map((p) => p.id));
  const matchedIds = Array.isArray(parsed.matchedProductIds)
    ? parsed.matchedProductIds.filter((id: unknown) => typeof id === 'number' && validIds.has(id))
    : [];

  return {
    mode: 'live-ai',
    reply: String(parsed.reply || 'Please let me know which product you would like details on.'),
    matchedProductIds: matchedIds,
    suggestLeadCapture: Boolean(parsed.suggestLeadCapture),
  };
}

export async function generateInsightsReport(params: {
  products: Product[];
  analytics: PostAnalytic[];
  leads: Lead[];
  reviews: CustomerReview[];
  settings: BusinessSettings;
}) {
  const { products, analytics, leads, reviews, settings } = params;

  const sortedPosts = [...analytics].sort((a, b) => b.reach + b.dms * 20 - (a.reach + a.dms * 20));
  const topPost = sortedPosts[0];
  const lowStock = products.filter((p) => p.stock_qty <= 5 || p.availability !== 'In Stock');
  const productInterestCount = new Map<number, number>();
  for (const l of leads) {
    if (l.product_id) {
      productInterestCount.set(l.product_id, (productInterestCount.get(l.product_id) ?? 0) + 1);
    }
  }
  const topProduct =
    [...products].sort((a, b) => (productInterestCount.get(b.id) ?? 0) - (productInterestCount.get(a.id) ?? 0))[0] ??
    products[0];

  if (!isAiConfigured()) {
    return {
      mode: 'demo' as const,
      notice: 'Demo Mode active (GEMINI_API_KEY not configured). Generated insights directly from your SQLite posts, leads, reviews, and stock.',
      weekly_summary: `Tracked ${analytics.length} posts with ${analytics.reduce((s, a) => s + a.reach, 0).toLocaleString()} total reach and ${analytics.reduce((s, a) => s + a.dms, 0)} DM enquiries. ${topPost ? `"${topPost.post_title}" (${topPost.content_type}) led with ${topPost.reach.toLocaleString()} reach and ${topPost.dms} DMs.` : ''}`,
      promote_next_week: topProduct
        ? `Prioritize "${topProduct.name}" (${settings.currency_symbol}${topProduct.price}) in 2 short styling Reels—it leads customer enquiry interest and aligns with high-save video formats.`
        : 'Promote your highest-margin steel chains via Instagram Reels.',
      restock_suggestions:
        lowStock.length > 0
          ? `Restock immediately: ${lowStock.map((p) => `${p.name} (${p.stock_qty} left)`).join(', ')}. Consider adding 22-inch length variants based on customer feedback.`
          : 'All core SKUs have healthy stock (>5 units). Test a limited gift-box bundle for wedding season.',
      calendar_improvements: `Shift 65% of next week's slots to 20–30s Reels and WhatsApp broadcast combos, since Reels generated ${Math.round(
        (analytics.filter((a) => a.content_type === 'Reel').reduce((s, a) => s + a.dms, 0) /
          Math.max(1, analytics.reduce((s, a) => s + a.dms, 0))) *
          100
      )}% of your tracked DM enquiries.`,
    };
  }

  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `
Analyze the actual performance database for "${settings.business_name}" (${settings.locality}) and produce an executive weekly growth report.

Products & Stock: ${JSON.stringify(products.map((p) => ({ id: p.id, name: p.name, price: p.price, stock_qty: p.stock_qty, availability: p.availability })))}
Tracked Post Analytics: ${JSON.stringify(analytics)}
Customer Leads & Orders: ${JSON.stringify(leads.map((l) => ({ product_interest: l.product_interest, status: l.order_status, amount: l.order_amount })))}
Customer Reviews: ${JSON.stringify(reviews.map((r) => ({ rating: r.rating, comment: r.comment, product: r.product_name })))}

Rules:
- Ground every recommendation strictly in the numbers above.
- Output 4 crisp, actionable sections: weekly_summary, promote_next_week, restock_suggestions, calendar_improvements.
`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            weekly_summary: { type: Type.STRING },
            promote_next_week: { type: Type.STRING },
            restock_suggestions: { type: Type.STRING },
            calendar_improvements: { type: Type.STRING },
          },
          required: ['weekly_summary', 'promote_next_week', 'restock_suggestions', 'calendar_improvements'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim());
  return {
    mode: 'live-ai' as const,
    weekly_summary: String(parsed.weekly_summary || ''),
    promote_next_week: String(parsed.promote_next_week || ''),
    restock_suggestions: String(parsed.restock_suggestions || ''),
    calendar_improvements: String(parsed.calendar_improvements || ''),
  };
}
