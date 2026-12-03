import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase } from './src/db/database.ts';
import {
  generateAudienceStrategy,
  generateCatalogChatbotReply,
  generateContentCopy,
  generateInsightsReport,
  generateWeeklyCalendarPlan,
  isAiConfigured,
} from './src/server/ai.ts';
import type {
  AudienceProfile,
  BusinessSettings,
  CalendarEvent,
  CustomerReview,
  Lead,
  PostAnalytic,
  Product,
} from './src/types.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '10mb' }));

function isValidImageUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/src/assets/images/')) return true;
  if (url.startsWith('data:image/')) return url.length < 7_000_000;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function deriveAvailability(stockQty: number): 'In Stock' | 'Low Stock' | 'Out of Stock' {
  if (stockQty <= 0) return 'Out of Stock';
  if (stockQty <= 5) return 'Low Stock';
  return 'In Stock';
}

function formatAiError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return 'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini AI rate limit reached. Please wait a moment or check your API quota in Settings > Secrets.';
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return 'Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  return raw;
}

// --- System Status ---
app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: isAiConfigured(),
    database: 'sqlite',
  });
});

// --- Dashboard Overview ---
app.get('/api/overview', (_req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;
  const products = db.prepare('SELECT * FROM products ORDER BY id DESC').all() as Product[];
  const leads = db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all() as Lead[];
  const analytics = db.prepare('SELECT * FROM post_analytics ORDER BY posted_date ASC').all() as PostAnalytic[];
  const calendar = db.prepare('SELECT * FROM calendar_events ORDER BY scheduled_date ASC, scheduled_time ASC').all() as CalendarEvent[];
  const drafts = db
    .prepare(
      `SELECT d.*, p.name as product_name
       FROM content_drafts d
       LEFT JOIN products p ON d.product_id = p.id
       ORDER BY d.created_at DESC`
    )
    .all();

  const totalProducts = products.length;
  const lowStockCount = products.filter((p) => p.stock_qty <= 5).length;
  const totalEnquiries = leads.length;
  const approvedOrders = leads.filter(
    (l) => l.order_status === 'Owner Approved Order' || l.order_status === 'Fulfilled'
  );
  const confirmedRevenue = approvedOrders.reduce((sum, l) => sum + Number(l.order_amount || 0), 0);
  const totalReach = analytics.reduce((sum, a) => sum + Number(a.reach || 0), 0);
  const totalDms = analytics.reduce((sum, a) => sum + Number(a.dms || 0), 0);

  res.json({
    settings,
    aiConfigured: isAiConfigured(),
    kpis: {
      totalProducts,
      lowStockCount,
      totalEnquiries,
      approvedOrdersCount: approvedOrders.length,
      confirmedRevenue,
      totalReach,
      totalDms,
    },
    pendingDrafts: drafts.filter((d: unknown) => (d as { status: string }).status === 'Pending Approval'),
    pendingLeads: leads.filter((l) => l.order_status === 'New Enquiry' || l.order_status === 'Contacted'),
    upcomingReminders: calendar.filter((c) => c.reminder_enabled === 1 && c.status !== 'Completed').slice(0, 5),
    analytics,
  });
});

// --- Settings ---
app.get('/api/settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ settings, aiConfigured: isAiConfigured() });
});

