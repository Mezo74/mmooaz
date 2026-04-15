const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { supabase } = require('../db/supabase');
const { requireAuth } = require('../middleware/auth');

function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// ===================== PUBLIC =====================

// GET /api/categories — active categories only
router.get('/', async (req, res) => {
    try {
        const { data: categories, error } = await supabase
            .from('categories')
            .select('*')
            .eq('active', true)
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true });

        if (error) throw error;
        res.json({ categories });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===================== ADMIN =====================

// GET /api/admin/categories — all categories
router.get('/admin', requireAuth, async (req, res) => {
    try {
        const { data: categories, error } = await supabase
            .from('categories')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true });

        if (error) throw error;
        res.json({ categories });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/categories
router.post('/admin', requireAuth, async (req, res) => {
    try {
        const { name, description, icon, sort_order, active } = req.body;
        if (!name) return res.status(400).json({ error: 'Category name is required' });

        let slug = slugify(name);
        const { data: existing } = await supabase.from('categories').select('id').eq('slug', slug).single();
        if (existing) slug = slug + '-' + Date.now();

        const { data: category, error } = await supabase
            .from('categories')
            .insert([{
                name, slug, description, icon, sort_order, active
            }])
            .select()
            .single();

        if (error) throw error;
        res.status(201).json({ category });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/admin/categories/:id
router.put('/admin/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { data: category, error } = await supabase
            .from('categories')
            .update(req.body)
            .eq('id', id)
            .select()
            .single();

        if (error) return res.status(404).json({ error: 'Category not found or update failed' });
        res.json({ category });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/categories/:id
router.delete('/admin/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        
        // Supabase handles foreign keys if set up correctly, but let's be explicit if needed
        // In our schema, products category_id is SET NULL on delete
        const { error } = await supabase.from('categories').delete().eq('id', id);
        if (error) throw error;

        res.json({ message: 'Category deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
