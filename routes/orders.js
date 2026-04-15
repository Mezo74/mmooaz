const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabase');
const { requireAuth } = require('../middleware/auth');

function generateOrderNumber() {
    const prefix = 'MEZO';
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${timestamp}-${random}`;
}

// ===================== PUBLIC =====================

// POST /api/orders — create order from checkout
router.post('/', async (req, res) => {
    try {
        const { customer_email, customer_name, items, payment_method, promo_code } = req.body;
        if (!customer_email || !items || !items.length) {
            return res.status(400).json({ error: 'Email and items are required' });
        }

        // Calculate totals
        let subtotal = 0;
        const orderItems = [];
        const itemIds = items.map(i => i.id);

        // Fetch all products in one go
        const { data: products, error: productsError } = await supabase
            .from('products')
            .select('*')
            .in('id', itemIds)
            .eq('active', true);

        if (productsError) throw productsError;

        for (const item of items) {
            const product = products.find(p => p.id === item.id);
            if (!product) continue;

            const qty = item.qty || 1;
            subtotal += product.price * qty;
            orderItems.push({
                id: product.id,
                name: product.name,
                emoji: product.emoji,
                price: product.price,
                qty: qty,
                delivery_type: product.delivery_type
            });
        }

        if (!orderItems.length) {
            return res.status(400).json({ error: 'No valid products found' });
        }

        // Fetch settings for fee
        const { data: feeSetting } = await supabase.from('settings').select('value').eq('key', 'fee_percentage').single();
        const feeRate = feeSetting ? parseFloat(feeSetting.value) / 100 : 0.02;
        const fee = Math.round(subtotal * feeRate * 100) / 100;
        
        let discount = 0;
        if (promo_code && (promo_code.toUpperCase() === 'MEZO10' || promo_code.toUpperCase() === 'NEON10')) {
            discount = Math.round(subtotal * 0.1 * 100) / 100;
        }

        const total = Math.round((subtotal + fee - discount) * 100) / 100;
        const orderNumber = generateOrderNumber();

        // Check for instant delivery
        let deliveryStatus = 'pending';
        const deliveryData = {};
        const allInstant = orderItems.every(i => i.delivery_type === 'instant');

        if (allInstant) {
            deliveryStatus = 'delivered';
            for (const item of orderItems) {
                const product = products.find(p => p.id === item.id);
                if (product && product.delivery_data) {
                    deliveryData[item.id] = product.delivery_data;
                }
            }
        }

        const { data: order, error: orderError } = await supabase
            .from('orders')
            .insert([{
                order_number: orderNumber,
                customer_email,
                customer_name: customer_name || '',
                items: orderItems,
                subtotal,
                fee,
                discount,
                total,
                status: 'completed',
                delivery_status: deliveryStatus,
                delivery_data: deliveryData,
                promo_code: promo_code || '',
                payment_method: payment_method || 'card'
            }])
            .select()
            .single();

        if (orderError) throw orderError;
        res.status(201).json({ order });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===================== ADMIN =====================

// GET /api/admin/orders
router.get('/admin', requireAuth, async (req, res) => {
    try {
        const { status, delivery_status } = req.query;
        let query = supabase.from('orders').select('*');

        if (status) query = query.eq('status', status);
        if (delivery_status) query = query.eq('delivery_status', delivery_status);

        const { data: orders, error } = await query.order('created_at', { ascending: false });
        if (error) throw error;
        res.json({ orders });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/orders/:id
router.get('/admin/:id', requireAuth, async (req, res) => {
    try {
        const { data: order, error } = await supabase.from('orders').select('*').eq('id', req.params.id).single();
        if (error || !order) return res.status(404).json({ error: 'Order not found' });
        res.json({ order });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/admin/orders/:id/status
router.put('/admin/:id/status', requireAuth, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['pending', 'completed', 'cancelled'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const { data: order, error } = await supabase
            .from('orders')
            .update({ status, updated_at: new Date().toISOString() })
            .eq('id', req.params.id)
            .select()
            .single();

        if (error) return res.status(404).json({ error: 'Order not found' });
        res.json({ message: 'Order status updated', status });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/admin/orders/:id/deliver
router.put('/admin/:id/deliver', requireAuth, async (req, res) => {
    try {
        const { delivery_data } = req.body;
        const { data: order, error } = await supabase
            .from('orders')
            .update({ 
                delivery_status: 'delivered', 
                delivery_data: delivery_data || {}, 
                updated_at: new Date().toISOString() 
            })
            .eq('id', req.params.id)
            .select()
            .single();

        if (error) return res.status(404).json({ error: 'Order not found' });
        res.json({ message: 'Order delivered', delivery_status: 'delivered' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