app.put('/api/settings', (req, res) => {
  const {
    business_name,
    tagline,
    locality,
    currency_symbol,
    primary_language,
    local_language,
    whatsapp_number,
    instagram_handle,
    delivery_policy,
  } = req.body ?? {};

  if (!business_name || typeof business_name !== 'string' || business_name.trim().length < 2) {
    res.status(400).json({ error: 'Business name must be at least 2 characters.' });
    return;
  }
  if (!local_language || typeof local_language !== 'string') {
    res.status(400).json({ error: 'Local language is required.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE settings
    SET business_name = ?, tagline = ?, locality = ?, currency_symbol = ?,
        primary_language = ?, local_language = ?, whatsapp_number = ?,
        instagram_handle = ?, delivery_policy = ?, updated_at = ?
    WHERE id = 1
  `).run(
    business_name.trim().slice(0, 120),
    String(tagline ?? '').trim().slice(0, 200),
    String(locality ?? '').trim().slice(0, 120),
    String(currency_symbol ?? '₹').trim().slice(0, 6),
    String(primary_language ?? 'English').trim().slice(0, 40),
    local_language.trim().slice(0, 40),
    String(whatsapp_number ?? '').trim().slice(0, 40),
    String(instagram_handle ?? '').trim().slice(0, 60),
    String(delivery_policy ?? '').trim().slice(0, 500),
    now
  );

  const updated = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ settings: updated });
});

// --- Products CRUD ---
app.get('/api/products', (_req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  res.json({ products });
});

app.post('/api/products', (req, res) => {
  const { name, category, price, material, description, stock_qty, image_url } = req.body ?? {};
  const numericPrice = Number(price);
  const numericStock = Number(stock_qty);

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Product name is required (min 2 characters).' });
    return;
  }
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    res.status(400).json({ error: 'Price must be a positive number.' });
    return;
  }
  if (!Number.isInteger(numericStock) || numericStock < 0) {
    res.status(400).json({ error: 'Stock quantity must be 0 or greater.' });
    return;
  }
  if (!material || typeof material !== 'string' || material.trim().length < 2) {
    res.status(400).json({ error: 'Product material is required.' });
    return;
  }
  const safeImage =
    typeof image_url === 'string' && isValidImageUrl(image_url)
      ? image_url
      : '/src/assets/images/cuban_chain_silver_1796311365233.jpg';

  const availability = deriveAvailability(numericStock);
  const now = new Date().toISOString();

  const info = db
    .prepare(`
      INSERT INTO products (name, category, price, material, description, stock_qty, availability, image_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name.trim().slice(0, 140),
      String(category || 'Chains').trim().slice(0, 50),
      numericPrice,
      material.trim().slice(0, 140),
      String(description || '').trim().slice(0, 800),
      numericStock,
      availability,
      safeImage,
      now
    );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ product });
});

app.put('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Product | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const { name, category, price, material, description, stock_qty, image_url } = req.body ?? {};
  const numericPrice = Number(price ?? existing.price);
  const numericStock = Number(stock_qty ?? existing.stock_qty);

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    res.status(400).json({ error: 'Price must be positive.' });
    return;
  }
  if (!Number.isInteger(numericStock) || numericStock < 0) {
    res.status(400).json({ error: 'Stock quantity cannot be negative.' });
    return;
  }

  const safeImage =
    typeof image_url === 'string' && isValidImageUrl(image_url) ? image_url : existing.image_url;
  const availability = deriveAvailability(numericStock);

  db.prepare(`
    UPDATE products
    SET name = ?, category = ?, price = ?, material = ?, description = ?,
        stock_qty = ?, availability = ?, image_url = ?
    WHERE id = ?
  `).run(
    name.trim().slice(0, 140),
    String(category || existing.category).trim().slice(0, 50),
    numericPrice,
    String(material || existing.material).trim().slice(0, 140),
    String(description ?? existing.description).trim().slice(0, 800),
    numericStock,
    availability,
    safeImage,
    id
  );

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product });
});

app.delete('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ deleted: true });
});

// --- Module 1: AI Content Studio ---
app.get('/api/content-drafts', (_req, res) => {
  const drafts = db
    .prepare(
      `SELECT d.*, p.name as product_name
       FROM content_drafts d
       LEFT JOIN products p ON d.product_id = p.id
       ORDER BY d.id DESC`
    )
    .all();
  res.json({ drafts });
});

