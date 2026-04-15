const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { supabase } = require('../db/supabase');
const { requireAuth, requireOwner } = require('../middleware/auth');

// GET /api/admin/admins — list all admins (owner only)
router.get('/', requireAuth, requireOwner, async (req, res) => {
    try {
        const { data: admins, error } = await supabase
            .from('admins')
            .select('id, username, role, created_at')
            .order('created_at', { ascending: true });

        if (error) throw error;
        res.json({ admins });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/admins — create admin (owner only)
router.post('/', requireAuth, requireOwner, async (req, res) => {
    try {
        const { username, password, role } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password required' });
        }

        const { data: existing } = await supabase
            .from('admins')
            .select('id')
            .eq('username', username)
            .single();

        if (existing) {
            return res.status(409).json({ error: 'Username already exists' });
        }

        const hash = bcrypt.hashSync(password, 10);
        const adminRole = role === 'owner' ? 'owner' : 'staff';

        const { data: admin, error } = await supabase
            .from('admins')
            .insert([{ username, password_hash: hash, role: adminRole }])
            .select('id, username, role')
            .single();

        if (error) throw error;

        res.status(201).json({ admin });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/admins/:id — delete admin (owner only)
router.delete('/:id', requireAuth, requireOwner, async (req, res) => {
    try {
        const { id } = req.params;

        // Can't delete yourself
        if (id === req.admin.id) {
            return res.status(400).json({ error: 'Cannot delete your own account' });
        }

        const { error } = await supabase.from('admins').delete().eq('id', id);
        if (error) throw error;

        res.json({ message: 'Admin deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
