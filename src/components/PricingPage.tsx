import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { Check, Star, Crown, Sparkles, ArrowLeft, CreditCard, Shield, Users } from 'lucide-react';

export function PricingPage({ onBack }: { onBack?: () => void }) {
  const { subscription, user, needsSubscription, organization, canManage, refreshProfile } = useAuth();
  const [loading, setLoading] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Whop regresa con ?whop=<compra>&plan=... en la redirect_url.
    const sessionId = params.get('whop');
    const plan = params.get('plan');

    if (sessionId && plan) {
      verifySession(sessionId, plan);
    }
  }, []);

  async function verifySession(sessionId: string, plan: string) {
    setVerifying(true);
    try {
      const data = await api.post('/api/checkout/verify-session', { sessionId, plan });
      const amount = data?.amount || (plan === 'monthly' ? 15 : 180);
      const conversionId = data?.conversionId || data?.orderID || sessionId;
      (window as any).goaffpro_order = {
        number: conversionId,
        total: amount,
      };
      if (typeof (window as any).goaffproTrackConversion !== 'undefined') {
        (window as any).goaffproTrackConversion((window as any).goaffpro_order);
      }
      alert(data?.isRenewal ? 'Suscripción renovada exitosamente!' : 'Suscripción activada exitosamente!');
      window.location.href = window.location.origin;
    } catch (err) {
      alert('Error verificando pago: ' + (err as Error).message);
      console.error('Verification error:', err);
    }
    setVerifying(false);
  }

  async function handleSubscribe(plan: 'monthly' | 'yearly') {
    if (!user) return;
    setLoading(plan);

    try {
      const data = await api.post('/api/checkout/create-session', { plan });
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      alert('Error: ' + (err as Error).message);
      console.error(err);
    }

    setLoading(null);
  }

  async function handleCancel() {
    if (!confirm('¿Cancelar la suscripción? No se te volverá a cobrar y tu clínica conserva el plan hasta el final del periodo ya pagado.')) return;
    setCanceling(true);
    try {
      await api.post('/api/checkout/cancel');
      await refreshProfile();
    } catch (err) {
      alert('No se pudo cancelar: ' + (err as Error).message);
      console.error(err);
    }
    setCanceling(false);
  }

  const paidUntil = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  const plans = [
    {
      name: 'Mensual',
      icon: Star,
      price: '$15',
      period: '/mes',
      seats: 5,
      features: ['Hasta 5 usuarios (doctores y asistentes)', 'Pacientes y citas ilimitados', 'Historias clínicas y recetas', 'Asistente IA por profesional', 'Analíticas de la clínica'],
      plan: 'monthly' as const,
      current: subscription?.plan === 'monthly' && !needsSubscription,
      popular: true,
    },
    {
      name: 'Anual',
      icon: Crown,
      price: '$180',
      period: '/año',
      seats: 10,
      badge: 'Renovación anual',
      features: ['Hasta 10 usuarios', 'Todo lo del plan Mensual', 'Un solo cobro al año', 'Soporte prioritario'],
      plan: 'yearly' as const,
      current: subscription?.plan === 'yearly' && !needsSubscription,
    },
  ];

  if (verifying) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 glass rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
            <Sparkles className="w-6 h-6 text-slate-700" />
          </div>
          <p className="text-slate-700">Verificando pago…</p>
          <p className="muted mt-1">Por favor espera un momento</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-10 px-4">
      <div className="max-w-4xl mx-auto">
        {onBack && (
          <button onClick={onBack} className="btn-soft mb-6">
            <ArrowLeft className="w-4 h-4" />
            Volver
          </button>
        )}
        <div className="text-center mb-10">
          <span className="icon-btn mx-auto mb-4">
            <Sparkles className="w-4 h-4" />
          </span>
          <p className="text-2xl font-light text-slate-600">{organization?.name}</p>
          <h1 className="text-4xl font-semibold text-slate-900">
            {needsSubscription && subscription?.plan !== 'free' ? 'Tu suscripción expiró' : 'Elige el plan de tu clínica'}
          </h1>
          <p className="muted mt-2">Precios en dólares (USD). Es una suscripción por clínica que se renueva automáticamente; todos los miembros comparten el plan.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl mx-auto mb-8">
          {plans.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.plan} className={`relative card p-7 flex flex-col ${p.popular ? 'ring-2 ring-ink' : ''}`}>
                {(p.popular || p.badge) && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-ink text-white text-xs px-4 py-1">
                    {p.badge || 'Más popular'}
                  </span>
                )}
                <div className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-full bg-white/90 flex items-center justify-center shadow-sm">
                    <Icon className="w-5 h-5 text-slate-700" />
                  </span>
                  <span className="badge bg-white/80 text-slate-600">
                    <Users className="w-3 h-3 mr-1" />
                    {p.seats} usuarios
                  </span>
                </div>
                <h3 className="mt-5 text-xl text-slate-900">{p.name}</h3>
                <p className="mt-1">
                  <span className="text-5xl font-light text-slate-900">{p.price}</span>
                  <span className="text-slate-500">{p.period}</span>
                </p>
                <div className="flex-1 space-y-2.5 my-6">
                  {p.features.map((f) => (
                    <div key={f} className="flex items-center gap-2 text-sm text-slate-700">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                      {f}
                    </div>
                  ))}
                </div>
                {p.current ? (
                  <button disabled className="btn-soft w-full py-3">
                    <Check className="w-4 h-4" />
                    Plan actual
                  </button>
                ) : (
                  <button onClick={() => handleSubscribe(p.plan)} disabled={loading === p.plan} className="btn-ink w-full py-3">
                    {loading === p.plan ? (
                      <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" />
                        Pagar con Whop
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {canManage && (subscription?.can_cancel || (subscription?.cancel_at_period_end && !needsSubscription)) && (
          <div className="card p-6 max-w-3xl mx-auto mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg text-slate-900">Tu suscripción</h3>
              <p className="muted mt-1">
                {subscription.cancel_at_period_end
                  ? `Cancelada: no se te volverá a cobrar${paidUntil ? ` y conservas el plan hasta el ${paidUntil}` : ''}.`
                  : `Plan ${subscription.plan === 'yearly' ? 'anual' : 'mensual'}. Se renueva automáticamente hasta que la canceles.`}
              </p>
            </div>
            {subscription.can_cancel && (
              <button onClick={handleCancel} disabled={canceling} className="btn-soft shrink-0">
                {canceling ? 'Cancelando…' : 'Cancelar suscripción'}
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-6 muted">
          <span className="flex items-center gap-2">
            <Shield className="w-4 h-4" />
            Pago seguro con Whop
          </span>
          <span className="flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            Cancela cuando quieras
          </span>
        </div>
      </div>
    </div>
  );
}
