import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { BusinessSettings, Product } from '../types.ts';
import { ProductImage } from './ProductImage.tsx';

interface ProductCatalogProps {
  products: Product[];
  settings: BusinessSettings;
  onRefresh: () => Promise<void>;
  onCreateContentForProduct: (productId: number) => void;
}

const CATEGORIES = ['All', 'Chains', 'Rings', 'Bracelets', 'Pendants', 'Combos'];
const PRESET_IMAGES = [
  { label: 'Silver Cuban Link', url: '/src/assets/images/cuban_chain_silver_1796311365233.jpg' },
  { label: 'Gold Figaro Chain', url: '/src/assets/images/figaro_chain_gold_1796311364238.jpg' },
  { label: 'Obsidian Signet Ring', url: '/src/assets/images/signet_ring_steel_1796311365910.jpg' },
  { label: 'Leather Gunmetal Cuff', url: '/src/assets/images/leather_cuff_bracelet_1796311365255.jpg' },
  { label: 'Hex Rope Pendant', url: '/src/assets/images/rope_chain_pendant_1796311365639.jpg' },
];

export const ProductCatalog: React.FC<ProductCatalogProps> = ({
  products,
  settings,
  onRefresh,
  onCreateContentForProduct,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Chains');
  const [price, setPrice] = useState('');
  const [material, setMaterial] = useState('');
  const [description, setDescription] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [imageUrl, setImageUrl] = useState(PRESET_IMAGES[0].url);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const currency = settings.currency_symbol || '₹';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch = categoryFilter === 'All' || p.category === categoryFilter;
      const textMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.material.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [products, search, categoryFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setCategory('Chains');
    setPrice('');
    setMaterial('316L Stainless Steel');
    setDescription('');
    setStockQty('10');
    setImageUrl(PRESET_IMAGES[0].url);
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditing(product);
    setName(product.name);
    setCategory(product.category);
    setPrice(String(product.price));
    setMaterial(product.material);
    setDescription(product.description);
    setStockQty(String(product.stock_qty));
    setImageUrl(product.image_url);
    setError(null);
    setModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const numPrice = Number(price);
    const numStock = Number(stockQty);

    if (name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setError('Enter a valid price greater than 0.');
      return;
    }
    if (!Number.isInteger(numStock) || numStock < 0) {
      setError('Stock quantity must be a whole number (0 or more).');
      return;
    }
    if (material.trim().length < 2) {
      setError('Material is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        price: numPrice,
        material: material.trim(),
        description: description.trim(),
        stock_qty: numStock,
        image_url: imageUrl,
      };

      if (editing) {
        await apiRequest(`/api/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Product Catalog
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Live inventory powering your AI Content Studio and Customer DM Chatbot
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chains, rings, materials..."
            className="w-full bg-[#111114] border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111114] border border-zinc-800 rounded-lg overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#111114] border border-zinc-800 rounded-xl p-12 text-center">
          <p className="text-sm text-zinc-400">No products match your current filter.</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200"
          >
            Add First Product
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((product) => (
            <article
              key={product.id}
              className="bg-[#111114] border border-zinc-800 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-zinc-950 relative overflow-hidden border-b border-zinc-800">
                <ProductImage
                  src={product.image_url}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>{product.category}</span>
                  <span
                    className={`font-medium ${
                      product.availability === 'In Stock'
                        ? 'text-emerald-400'
                        : product.availability === 'Low Stock'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {product.availability} · <span className="font-mono tabular-nums">{product.stock_qty}</span> left
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-3 mt-2">
                  <h2 className="font-display text-base font-semibold text-white leading-snug">
                    {product.name}
                  </h2>
                  <span className="font-mono text-base font-semibold text-white tabular-nums shrink-0">
                    {currency}
                    {product.price.toLocaleString()}
                  </span>
                </div>

                <div className="text-xs text-zinc-400 mt-1.5">{product.material}</div>
                <p className="text-xs text-zinc-500 mt-2 line-clamp-2 flex-1">
                  {product.description}
                </p>

                <div className="pt-4 mt-4 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onCreateContentForProduct(product.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg hover:bg-zinc-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Create Post</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-900 transition-colors"
                      aria-label={`Edit ${product.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      className="p-2 text-zinc-400 hover:text-rose-400 rounded-lg hover:bg-zinc-900 transition-colors"
                      aria-label={`Delete ${product.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {editing ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Heavyweight Silver Cuban Link Chain"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="2499"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Material *
                </label>
                <input
                  type="text"
                  required
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="e.g., 316L Surgical Steel, 925 Silver Plated"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Chain width, length options, tarnish resistance, styling notes..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Product Image
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-lg overflow-hidden border border-zinc-800 shrink-0">
                    <ProductImage src={imageUrl} alt="Preview" className="w-full h-full" />
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-200 hover:bg-zinc-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                    <select
                      value={PRESET_IMAGES.some((p) => p.url === imageUrl) ? imageUrl : ''}
                      onChange={(e) => {
                        if (e.target.value) setImageUrl(e.target.value);
                      }}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none"
                    >
                      <option value="">Choose studio preset image...</option>
                      {PRESET_IMAGES.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-zinc-800 rounded-xl w-full max-w-sm p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Delete Product?</h2>
            <p className="text-xs text-zinc-400">
              Are you sure you want to remove <strong className="text-white">{deleteTarget.name}</strong> from your live catalog?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-500 disabled:opacity-50"
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
