const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { supabase } = require('../db/supabase');
const { requireAuth } = require('../middleware/auth');

// Multer config for image uploads (Note: Local storage won't persist on Vercel)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'public', 'uploads')),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, uuidv4() + ext);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = /jpeg|jpg|png|gif|webp|svg/;
        const ext = allowed.test(path.extname(file.originalname).toLowerCase());
        const mime = allowed.test(file.mimetype);
        cb(null, ext && mime);
    }
});

function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// ===================== PUBLIC =====================

// GET /api/products — active products with category info
router.get('/', async (req, res) => {
    try {
        const { category, search } = req.query;
        
        let query = supabase
            .from('products')
            .select('*, categories(name, slug)')
            .eq('active', true);

        if (category) {
            query = query.eq('categories.slug', category);
        }
        
        if (search) {
            query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
        }

        const { data: products, error } = await query.order('created_at', { ascending: false });

        if (error) throw error;

        // Flatten category info
        const formatted = products.map(p => ({
            ...p,
            category_name: p.categories?.name,
            category_slug: p.categories?.slug,
            delivery_data: undefined // Don't expose delivery_data to public
        }));

        res.json({ products: formatted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/products/:slug
router.get('/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        const { data: product, error } = await supabase
            .from('products')
            .select('*, categories(name, slug)')
            .or(`slug.eq.${slug},id.eq.${slug}`)
            .eq('active', true)
            .single();

        if (error || !product) return res.status(404).json({ error: 'Product not found' });

        const formatted = {
            ...product,
            category_name: product.categories?.name,
            category_slug: product.categories?.slug,
            delivery_data: undefined
        };

        res.json({ product: formatted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===================== ADMIN =====================

// GET /api/admin/products — all products
router.get('/admin/all', requireAuth, async (req, res) => {
    try {
        const { data: products, error } = await supabase
            .from('products')
            .select('*, categories(name)')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const formatted = products.map(p => ({
            ...p,
            category_name: p.categories?.name
        }));

        res.json({ products: formatted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/products
router.post('/admin', requireAuth, async (req, res) => {
    try {
        const { name, description, price, original_price, category_id, badge, emoji, delivery_type, delivery_data, active, features } = req.body;
        if (!name) return res.status(400).json({ error: 'Product name is required' });

        let slug = slugify(name);
        const { data: existing } = await supabase.from('products').select('id').eq('slug', slug).single();
        if (existing) slug = slug + '-' + Date.now();

        const { data: product, error } = await supabase
            .from('products')
            .insert([{
                name, slug, description, price, original_price, category_id, badge, emoji, 
                delivery_type, delivery_data, active, features
            }])
            .select()
            .single();

        if (error) throw error;
        res.status(201).json({ product });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/admin/products/:id
router.put('/admin/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { data: product, error } = await supabase
            .from('products')
            .update({
                ...req.body,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();

        if (error) return res.status(404).json({ error: 'Product not found or update failed' });
        res.json({ product });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/products/:id
router.delete('/admin/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) throw error;
        res.json({ message: 'Product deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/products/:id/images — upload images
router.post('/admin/:id/images', requireAuth, upload.array('images', 5), async (req, res) => {
    try {
        const { id } = req.params;
        const { data: existing, error: getError } = await supabase.from('products').select('images').eq('id', id).single();
        if (getError || !existing) return res.status(404).json({ error: 'Product not found' });

        const currentImages = existing.images || [];
        const newImages = req.files.map(f => '/uploads/' + f.filename);
        const allImages = [...currentImages, ...newImages];

        const { data: updated, error: updateError } = await supabase
            .from('products')
            .update({ images: allImages, updated_at: new Date().toISOString() })
            .eq('id', id)
            .select()
            .single();

        if (updateError) throw updateError;
        res.json({ images: allImages });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