app.post('/api/ai/content', async (req, res) => {
  try {
    const { productId, customTopic, platform, tone, imageDataUrl } = req.body ?? {};
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;
    const product = productId
      ? (db.prepare('SELECT * FROM products WHERE id = ?').get(Number(productId)) as Product | undefined) ?? null
      : null;

    if (!product && (!customTopic || typeof customTopic !== 'string' || customTopic.trim().length < 3)) {
      res.status(400).json({ error: 'Select a product or enter a topic (min 3 characters).' });
      return;
    }

    const validPlatform =
      platform === 'WhatsApp' || platform === 'Facebook Marketplace' ? platform : 'Instagram';

    const generated = await generateContentCopy({
      product,
      customTopic: String(customTopic || ''),
      platform: validPlatform,
      tone: String(tone || 'Premium Minimalist'),
      settings,
      imageDataUrl: typeof imageDataUrl === 'string' ? imageDataUrl : null,
    });

    res.json(generated);
  } catch (err) {
    res.status(502).json({ error: formatAiError(err, 'Failed to generate AI content.') });
  }
});

app.post('/api/content-drafts', (req, res) => {
  const { product_id, platform, language, caption, description, hashtags, image_data_url, bg_preset, status } =
    req.body ?? {};

  if (!caption || typeof caption !== 'string' || caption.trim().length < 3) {
    res.status(400).json({ error: 'Caption is required before saving.' });
    return;
  }

  const safeStatus =
    status === 'Approved' || status === 'Scheduled' ? status : 'Pending Approval';
  const safePlatform =
    platform === 'WhatsApp' || platform === 'Facebook Marketplace' ? platform : 'Instagram';
  const safeImage =
    typeof image_data_url === 'string' && isValidImageUrl(image_data_url) ? image_data_url : null;

  const info = db
    .prepare(`
      INSERT INTO content_drafts (
        product_id, platform, language, caption, description, hashtags, image_data_url, bg_preset, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      product_id ? Number(product_id) : null,
      safePlatform,
      String(language || 'English').slice(0, 30),
      caption.trim().slice(0, 2000),
      String(description || '').trim().slice(0, 2000),
      String(hashtags || '').trim().slice(0, 800),
      safeImage,
      String(bg_preset || 'Obsidian Matte').slice(0, 40),
      safeStatus,
      new Date().toISOString()
    );

  const draft = db.prepare('SELECT * FROM content_drafts WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ draft });
});

app.patch('/api/content-drafts/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid draft ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM content_drafts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Draft not found.' });
    return;
  }

  const { caption, description, hashtags, status } = req.body ?? {};
  const nextStatus =
    status === 'Pending Approval' || status === 'Approved' || status === 'Scheduled'
      ? status
      : String(existing.status);

  db.prepare(`
    UPDATE content_drafts
    SET caption = ?, description = ?, hashtags = ?, status = ?
    WHERE id = ?
  `).run(
    typeof caption === 'string' ? caption.trim().slice(0, 2000) : String(existing.caption),
    typeof description === 'string' ? description.trim().slice(0, 2000) : String(existing.description),
    typeof hashtags === 'string' ? hashtags.trim().slice(0, 800) : String(existing.hashtags),
    nextStatus,
    id
  );

  const updated = db.prepare('SELECT * FROM content_drafts WHERE id = ?').get(id);
  res.json({ draft: updated });
});

app.delete('/api/content-drafts/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid draft ID.' });
    return;
  }
  db.prepare('DELETE FROM content_drafts WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// --- Module 2: AI Content Calendar ---
app.get('/api/calendar', (_req, res) => {
  const events = db
    .prepare('SELECT * FROM calendar_events ORDER BY scheduled_date ASC, scheduled_time ASC')
    .all();
  res.json({ events });
});

app.post('/api/calendar', (req, res) => {
  const {
    title,
    content_type,
    platform,
    scheduled_date,
    scheduled_time,
    occasion_tag,
    reel_hook,
    reel_script,
    caption,
    reminder_enabled,
    status,
    product_id,
  } = req.body ?? {};

  if (!title || typeof title !== 'string' || title.trim().length < 2) {
    res.status(400).json({ error: 'Event title is required.' });
    return;
  }
  if (!scheduled_date || typeof scheduled_date !== 'string') {
    res.status(400).json({ error: 'Scheduled date is required.' });
    return;
  }

  const ct = content_type === 'Reel' || content_type === 'Offer' ? content_type : 'Post';
  const plat =
    platform === 'WhatsApp' || platform === 'Facebook Marketplace' ? platform : 'Instagram';
  const safeStatus = status === 'Approved' || status === 'Completed' ? status : 'Planned';

  const info = db
    .prepare(`
      INSERT INTO calendar_events (
        title, content_type, platform, scheduled_date, scheduled_time, occasion_tag,
        reel_hook, reel_script, caption, reminder_enabled, status, product_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim().slice(0, 160),
      ct,
      plat,
      scheduled_date.slice(0, 20),
      String(scheduled_time || '19:00').slice(0, 10),
      String(occasion_tag || '').trim().slice(0, 80),
      String(reel_hook || '').trim().slice(0, 300),
      String(reel_script || '').trim().slice(0, 1500),
      String(caption || '').trim().slice(0, 1500),
      reminder_enabled ? 1 : 0,
      safeStatus,
      product_id ? Number(product_id) : null,
      new Date().toISOString()
    );

  const event = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ event });
});

