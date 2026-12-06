import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { numberLocale } from '@/lib/providerText';
import { formatFarmerDate } from '@/lib/dateFormat';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { Package, Truck, CheckCircle, Clock } from 'lucide-react';

interface OrderManagementProps {
  userId?: string;
}

export function OrderManagement({ userId }: OrderManagementProps) {
  const { t, i18n } = useTranslation();
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    if (userId) {
      fetchOrders();
    }
  }, [userId]);

  const fetchOrders = async () => {
    const { data } = await supabase
      .from('marketplace_orders')
      .select(`
        *,
        seller:farmers!marketplace_orders_seller_id_fkey(name, store_name),
        items:order_items(*, product:marketplace_products(name, images))
      `)
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false });

    if (data) {
      setOrders(data);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <Clock className="w-4 h-4" />;
      case 'processing': return <Package className="w-4 h-4" />;
      case 'shipped': return <Truck className="w-4 h-4" />;
      case 'delivered': return <CheckCircle className="w-4 h-4" />;
      default: return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'secondary';
      case 'processing': return 'default';
      case 'shipped': return 'default';
      case 'delivered': return 'default';
      case 'cancelled': return 'destructive';
      default: return 'secondary';
    }
  };

  if (!userId) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">{t('market.ui.login_orders')}</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-12">
        <Package className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">{t('market.ui.no_orders')}</h3>
        <p className="text-muted-foreground">{t('market.ui.no_orders_hint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {orders.map((order) => (
        <article key={order.id} className="rounded-[var(--lf-r)] border border-border bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-foreground">{t('market.ui.order_no', { number: order.order_number })}</h3>
              <p className="lf-cap text-muted-foreground">{formatFarmerDate(new Date(order.created_at), i18n.language)}</p>
            </div>
            <Badge variant={getStatusColor(order.order_status)} className="shrink-0">
              <span className="flex items-center gap-1">
                {getStatusIcon(order.order_status)}
                {t(`market.order.status.${order.order_status}`, { defaultValue: order.order_status })}
              </span>
            </Badge>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-2">
            <span className="lf-cap text-muted-foreground">{t('market.cart.total')}</span>
            <span className="text-base font-bold text-foreground">₹{Number(order.total_amount).toLocaleString(numberLocale())}</span>
          </div>
          {order.tracking_number && (
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="lf-cap text-muted-foreground">{t('market.ui.tracking')}</span>
              <span className="min-w-0 break-all text-right font-mono text-sm">{order.tracking_number}</span>
            </div>
          )}
          <Button className="mt-2.5 h-11 w-full rounded-full" variant="outline">{t('market.order.view_details')}</Button>
        </article>
      ))}
    </div>
  );
}