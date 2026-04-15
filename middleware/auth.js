const jwt = require('jsonwebtoken');
const { supabase } = require('../db/supabase');

const JWT_SECRET = process.env.JWT_SECRET || 'mezo_store_secret_key_change_in_production';

async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Fetch admin from Supabase
        const { data: admin, error } = await supabase
            .from('admins')
            .select('id, username, role')
            .eq('id', decoded.id)
            .single();

        if (error || !admin) {
            return res.status(401).json({ error: 'Invalid token' });
        }
        
        req.admin = admin;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

function requireOwner(req, res, next) {
    if (req.admin.role !== 'owner') {
        return res.status(403).json({ error: 'Owner access required' });
    }
    next();
}

module.exports = { requireAuth, requireOwner, JWT_SECRET };