app.patch('/api/calendar/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid event ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id) as CalendarEvent | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Calendar event not found.' });
    return;
  }

  const body = req.body ?? {};
  const nextStatus =
    body.status === 'Planned' || body.status === 'Approved' || body.status === 'Completed'
      ? body.status
      : existing.status;

  db.prepare(`
    UPDATE calendar_events
    SET title = ?, scheduled_date = ?, scheduled_time = ?, occasion_tag = ?,
        reel_hook = ?, reel_script = ?, caption = ?, reminder_enabled = ?, status = ?
    WHERE id = ?
  `).run(
    typeof body.title === 'string' ? body.title.trim().slice(0, 160) : existing.title,
    typeof body.scheduled_date === 'string' ? body.scheduled_date.slice(0, 20) : existing.scheduled_date,
    typeof body.scheduled_time === 'string' ? body.scheduled_time.slice(0, 10) : existing.scheduled_time,
    typeof body.occasion_tag === 'string' ? body.occasion_tag.trim().slice(0, 80) : existing.occasion_tag,
    typeof body.reel_hook === 'string' ? body.reel_hook.trim().slice(0, 300) : existing.reel_hook,
    typeof body.reel_script === 'string' ? body.reel_script.trim().slice(0, 1500) : existing.reel_script,
    typeof body.caption === 'string' ? body.caption.trim().slice(0, 1500) : existing.caption,
    body.reminder_enabled !== undefined ? (body.reminder_enabled ? 1 : 0) : existing.reminder_enabled,
    nextStatus,
    id
  );

  const event = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id);
  res.json({ event });
});

app.delete('/api/calendar/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid event ID.' });
    return;
  }
  db.prepare('DELETE FROM calendar_events WHERE id = ?').run(id);
  res.json({ deleted: true });
});

