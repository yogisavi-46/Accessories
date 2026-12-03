import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'app.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      business_name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      locality TEXT NOT NULL,
      currency_symbol TEXT NOT NULL,
      primary_language TEXT NOT NULL,
      local_language TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      instagram_handle TEXT NOT NULL,
      delivery_policy TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      material TEXT NOT NULL,
      description TEXT NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      availability TEXT NOT NULL,
      image_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      platform TEXT NOT NULL,
      language TEXT NOT NULL,
      caption TEXT NOT NULL,
      description TEXT NOT NULL,
      hashtags TEXT NOT NULL,
      image_data_url TEXT,
      bg_preset TEXT NOT NULL DEFAULT 'Obsidian Matte',
      status TEXT NOT NULL DEFAULT 'Pending Approval',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      occasion_tag TEXT NOT NULL DEFAULT '',
      reel_hook TEXT NOT NULL DEFAULT '',
      reel_script TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      reminder_enabled INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Planned',
      product_id INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      product_id INTEGER,
      product_interest TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'AI DM Chatbot',
      notes TEXT NOT NULL DEFAULT '',
      order_status TEXT NOT NULL DEFAULT 'New Enquiry',
      order_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      message TEXT NOT NULL,
      referenced_products TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_title TEXT NOT NULL,
      platform TEXT NOT NULL,
      content_type TEXT NOT NULL,
      product_id INTEGER,
      posted_date TEXT NOT NULL,
      reach INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      saves INTEGER NOT NULL DEFAULT 0,
      dms INTEGER NOT NULL DEFAULT 0,
      is_verified_manual INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS customer_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      product_id INTEGER,
      rating INTEGER NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'Instagram DM',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audience_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      segment_name TEXT NOT NULL,
      age_group TEXT NOT NULL,
      style_focus TEXT NOT NULL,
      locality TEXT NOT NULL,
      best_times TEXT NOT NULL,
      recommended_hashtags TEXT NOT NULL,
      micro_influencers TEXT NOT NULL,
      competitor_notes TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();

  const existingSettings = db.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare(`
      INSERT INTO settings (
        id, business_name, tagline, locality, currency_symbol, primary_language,
        local_language, whatsapp_number, instagram_handle, delivery_policy, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Aurelius Men\'s Chains',
      'Heavyweight Steel, Silver & Everyday Links',
      'Bengaluru & Pan-India',
      '₹',
      'English',
      'Hindi',
      '+91 98450 22190',
      '@aurelius.chains',
      'Dispatch within 24 hours. Free local delivery in Bengaluru (1–2 days); Pan-India tracked shipping in 3–5 business days. Cash on Delivery available on orders above ₹1,500.',
      now
    );
  }

  const productCount = (db.prepare('SELECT COUNT(*) as count FROM products').get() as { count: number }).count;
  if (productCount === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (name, category, price, material, description, stock_qty, availability, image_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProduct.run(
      'Heavyweight Silver Cuban Link Chain',
      'Chains',
      2499,
      '316L Stainless Steel with 925 Silver Rhodium Finish',
      '8mm solid-feel Miami Cuban link chain. Sweatproof, tarnish-resistant, and engineered with a precision box clasp for daily streetwear or festive layering.',
      18,
      'In Stock',
      '/src/assets/images/cuban_chain_silver_1796311365233.jpg',
      now
    );
    insertProduct.run(
      '18K Gold Figaro Link Chain',
      'Chains',
      2899,
      '18K Gold PVD Plated 316L Surgical Steel',
      'Classic 6mm Italian-inspired Figaro pattern with 3-link rhythm. Water-resistant PVD finish suited for wedding celebrations, kurta styling, and evening wear.',
      12,
      'In Stock',
      '/src/assets/images/figaro_chain_gold_1796311364238.jpg',
      now
    );
    insertProduct.run(
      'Obsidian Brushed Signet Ring',
      'Rings',
      1299,
      'Brushed Titanium & Matte Black Steel',
      'Architectural flat-face signet ring with subtle bevelled silver rim. Scratch-resistant daily ring available in sizes 8, 9, 10, and 11.',
      9,
      'In Stock',
      '/src/assets/images/signet_ring_steel_1796311365910.jpg',
      now
    );
    insertProduct.run(
      'Braided Leather Gunmetal Cuff',
      'Bracelets',
      1499,
      'Full-Grain Braided Leather & Brushed Gunmetal Clasp',
      'Hand-woven matte black leather wrist cuff secured by a magnetic locking gunmetal steel clasp. Lightweight comfort for office and weekend wear.',
      15,
      'In Stock',
      '/src/assets/images/leather_cuff_bracelet_1796311365255.jpg',
      now
    );
    insertProduct.run(
      'Minimalist Hex Rope Pendant Chain',
      'Chains',
      1899,
      'Twisted 316L Stainless Steel & Brushed Hex Tag',
      '3mm diamond-cut rope chain paired with a clean hexagonal steel pendant. Minimal silhouette designed for clean everyday layering.',
      4,
      'Low Stock',
      '/src/assets/images/rope_chain_pendant_1796311365639.jpg',
      now
    );
  }

  const draftCount = (db.prepare('SELECT COUNT(*) as count FROM content_drafts').get() as { count: number }).count;
  if (draftCount === 0) {
    const insertDraft = db.prepare(`
      INSERT INTO content_drafts (product_id, platform, language, caption, description, hashtags, image_data_url, bg_preset, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertDraft.run(
      1,
      'Instagram',
      'English',
      'Elevate a plain black tee in three seconds. Our 8mm Silver Cuban Link brings clean weight without tarnishing in Indian humidity.',
      'Heavyweight 316L stainless steel with rhodium silver finish. Sweatproof, daily-wear clasp, and 24-hour dispatch from Bengaluru.',
      '#MensChains #CubanLinkChain #MensAccessoriesIndia #StreetwearMens #SilverChainForMen #BengaluruFashion',
      '/src/assets/images/cuban_chain_silver_1796311365233.jpg',
      'Obsidian Matte',
      'Pending Approval',
      now
    );

    insertDraft.run(
      2,
      'WhatsApp',
      'Bilingual',
      'Wedding & Festive Drop ✨ 18K Gold PVD Figaro Chain — waterproof shine that pairs effortlessly with black kurtas and blazers. Shaadi season ready! DM "FIGARO" to reserve yours.',
      'Available in 20-inch and 22-inch lengths at ₹2,899 with free Bengaluru delivery and COD available.',
      '#WeddingSeasonStyle #MensGoldChain #GroomsmenGifts #KurtaStyling',
      '/src/assets/images/figaro_chain_gold_1796311364238.jpg',
      'Dark Travertine',
      'Approved',
      now
    );
  }

  const calendarCount = (db.prepare('SELECT COUNT(*) as count FROM calendar_events').get() as { count: number }).count;
  if (calendarCount === 0) {
    const today = new Date();
    const dayStr = (offset: number) => {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };

    const insertCal = db.prepare(`
      INSERT INTO calendar_events (
        title, content_type, platform, scheduled_date, scheduled_time, occasion_tag,
        reel_hook, reel_script, caption, reminder_enabled, status, product_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertCal.run(
      '3 Ways to Layer Chains on a Black Tee',
      'Reel',
      'Instagram',
      dayStr(0),
      '19:30',
      'Everyday Styling',
      'Stop wearing one thin chain—here is the 20-inch + 22-inch stack rule.',
      '0-3s: Close-up fastening Silver Cuban Link over matte black tee. 3-12s: Add 22-inch Hex Rope Pendant showing 2-inch gap spacing. 12-22s: Natural daylight mirror check + durability splash test. 22-30s: Text overlay "DM STACK for bundle pricing".',
      'The 20 + 22 inch rule never misses. Built from sweatproof 316L steel so you never take it off.',
      1,
      'Approved',
      1,
      now
    );
    insertCal.run(
      'Macro Shot: Obsidian Signet Ring & Leather Cuff',
      'Post',
      'Instagram',
      dayStr(1),
      '18:30',
      'Minimalist Luxury',
      '',
      '',
      'Quiet details speak loudest. Brushed titanium signet paired with full-grain braided leather.',
      1,
      'Planned',
      3,
      now
    );
    insertCal.run(
      'Wedding Kurta Styling with 18K Figaro Chain',
      'Reel',
      'Instagram',
      dayStr(2),
      '20:00',
      'Wedding & Festive Season',
      'Don\'t let a plain collar ruin your sangeet outfit.',
      '0-4s: Model in black bandhgala/kurta adjusting collar. 4-15s: Slow reveal of 18K Gold Figaro Link resting cleanly along collar line. 15-25s: Show clasp strength and PVD finish. 25-30s: "Free 2-day delivery in Bengaluru — link in bio / DM ORDER".',
      'Festive and wedding nights call for warm gold contrast without the heavy jewelry markup.',
      1,
      'Approved',
      2,
      now
    );
    insertCal.run(
      'Marketplace Listing Refresh: Cuban & Rope Chains',
      'Post',
      'Facebook Marketplace',
      dayStr(3),
      '13:00',
      'Local Discovery',
      '',
      '',
      'Brand new tarnish-free 316L steel men\'s chains available for same-day pickup or local delivery in Bengaluru.',
      1,
      'Planned',
      5,
      now
    );
    insertCal.run(
      'Weekend Broadcast: Buy Chain + Cuff Combo',
      'Offer',
      'WhatsApp',
      dayStr(4),
      '11:30',
      'Wedding & Gifting Offer',
      '',
      '',
      'Weekend Gifting Offer: Pair any Cuban or Figaro Chain with our Braided Leather Cuff and save ₹400 + free gift box.',
      1,
      'Planned',
      4,
      now
    );
    insertCal.run(
      'Customer Fit Check & Care Guide Carousel',
      'Post',
      'Instagram',
      dayStr(5),
      '19:00',
      'Trust & Social Proof',
      '',
      '',
      'Why 316L surgical steel beats brass plating every single time. Swipe for our 30-second chain care checklist.',
      0,
      'Planned',
      1,
      now
    );
  }

  const leadCount = (db.prepare('SELECT COUNT(*) as count FROM leads').get() as { count: number }).count;
  if (leadCount === 0) {
    const insertLead = db.prepare(`
      INSERT INTO leads (customer_name, phone, product_id, product_interest, source, notes, order_status, order_amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const d1 = new Date(Date.now() - 86400000 * 3).toISOString();
    const d2 = new Date(Date.now() - 86400000 * 2).toISOString();
    const d3 = new Date(Date.now() - 86400000 * 1).toISOString();

    insertLead.run('Rohan Verma', '+91 98801 44512', 1, 'Heavyweight Silver Cuban Link Chain', 'AI DM Chatbot', 'Asked about 20-inch sweatproof warranty and Indiranagar delivery.', 'Owner Approved Order', 2499, d1);
    insertLead.run('Karthik Nair', '+91 97412 88304', 2, '18K Gold Figaro Link Chain', 'Instagram DM', 'Needs 2 pieces for brother\'s wedding sangeet.', 'New Enquiry', 5798, d2);
    insertLead.run('Siddharth Rao', '+91 99004 11278', 3, 'Obsidian Brushed Signet Ring', 'AI DM Chatbot', 'Confirmed ring size 10, wants COD.', 'Contacted', 1299, d3);
    insertLead.run('Arjun Mehta', '+91 96115 30982', 4, 'Braided Leather Gunmetal Cuff', 'WhatsApp Broadcast', 'Gifting combo enquiry with gift box.', 'Fulfilled', 1499, d1);
  }

  const analyticsCount = (db.prepare('SELECT COUNT(*) as count FROM post_analytics').get() as { count: number }).count;
  if (analyticsCount === 0) {
    const insertAnalytic = db.prepare(`
      INSERT INTO post_analytics (post_title, platform, content_type, product_id, posted_date, reach, likes, saves, dms, is_verified_manual)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const dateAgo = (days: number) => new Date(Date.now() - 86400000 * days).toISOString().slice(0, 10);

    insertAnalytic.run('Cuban Link Black Tee Layering Reel', 'Instagram', 'Reel', 1, dateAgo(24), 3420, 286, 114, 29, 1);
    insertAnalytic.run('Obsidian Signet Close-up Carousel', 'Instagram', 'Post', 3, dateAgo(19), 1850, 142, 48, 12, 1);
    insertAnalytic.run('Figaro Chain Kurta Wedding Look', 'Instagram', 'Reel', 2, dateAgo(14), 4890, 412, 189, 44, 1);
    insertAnalytic.run('Leather Cuff Local Marketplace Drop', 'Facebook Marketplace', 'Post', 4, dateAgo(10), 1120, 64, 21, 15, 1);
    insertAnalytic.run('Hex Rope Chain Minimalist Shot', 'Instagram', 'Post', 5, dateAgo(6), 2290, 195, 76, 18, 1);
    insertAnalytic.run('Festive Combo Broadcast Offer', 'WhatsApp', 'Offer', 2, dateAgo(2), 680, 92, 34, 26, 1);
  }

  const reviewCount = (db.prepare('SELECT COUNT(*) as count FROM customer_reviews').get() as { count: number }).count;
  if (reviewCount === 0) {
    const insertReview = db.prepare(`
      INSERT INTO customer_reviews (customer_name, product_id, rating, comment, platform, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertReview.run('Vikram S.', 1, 5, 'Solid weight and zero fading even after gym wear. Worth every rupee.', 'Instagram DM', now);
    insertReview.run('Aditya K.', 2, 5, 'Wore the Figaro chain for my cousin\'s reception, got 4 compliments in one night.', 'WhatsApp', now);
    insertReview.run('Pranav R.', 5, 4, 'Love the hex pendant look, wish the 22-inch variant was restocked faster.', 'Google Review', now);
  }

  const audienceCount = (db.prepare('SELECT COUNT(*) as count FROM audience_profiles').get() as { count: number }).count;
  if (audienceCount === 0) {
    db.prepare(`
      INSERT INTO audience_profiles (
        segment_name, age_group, style_focus, locality, best_times, recommended_hashtags,
        micro_influencers, competitor_notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Urban Streetwear & Grooming Enthusiasts',
      '20–32',
      'Minimalist Streetwear, Smart Casual & Festive Kurta Layering',
      'Bengaluru (Indiranagar, Koramangala, HSR) + Tier-1 Metros',
      'Tue & Thu 7:30 PM · Sat 11:30 AM · Sun 8:00 PM',
      '#MensChainsIndia #CubanLinkStyle #BengaluruMenswear #MinimalistJewelryMen #KurtaLayering #316LSteel',
      'Target 5K–35K follower men\'s grooming, sneaker, and cafe-lifestyle creators in Bengaluru offering gifted chain stacks + 15% affiliate code.',
      'Local competitors mostly sell cheap brass-plated chains with poor clasp photography. Stand out with macro metal texture shots, sweatproof testing Reels, and transparent ₹ pricing.',
      now
    );
  }
}
