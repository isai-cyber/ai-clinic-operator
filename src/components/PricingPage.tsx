import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import {
  Check,
  Star,
  Crown,
  Activity,
  ArrowLeft,
  CreditCard,
  Shield,
} from 'lucide-react';

export function PricingPage() {
  const { profile, subscription, user, needsSubscription } = useAuth();
  const [loading, setLoading] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const plan = params.get('plan');

    if (sessionId && plan) {
      verifySession(sessionId, plan);
    }
  }, []);

  async function verifySession(sessionId: string, plan: string) {
    setVerifying(true);
    try {
      const data = await api.post('/api/checkout/verify-session', { sessionId, plan });
      const amount = data?.amount || (plan === 'monthly' ? 25 : 197);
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

  const plans = [
    {
      name: 'Mensual',
      icon: Star,
      price: '$10',
      period: '/mes',
      features: [
        'Pacientes ilimitados',
        'Citas ilimitadas',
        'Historias clínicas completas',
        'Teleconsulta',
        'Exportar PDF',
        'Plantillas personalizadas',
        'Soporte prioritario',
      ],
      disabled: [],
      plan: 'monthly' as const,
      color: 'from-blue-500 to-green-500',
      current: subscription?.plan === 'monthly',
      popular: true,
    },
    {
      name: 'Anual',
      icon: Crown,
      price: '$87',
      period: '/año',
      badge: 'Ahorra $33',
      features: [
        'Todo del plan Mensual',
        '2 meses gratis',
        'Soporte prioritario VIP',
        'Actualizaciones anticipadas',
      ],
      disabled: [],
      plan: 'yearly' as const,
      color: 'from-purple-500 to-pink-500',
      current: subscription?.plan === 'yearly',
    },
  ];

  if (verifying) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-green-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-green-500 rounded-2xl flex items-center justify-center shadow-xl mx-auto mb-4 animate-pulse">
            <Activity className="w-9 h-9 text-white" />
          </div>
          <p className="text-slate-700 font-medium">Verificando pago...</p>
          <p className="text-slate-500 text-sm mt-1">Por favor espera un momento</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-green-50 py-12 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-green-500 rounded-2xl flex items-center justify-center shadow-xl mx-auto mb-4">
            <Activity className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-slate-800 mb-2">
            {needsSubscription ? 'Tu suscripción ha expirado' : 'Elige tu Plan'}
          </h1>
          <p className="text-slate-500 text-lg">
            {needsSubscription ? (
              <span className="text-red-500 font-medium">Selecciona un plan para continuar usando DrMedicalSoft Pro</span>
            ) : (
              <>Bienvenido, <span className="font-semibold text-slate-700">{profile?.full_name || user?.email}</span></>
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto mb-8">
          {plans.map((p) => {
            const Icon = p.icon;
            const isActive = p.current;
            return (
              <div
                key={p.plan}
                className={`relative bg-white/80 backdrop-blur-lg rounded-2xl border-2 p-6 flex flex-col transition-all ${
                  p.popular
                    ? 'border-blue-400 shadow-xl scale-105'
                    : 'border-slate-200 shadow-sm hover:shadow-lg'
                }`}
              >
                {p.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-blue-500 to-green-500 text-white text-xs font-bold px-4 py-1 rounded-full">
                    MÁS POPULAR
                  </div>
                )}
                {p.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs font-bold px-4 py-1 rounded-full">
                    {p.badge}
                  </div>
                )}

                <div className="text-center mb-6">
                  <div className={`w-12 h-12 bg-gradient-to-br ${p.color} rounded-xl flex items-center justify-center mx-auto mb-3`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">{p.name}</h3>
                  <div className="mt-2">
                    <span className="text-4xl font-bold text-slate-800">{p.price}</span>
                    <span className="text-slate-500">{p.period}</span>
                  </div>
                </div>

                <div className="flex-1 space-y-3 mb-6">
                  {p.features.map((f, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Check className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span className="text-sm text-slate-700">{f}</span>
                    </div>
                  ))}
                  {p.disabled.map((f, i) => (
                    <div key={i} className="flex items-center gap-2 opacity-40">
                      <span className="w-5 h-5 flex items-center justify-center text-slate-400 flex-shrink-0">—</span>
                      <span className="text-sm text-slate-500 line-through">{f}</span>
                    </div>
                  ))}
                </div>

                {isActive ? (
                  <button
                    disabled
                    className="w-full py-3 rounded-xl font-medium bg-green-100 text-green-700 flex items-center justify-center gap-2"
                  >
                    <Check className="w-5 h-5" />
                    Plan Actual
                  </button>
                ) : (
                  <button
                    onClick={() => handleSubscribe(p.plan)}
                    disabled={loading === p.plan}
                    className={`w-full py-3 rounded-xl font-medium text-white bg-gradient-to-r ${p.color} hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50`}
                  >
                    {loading === p.plan ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5" />
                        Pagar con Stripe
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-6 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-green-500" />
            Pago seguro con Stripe
          </div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-500" />
            Cancela cuando quieras
          </div>
        </div>

        {!needsSubscription && (
          <div className="mt-8 text-center">
            <a
              href="/"
              onClick={(e) => { e.preventDefault(); window.location.reload(); }}
              className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-700 font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              Ir al Dashboard
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