app.post('/api/ai/calendar-plan', async (req, res) => {
  try {
    const { occasionFocus, insightsFocus, startDate } = req.body ?? {};
    const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as Product[];
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;

    const result = await generateWeeklyCalendarPlan({
      products,
      settings,
      occasionFocus: String(occasionFocus || 'Wedding & Festive Season'),
      insightsFocus: String(insightsFocus || ''),
    });

    const baseDate = startDate ? new Date(String(startDate)) : new Date();
    const insertStmt = db.prepare(`
      INSERT INTO calendar_events (
        title, content_type, platform, scheduled_date, scheduled_time, occasion_tag,
        reel_hook, reel_script, caption, reminder_enabled, status, product_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const createdEvents: CalendarEvent[] = [];
    const now = new Date().toISOString();

    for (const item of result.items) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + item.day_offset);
      const dateStr = d.toISOString().slice(0, 10);

      const info = insertStmt.run(
        item.title,
        item.content_type,
        item.platform,
        dateStr,
        item.scheduled_time,
        item.occasion_tag,
        item.reel_hook,
        item.reel_script,
        item.caption,
        1,
        'Planned',
        item.product_id,
        now
      );
      createdEvents.push(db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(info.lastInsertRowid) as CalendarEvent);
    }

    res.json({
      mode: result.mode,
      notice: result.notice,
      events: createdEvents,
    });
  } catch (err) {
    res.status(502).json({ error: formatAiError(err, 'Failed to generate calendar plan.') });
  }
});

// --- Module 3: Audience & Reach Assistant ---
app.get('/api/audience', (_req, res) => {
  const profiles = db.prepare('SELECT * FROM audience_profiles ORDER BY id DESC').all() as AudienceProfile[];
  res.json({ profiles });
});

app.post('/api/ai/audience', async (req, res) => {
  try {
    const { ageGroup, styleFocus, locality } = req.body ?? {};
    if (!ageGroup || !styleFocus || !locality) {
      res.status(400).json({ error: 'Age group, style focus, and locality are required.' });
      return;
    }

    const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as Product[];
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;

    const strategy = await generateAudienceStrategy({
      ageGroup: String(ageGroup).trim(),
      styleFocus: String(styleFocus).trim(),
      locality: String(locality).trim(),
      products,
      settings,
    });

    const info = db
      .prepare(`
        INSERT INTO audience_profiles (
          segment_name, age_group, style_focus, locality, best_times,
          recommended_hashtags, micro_influencers, competitor_notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        strategy.segment_name,
        String(ageGroup).trim(),
        String(styleFocus).trim(),
        String(locality).trim(),
        strategy.best_times,
        strategy.recommended_hashtags,
        strategy.micro_influencers,
        strategy.competitor_notes,
        new Date().toISOString()
      );

    const profile = db.prepare('SELECT * FROM audience_profiles WHERE id = ?').get(info.lastInsertRowid);
    res.json({ mode: strategy.mode, notice: strategy.notice, profile });
  } catch (err) {
    res.status(502).json({ error: formatAiError(err, 'Failed to generate audience strategy.') });
  }
});

app.delete('/api/audience/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid profile ID.' });
    return;
  }
  db.prepare('DELETE FROM audience_profiles WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// --- Module 4: AI Customer DM Chatbot & Lead Capture ---
app.get('/api/chat', (req, res) => {
  const sessionId = String(req.query.sessionId || 'default-storefront');
  const messages = db
    .prepare('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY id ASC')
    .all(sessionId);
  res.json({ messages });
});

app.delete('/api/chat', (req, res) => {
  const sessionId = String(req.query.sessionId || 'default-storefront');
  db.prepare('DELETE FROM chat_messages WHERE session_id = ?').run(sessionId);
  res.json({ cleared: true });
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { sessionId, message } = req.body ?? {};
    if (!message || typeof message !== 'string' || message.trim().length < 1) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const sid = String(sessionId || 'default-storefront').slice(0, 64);
    const cleanMsg = message.trim().slice(0, 800);
    const now = new Date().toISOString();

    const history = db
      .prepare('SELECT sender, message FROM chat_messages WHERE session_id = ? ORDER BY id ASC')
      .all(sid) as Array<{ sender: string; message: string }>;

    const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as Product[];
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;

    const botResult = await generateCatalogChatbotReply({
      userMessage: cleanMsg,
      history,
      products,
      settings,
    });

    const refJson = JSON.stringify(botResult.matchedProductIds);
    const botTime = new Date().toISOString();
    db.prepare(
      'INSERT INTO chat_messages (session_id, sender, message, referenced_products, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sid, 'customer', cleanMsg, null, now);
    db.prepare(
      'INSERT INTO chat_messages (session_id, sender, message, referenced_products, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sid, 'bot', botResult.reply, refJson, botTime);

    const matchedProducts = products.filter((p) => botResult.matchedProductIds.includes(p.id));
    res.json({
      mode: botResult.mode,
      notice: botResult.notice,
      reply: botResult.reply,
      matchedProducts,
      suggestLeadCapture: botResult.suggestLeadCapture,
    });
  } catch (err) {
    res.status(502).json({ error: formatAiError(err, 'Chatbot failed to respond.') });
  }
});

// --- Leads & Owner Order Confirmation ---
app.get('/api/leads', (_req, res) => {
  const leads = db.prepare('SELECT * FROM leads ORDER BY id DESC').all();
  res.json({ leads });
});

app.post('/api/leads', (req, res) => {
  const { customer_name, phone, product_id, product_interest, source, notes, order_amount } = req.body ?? {};
  if (!customer_name || typeof customer_name !== 'string' || customer_name.trim().length < 2) {
    res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
    return;
  }
  const cleanPhone = String(phone || '').trim();
  const digitsOnly = cleanPhone.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    res.status(400).json({ error: 'Enter a valid phone number (7 to 15 digits).' });
    return;
  }
  if (!product_interest || typeof product_interest !== 'string' || product_interest.trim().length < 2) {
    res.status(400).json({ error: 'Select or enter product interest.' });
    return;
  }

  let resolvedAmount = Number(order_amount || 0);
  if (product_id && resolvedAmount <= 0) {
    const prod = db.prepare('SELECT price FROM products WHERE id = ?').get(Number(product_id)) as
      | { price: number }
      | undefined;
    if (prod) resolvedAmount = prod.price;
  }

  const info = db
    .prepare(`
      INSERT INTO leads (customer_name, phone, product_id, product_interest, source, notes, order_status, order_amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      customer_name.trim().slice(0, 100),
      cleanPhone.slice(0, 30),
      product_id ? Number(product_id) : null,
      product_interest.trim().slice(0, 140),
      String(source || 'AI DM Chatbot').slice(0, 60),
      String(notes || '').trim().slice(0, 500),
      'New Enquiry',
      Number.isFinite(resolvedAmount) && resolvedAmount >= 0 ? resolvedAmount : 0,
      new Date().toISOString()
    );

  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ lead });
});

app.patch('/api/leads/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid lead ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id) as Lead | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  const allowedStatuses = new Set([
    'New Enquiry',
    'Contacted',
    'Owner Approved Order',
    'Fulfilled',
    'Cancelled',
  ]);
  const { order_status, notes, order_amount } = req.body ?? {};
  const nextStatus =
    typeof order_status === 'string' && allowedStatuses.has(order_status)
      ? order_status
      : existing.order_status;
  const nextAmount =
    order_amount !== undefined && Number.isFinite(Number(order_amount)) && Number(order_amount) >= 0
      ? Number(order_amount)
      : existing.order_amount;

  db.prepare('UPDATE leads SET order_status = ?, notes = ?, order_amount = ? WHERE id = ?').run(
    nextStatus,
    typeof notes === 'string' ? notes.trim().slice(0, 500) : existing.notes,
    nextAmount,
    id
  );

  // If owner just approved an order and it wasn't approved before, decrement stock if linked
  if (
    nextStatus === 'Owner Approved Order' &&
    existing.order_status !== 'Owner Approved Order' &&
    existing.order_status !== 'Fulfilled' &&
    existing.product_id
  ) {
    const prod = db.prepare('SELECT id, stock_qty FROM products WHERE id = ?').get(existing.product_id) as
      | { id: number; stock_qty: number }
      | undefined;
    if (prod && prod.stock_qty > 0) {
      const newQty = prod.stock_qty - 1;
      db.prepare('UPDATE products SET stock_qty = ?, availability = ? WHERE id = ?').run(
        newQty,
        deriveAvailability(newQty),
        prod.id
      );
    }
  }

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.json({ lead: updated });
});

app.delete('/api/leads/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid lead ID.' });
    return;
  }
  db.prepare('DELETE FROM leads WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// --- Module 5: AI Insights, Post Analytics & Reviews ---
app.get('/api/analytics', (_req, res) => {
  const analytics = db
    .prepare(
      `SELECT a.*, p.name as product_name
       FROM post_analytics a
       LEFT JOIN products p ON a.product_id = p.id
       ORDER BY a.posted_date DESC, a.id DESC`
    )
    .all();

  const reviews = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM customer_reviews r
       LEFT JOIN products p ON r.product_id = p.id
       ORDER BY r.id DESC`
    )
    .all();

  res.json({ analytics, reviews });
});

app.post('/api/analytics', (req, res) => {
  const { post_title, platform, content_type, product_id, posted_date, reach, likes, saves, dms } = req.body ?? {};
  if (!post_title || typeof post_title !== 'string' || post_title.trim().length < 2) {
    res.status(400).json({ error: 'Post title is required.' });
    return;
  }

  const r = Math.max(0, Number(reach || 0));
  const l = Math.max(0, Number(likes || 0));
  const s = Math.max(0, Number(saves || 0));
  const d = Math.max(0, Number(dms || 0));

  const info = db
    .prepare(`
      INSERT INTO post_analytics (post_title, platform, content_type, product_id, posted_date, reach, likes, saves, dms, is_verified_manual)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(
      post_title.trim().slice(0, 140),
      platform === 'WhatsApp' || platform === 'Facebook Marketplace' ? platform : 'Instagram',
      content_type === 'Reel' || content_type === 'Offer' ? content_type : 'Post',
      product_id ? Number(product_id) : null,
      String(posted_date || new Date().toISOString().slice(0, 10)).slice(0, 20),
      r,
      l,
      s,
      d
    );

  const entry = db.prepare('SELECT * FROM post_analytics WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ entry });
});

app.delete('/api/analytics/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid entry ID.' });
    return;
  }
  db.prepare('DELETE FROM post_analytics WHERE id = ?').run(id);
  res.json({ deleted: true });
});

app.post('/api/reviews', (req, res) => {
  const { customer_name, product_id, rating, comment, platform } = req.body ?? {};
  if (!customer_name || typeof customer_name !== 'string' || customer_name.trim().length < 2) {
    res.status(400).json({ error: 'Customer name is required.' });
    return;
  }
  if (!comment || typeof comment !== 'string' || comment.trim().length < 3) {
    res.status(400).json({ error: 'Review comment is required.' });
    return;
  }
  const safeRating = Math.min(5, Math.max(1, Number(rating || 5)));

  const info = db
    .prepare(`
      INSERT INTO customer_reviews (customer_name, product_id, rating, comment, platform, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      customer_name.trim().slice(0, 80),
      product_id ? Number(product_id) : null,
      safeRating,
      comment.trim().slice(0, 500),
      String(platform || 'Instagram DM').slice(0, 40),
      new Date().toISOString()
    );

  const review = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM customer_reviews r
       LEFT JOIN products p ON r.product_id = p.id
       WHERE r.id = ?`
    )
    .get(info.lastInsertRowid);
  res.status(201).json({ review });
});

app.post('/api/ai/insights', async (_req, res) => {
  try {
    const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as Product[];
    const analytics = db
      .prepare(
        `SELECT a.*, p.name as product_name
         FROM post_analytics a
         LEFT JOIN products p ON a.product_id = p.id
         ORDER BY a.posted_date DESC`
      )
      .all() as PostAnalytic[];
    const leads = db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all() as Lead[];
    const reviews = db
      .prepare(
        `SELECT r.*, p.name as product_name
         FROM customer_reviews r
         LEFT JOIN products p ON r.product_id = p.id`
      )
      .all() as CustomerReview[];
    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as BusinessSettings;

    const report = await generateInsightsReport({
      products,
      analytics,
      leads,
      reviews,
      settings,
    });

    res.json(report);
  } catch (err) {
    res.status(502).json({ error: formatAiError(err, 'Failed to generate AI insights.') });
  }
});

// --- Vite / Static SPA Middleware ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
