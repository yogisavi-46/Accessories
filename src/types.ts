export interface BusinessSettings {
  id: number;
  business_name: string;
  tagline: string;
  locality: string;
  currency_symbol: string;
  primary_language: string;
  local_language: string;
  whatsapp_number: string;
  instagram_handle: string;
  delivery_policy: string;
  updated_at: string;
}

export interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  material: string;
  description: string;
  stock_qty: number;
  availability: 'In Stock' | 'Low Stock' | 'Out of Stock';
  image_url: string;
  created_at: string;
}

export interface ContentDraft {
  id: number;
  product_id: number | null;
  product_name?: string;
  platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
  language: 'English' | 'Local' | 'Bilingual';
  caption: string;
  description: string;
  hashtags: string;
  image_data_url: string | null;
  bg_preset: string;
  status: 'Pending Approval' | 'Approved' | 'Scheduled';
  created_at: string;
}

export interface CalendarEvent {
  id: number;
  title: string;
  content_type: 'Post' | 'Reel' | 'Offer';
  platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
  scheduled_date: string;
  scheduled_time: string;
  occasion_tag: string;
  reel_hook: string;
  reel_script: string;
  caption: string;
  reminder_enabled: number;
  status: 'Planned' | 'Approved' | 'Completed';
  product_id: number | null;
  created_at: string;
}

export interface Lead {
  id: number;
  customer_name: string;
  phone: string;
  product_id: number | null;
  product_interest: string;
  source: string;
  notes: string;
  order_status: 'New Enquiry' | 'Contacted' | 'Owner Approved Order' | 'Fulfilled' | 'Cancelled';
  order_amount: number;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  session_id: string;
  sender: 'customer' | 'bot';
  message: string;
  referenced_products: string | null;
  created_at: string;
}

export interface PostAnalytic {
  id: number;
  post_title: string;
  platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
  content_type: 'Post' | 'Reel' | 'Offer';
  product_id: number | null;
  product_name?: string;
  posted_date: string;
  reach: number;
  likes: number;
  saves: number;
  dms: number;
  is_verified_manual: number;
}

export interface CustomerReview {
  id: number;
  customer_name: string;
  product_id: number | null;
  product_name?: string;
  rating: number;
  comment: string;
  platform: string;
  created_at: string;
}

export interface AudienceProfile {
  id: number;
  segment_name: string;
  age_group: string;
  style_focus: string;
  locality: string;
  best_times: string;
  recommended_hashtags: string;
  micro_influencers: string;
  competitor_notes: string;
  created_at: string;
}
