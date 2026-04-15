const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabase');
const { requireAuth } = require('../middleware/auth');

// GET /api/admin/analytics/overview
router.get('/overview', requireAuth, async (req, res) => {
    try {
        const [
            { count: totalOrders },
            { count: completedOrders },
            { data: revenueData },
            { count: totalProducts },
            { count: pendingDeliveries },
            { data: todayRevenueData }
        ] = await Promise.all([
            supabase.from('orders').select('*', { count: 'exact', head: true }),
            supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'completed'),
            supabase.from('orders').select('total').eq('status', 'completed'),
            supabase.from('products').select('*', { count: 'exact', head: true }).eq('active', true),
            supabase.from('orders').select('*', { count: 'exact', head: true }).eq('delivery_status', 'pending').eq('status', 'completed'),
            supabase.from('orders').select('total').eq('status', 'completed').gte('created_at', new Date().toISOString().split('T')[0])
        ]);

        const totalRevenue = (revenueData || []).reduce((sum, o) => sum + (parseFloat(o.total) || 0), 0);
        const todayRevenue = (todayRevenueData || []).reduce((sum, o) => sum + (parseFloat(o.total) || 0), 0);

        res.json({
            overview: {
                total_orders: totalOrders || 0,
                completed_orders: completedOrders || 0,
                total_revenue: totalRevenue,
                total_products: totalProducts || 0,
                pending_deliveries: pendingDeliveries || 0,
                today_revenue: todayRevenue
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/analytics/bestsellers
router.get('/bestsellers', requireAuth, async (req, res) => {
    try {
        const { data: orders, error } = await supabase
            .from('orders')
            .select('items')
            .eq('status', 'completed');

        if (error) throw error;

        const productSales = {};

        orders.forEach(order => {
            const items = order.items || [];
            items.forEach(item => {
                if (!productSales[item.id]) {
                    productSales[item.id] = { id: item.id, name: item.name, emoji: item.emoji || '📦', total_qty: 0, total_revenue: 0 };
                }
                productSales[item.id].total_qty += item.qty || 1;
                productSales[item.id].total_revenue += (parseFloat(item.price) || 0) * (item.qty || 1);
            });
        });

        const bestsellers = Object.values(productSales)
            .sort((a, b) => b.total_revenue - a.total_revenue)
            .slice(0, 10);

        res.json({ bestsellers });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/analytics/daily
router.get('/daily', requireAuth, async (req, res) => {
    try {
        const { days = 7 } = req.query;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - parseInt(days));

        // Supabase doesn't support complex GROUP BY in simple REST queries easily
        // We fetch the raw data and group in JS, or use a RPC if available.
        // For simplicity with the standard SDK, we fetch and group.
        const { data: orders, error } = await supabase
            .from('orders')
            .select('created_at, total')
            .eq('status', 'completed')
            .gte('created_at', startDate.toISOString());

        if (error) throw error;

        const daily = {};
        orders.forEach(o => {
            const date = o.created_at.split('T')[0];
            if (!daily[date]) daily[date] = { date, orders: 0, revenue: 0 };
            daily[date].orders++;
            daily[date].revenue += parseFloat(o.total) || 0;
        });

        const stats = Object.values(daily).sort((a, b) => a.date.localeCompare(b.date));
        res.json({ daily_stats: stats });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
