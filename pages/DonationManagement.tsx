
import React, { useState, useEffect, useRef } from 'react';
import { Donation, UserRole, MedicalRecord, DonationCategory, Child, SponsorshipPeriod } from '../types';
import { detectFraud } from '../services/aiModels';
import { api } from '../services/api';
import InspirationalQuote from '../components/InspirationalQuote';

interface DonationManagementProps {
  donations: Donation[];
  medicalRecords: MedicalRecord[];
  onAddDonation: (donation: Donation) => void;
  userRole: UserRole;
  children: Child[];
}

const DonationManagement: React.FC<DonationManagementProps> = ({ donations, medicalRecords, onAddDonation, userRole, children }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'paypal'>('razorpay');

  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [razorpaySdkReady, setRazorpaySdkReady] = useState(false);
  const [razorpayCurrency, setRazorpayCurrency] = useState('INR');
  const [razorpayError, setRazorpayError] = useState<string | null>(null);

  const [paypalConfigured, setPaypalConfigured] = useState(false);
  const [paypalClientId, setPaypalClientId] = useState('');
  const [paypalSdkReady, setPaypalSdkReady] = useState(false);
  const [paypalCurrency, setPaypalCurrency] = useState('INR');
  const [paypalError, setPaypalError] = useState<string | null>(null);
  const [selectedChildren, setSelectedChildren] = useState<string[]>([]);
  const [formData, setFormData] = useState({
    donorName: '',
    amount: '',
    type: 'Medical Relief' as DonationCategory,
    message: '',
    period: SponsorshipPeriod.ONE_TIME
  });

  const isDonor = userRole === UserRole.DONOR;
  const isStaff = userRole !== UserRole.DONOR;
  const paypalButtonsRef = useRef<HTMLDivElement | null>(null);

  const loadPayPalSdk = async (clientId: string, currency: string) => {
    if ((window as any).paypal) return;

    await new Promise<void>((resolve, reject) => {
      const scriptId = 'paypal-sdk';
      const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load PayPal SDK')));
        return;
      }

      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture`;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load PayPal SDK'));
      document.body.appendChild(script);
    });
  };

  const loadRazorpaySdk = async () => {
    if ((window as any).Razorpay) return;

    await new Promise<void>((resolve, reject) => {
      const scriptId = 'razorpay-sdk';
      const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay SDK')));
        return;
      }

      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
      document.body.appendChild(script);
    });
  };

  const categories: { name: DonationCategory, icon: string, color: string, description: string, impact: string }[] = [
    { name: 'Child Sponsorship', icon: 'fa-child-reaching', color: 'text-indigo-400', description: 'Direct long-term support for a specific child.', impact: '₹2,500/mo = Full Support' },
    { name: 'Medical Relief', icon: 'fa-kit-medical', color: 'text-rose-500', description: 'Emergency procedures and vaccines.', impact: '₹1000 = Full checkup' },
    { name: 'Nutritional Support', icon: 'fa-bowl-rice', color: 'text-amber-500', description: 'Daily meals and supplements.', impact: '₹500 = 10 Healthy meals' },
    { name: 'Educational Kits', icon: 'fa-book-open', color: 'text-blue-500', description: 'School fees and stationary.', impact: '₹1500 = Term supplies' },
    { name: 'General Care', icon: 'fa-heart', color: 'text-emerald-500', description: 'Clothes and hygiene kits.', impact: '₹300 = 1 Hygiene kit' }
  ];

  // Auto-calculate amount for sponsorship
  useEffect(() => {
    if (formData.type === 'Child Sponsorship' && selectedChildren.length > 0) {
      const baseRate = 2500;
      let multiplier = 1;
      if (formData.period === SponsorshipPeriod.QUARTERLY) multiplier = 3;
      if (formData.period === SponsorshipPeriod.ANNUALLY) multiplier = 12;
      
      const total = baseRate * selectedChildren.length * multiplier;
      setFormData(prev => ({ ...prev, amount: total.toString() }));
    }
  }, [formData.type, selectedChildren, formData.period]);

  const toggleChildSelection = (id: string) => {
    setSelectedChildren(prev => 
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDonor) return;
    const amount = parseFloat(formData.amount);
    
    setIsProcessing(true);

    setTimeout(() => {
      const newDonation: Donation = {
        id: Math.random().toString(36).substr(2, 9),
        donorName: formData.donorName || (isDonor ? "Anonymous Donor" : "Manual Entry"),
        amount,
        date: new Date().toISOString().split('T')[0],
        type: formData.type,
        message: formData.message,
        isFlagged: false,
        sponsorshipPeriod: formData.type === 'Child Sponsorship' ? formData.period : undefined,
        targetChildIds: formData.type === 'Child Sponsorship' ? selectedChildren : undefined
      };

      const isSuspicious = detectFraud(newDonation, donations);
      if (isSuspicious) {
        newDonation.isFlagged = true;
        newDonation.reason = "Anomaly detected.";
      }

      onAddDonation(newDonation);
      setIsProcessing(false);
      setIsAdding(false);
      resetForm();
    }, 1500);
  };

  const resetForm = () => {
    setFormData({ donorName: '', amount: '', type: 'Medical Relief', message: '', period: SponsorshipPeriod.ONE_TIME });
    setSelectedChildren([]);
  };

  useEffect(() => {
    if (!isDonor || !isAdding) return;

    let cancelled = false;

    (async () => {
      const [pp, rz] = await Promise.all([
        api.getPayPalConfig(),
        api.getRazorpayConfig(),
      ]);

      if (cancelled) return;

      const ppConfigured = Boolean(pp?.configured && pp?.clientId);
      setPaypalConfigured(ppConfigured);
      setPaypalClientId((pp?.clientId || '').toString());
      setPaypalCurrency((pp?.currency || 'INR').toString());

      const rzConfigured = Boolean(rz?.configured && rz?.keyId);
      setRazorpayConfigured(rzConfigured);
      setRazorpayCurrency((rz?.currency || 'INR').toString());

      if (rzConfigured) setPaymentMethod('razorpay');
      else if (ppConfigured) setPaymentMethod('paypal');
    })();

    return () => { cancelled = true; };
  }, [isDonor, isAdding]);

  useEffect(() => {
    if (!isDonor || !isAdding || paymentMethod !== 'paypal') return;

    let cancelled = false;

    (async () => {
      setPaypalError(null);
      setPaypalSdkReady(false);

      if (!paypalConfigured || !paypalClientId) {
        setPaypalError('PayPal is not configured. Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in `.env.local` and restart the backend.');
        return;
      }

      try {
        await loadPayPalSdk(paypalClientId, paypalCurrency);
        if (cancelled) return;
        setPaypalSdkReady(true);
      } catch (err: any) {
        if (cancelled) return;
        setPaypalError(err?.message || 'Failed to load PayPal.');
      }
    })();

    return () => { cancelled = true; };
  }, [isDonor, isAdding, paymentMethod, paypalConfigured, paypalClientId, paypalCurrency]);

  useEffect(() => {
    if (!isDonor || !isAdding || paymentMethod !== 'razorpay') return;

    let cancelled = false;

    (async () => {
      setRazorpayError(null);
      setRazorpaySdkReady(false);

      if (!razorpayConfigured) {
        setRazorpayError('UPI gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in `.env.local` and restart the backend.');
        return;
      }

      try {
        await loadRazorpaySdk();
        if (cancelled) return;
        setRazorpaySdkReady(true);
      } catch (err: any) {
        if (cancelled) return;
        setRazorpayError(err?.message || 'Failed to load Razorpay.');
      }
    })();

    return () => { cancelled = true; };
  }, [isDonor, isAdding, paymentMethod, razorpayConfigured]);

  useEffect(() => {
    if (!isDonor || !isAdding || paymentMethod !== 'paypal' || !paypalSdkReady || paypalError) return;
    if (!paypalButtonsRef.current) return;

    const paypal = (window as any).paypal;
    if (!paypal?.Buttons) {
      setPaypalError('PayPal SDK did not initialize correctly.');
      return;
    }

    paypalButtonsRef.current.innerHTML = '';

    const amount = parseFloat(formData.amount);
    if (!amount || amount <= 0) return;

    const meta = {
      donorName: formData.donorName || "Anonymous Donor",
      type: formData.type,
      message: formData.message,
      sponsorshipPeriod: formData.type === 'Child Sponsorship' ? formData.period : undefined,
      targetChildIds: formData.type === 'Child Sponsorship' ? selectedChildren : undefined,
    };

    const buttons = paypal.Buttons({
      style: { layout: 'vertical', shape: 'pill', label: 'donate' },
      createOrder: async () => {
        setIsProcessing(true);
        try {
          const res = await api.createPayPalOrder({ amount, currency: paypalCurrency, ...meta });
          if (!res?.id) throw new Error(res?.detail || 'Failed to create PayPal order.');
          return res.id;
        } finally {
          setIsProcessing(false);
        }
      },
      onApprove: async (data: any) => {
        setIsProcessing(true);
        try {
          const res = await api.capturePayPalOrder(data.orderID, meta);
          const donation = res?.donation as Donation | undefined;
          if (!donation) throw new Error(res?.detail || 'Failed to capture PayPal payment.');

          const isSuspicious = detectFraud(donation, donations);
          if (isSuspicious) {
            donation.isFlagged = true;
            donation.reason = "Anomaly detected.";
          }

          onAddDonation(donation);
          setIsAdding(false);
          resetForm();
        } catch (err: any) {
          setPaypalError(err?.message || 'Payment failed.');
        } finally {
          setIsProcessing(false);
        }
      },
      onCancel: () => setIsProcessing(false),
      onError: () => {
        setPaypalError('Payment failed.');
        setIsProcessing(false);
      },
    });

    buttons.render(paypalButtonsRef.current);

    return () => {
      try { buttons.close(); } catch {}
    };
  }, [isDonor, isAdding, paymentMethod, paypalSdkReady, paypalError, formData, selectedChildren, paypalCurrency, donations]);

  const handleRazorpayCheckout = async () => {
    setRazorpayError(null);

    const amount = parseFloat(formData.amount);
    if (!amount || amount <= 0) {
      setRazorpayError('Enter a valid amount.');
      return;
    }

    if (!razorpaySdkReady || !(window as any).Razorpay) {
      setRazorpayError('Payment gateway is still loading.');
      return;
    }

    const meta = {
      donorName: formData.donorName || "Anonymous Donor",
      type: formData.type,
      message: formData.message,
      sponsorshipPeriod: formData.type === 'Child Sponsorship' ? formData.period : undefined,
      targetChildIds: formData.type === 'Child Sponsorship' ? selectedChildren : undefined,
    };

    setIsProcessing(true);
    try {
      const order = await api.createRazorpayOrder({ amount, currency: razorpayCurrency, ...meta });
      if (!order?.orderId || !order?.keyId) throw new Error(order?.detail || 'Failed to create Razorpay order.');

      const Razorpay = (window as any).Razorpay;
      const rzp = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'OrphanageCare360',
        description: `Donation - ${formData.type}`,
        order_id: order.orderId,
        method: {
          upi: true,
          card: true,
          netbanking: false,
          wallet: false,
          emi: false,
          paylater: false,
        },
        prefill: { name: meta.donorName },
        theme: { color: '#4f46e5' },
        modal: {
          ondismiss: () => setIsProcessing(false),
        },
        handler: async (response: any) => {
          setIsProcessing(true);
          try {
            const verify = await api.verifyRazorpayPayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });

            const donation = verify?.donation as Donation | undefined;
            if (!donation) throw new Error(verify?.detail || 'Failed to verify UPI payment.');

            const isSuspicious = detectFraud(donation, donations);
            if (isSuspicious) {
              donation.isFlagged = true;
              donation.reason = "Anomaly detected.";
            }

            onAddDonation(donation);
            setIsAdding(false);
            resetForm();
          } catch (err: any) {
            setRazorpayError(err?.message || 'Failed to verify payment.');
          } finally {
            setIsProcessing(false);
          }
        },
      });

      rzp.on('payment.failed', (err: any) => {
        setRazorpayError(err?.error?.description || 'Payment failed.');
        setIsProcessing(false);
      });

      rzp.open();
    } catch (err: any) {
      setRazorpayError(err?.message || 'Failed to start payment.');
      setIsProcessing(false);
    }
  };

  const totalFunds = donations.reduce((acc, d) => acc + d.amount, 0);
  const totalMedicalSpend = medicalRecords.reduce((acc, m) => acc + m.cost, 0);

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      {/* Top Header & Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
        <div className="lg:col-span-1 flex flex-col justify-center">
          <h1 className="text-3xl font-black mb-2 tracking-tighter">Transparency & Impact</h1>
          <p className="text-gray-500 text-sm">
            {isStaff ? 'Tracking allocations across critical care categories.' : 'Verified real-time reporting of funding and its direct impact on operations.'}
          </p>
        </div>
        <div className="bg-gradient-to-br from-green-500/10 to-transparent border border-green-500/20 rounded-[32px] p-8 flex items-center justify-between shadow-2xl">
          <div>
            <p className="text-[10px] text-green-500 uppercase font-black tracking-widest mb-1">Lifetime Funding</p>
            <h3 className="text-4xl font-black text-white">₹{totalFunds.toLocaleString()}</h3>
          </div>
          <div className="w-16 h-16 bg-green-500 rounded-3xl flex items-center justify-center text-2xl text-black shadow-lg shadow-green-500/20">
            <i className="fa-solid fa-vault"></i>
          </div>
        </div>
        <div className="bg-gradient-to-br from-indigo-500/10 to-transparent border border-indigo-500/20 rounded-[32px] p-8 flex items-center justify-between shadow-2xl">
          <div>
            <p className="text-[10px] text-indigo-500 uppercase font-black tracking-widest mb-1">Impact Delivered</p>
            <h3 className="text-4xl font-black text-white">₹{totalMedicalSpend.toLocaleString()}</h3>
          </div>
          <div className="w-16 h-16 bg-indigo-500 rounded-3xl flex items-center justify-center text-2xl text-white shadow-lg shadow-indigo-500/20">
            <i className="fa-solid fa-hand-holding-medical"></i>
          </div>
        </div>
      </div>

      {isDonor && <InspirationalQuote />}

      {/* Donation Portal Call to Action */}
      <div className="mb-12">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-black uppercase tracking-tighter ml-1">Current Priority Programs</h2>
          <button 
            onClick={() => {
              if (isAdding) resetForm();
              setIsAdding(!isAdding);
            }}
            className={`${isAdding ? 'bg-slate-800 text-slate-400' : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 hover:scale-105'} font-black px-8 py-4 rounded-2xl transition-all flex items-center uppercase tracking-widest text-xs`}
          >
            <i className={`fa-solid ${isAdding ? 'fa-xmark' : 'fa-hand-holding-heart'} mr-3 text-lg`}></i>
            {isAdding ? 'Close Portal' : (isDonor ? 'Contribute Now' : 'Record Donation')}
          </button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {categories.map((cat, i) => (
            <div 
              key={i} 
              onClick={() => {
                setFormData(prev => ({ ...prev, type: cat.name }));
                setIsAdding(true);
              }}
              className={`bg-slate-900/40 border p-6 rounded-[2rem] transition-all group cursor-pointer ${formData.type === cat.name && isAdding ? 'border-indigo-500 ring-1 ring-indigo-500/50 shadow-indigo-500/10 shadow-lg' : 'border-slate-800 hover:border-indigo-500/30'}`}
            >
              <div className={`w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center mb-4 ${cat.color} group-hover:scale-110 transition-transform`}>
                 <i className={`fa-solid ${cat.icon}`}></i>
              </div>
              <h4 className="font-black text-sm text-white mb-1">{cat.name}</h4>
              <p className="text-[9px] text-slate-500 leading-relaxed mb-3">{cat.description}</p>
              <div className="text-[9px] font-black text-indigo-400 uppercase tracking-tighter bg-indigo-500/5 py-1 px-2 rounded-lg">
                {cat.impact}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dynamic Donation Form */}
      {isAdding && (
        <div className="bg-[#0a0f1d] border border-slate-800 rounded-[3rem] p-10 mb-12 animate-in slide-in-from-top-6 duration-400 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/5 blur-[100px] rounded-full"></div>
          
          <h2 className="text-2xl font-black mb-10 uppercase tracking-tighter text-white flex items-center">
            <i className="fa-solid fa-credit-card mr-4 text-indigo-500"></i>
            {formData.type === 'Child Sponsorship' ? 'Child Sponsorship Program' : (isDonor ? 'Personal Contribution' : 'Staff Entry')}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-8 relative z-10">
            {/* Sponsorship Child Selector */}
            {formData.type === 'Child Sponsorship' && (
              <div className="space-y-4 animate-in fade-in duration-500">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Select Child(ren) to Sponsor</label>
                  <span className="text-[10px] text-indigo-400 font-bold uppercase">{selectedChildren.length} selected</span>
                </div>
                <div className="flex overflow-x-auto space-x-4 pb-4 no-scrollbar">
                  {children.map(child => (
                    <div 
                      key={child.id}
                      onClick={() => toggleChildSelection(child.id)}
                      className={`min-w-[150px] max-w-[150px] p-4 bg-slate-900 rounded-2xl cursor-pointer relative border-2 transition-all flex flex-col justify-center items-center text-center ${
                        selectedChildren.includes(child.id) ? 'border-indigo-500 scale-105 shadow-xl shadow-indigo-500/10' : 'border-slate-800 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <h4 className="text-sm font-black text-white truncate w-full mb-1">{child.name}</h4>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Age: {child.age}</p>
                      
                      {selectedChildren.includes(child.id) && (
                        <div className="absolute top-2 right-2 w-5 h-5 bg-indigo-500 rounded-full flex items-center justify-center shadow-lg">
                           <i className="fa-solid fa-check text-[10px] text-white"></i>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Your Name (Optional)</label>
                <input 
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium"
                  placeholder={isDonor ? "Anonymous" : "Staff Member Name"}
                  value={formData.donorName}
                  onChange={e => setFormData({...formData, donorName: e.target.value})}
                />
              </div>

              {formData.type === 'Child Sponsorship' ? (
                <div className="space-y-3">
                  <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Sponsorship Period</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-bold"
                    value={formData.period}
                    onChange={e => setFormData({...formData, period: e.target.value as SponsorshipPeriod})}
                  >
                    {Object.values(SponsorshipPeriod).map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Select Program</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-bold"
                    value={formData.type}
                    onChange={e => setFormData({...formData, type: e.target.value as DonationCategory})}
                  >
                    {categories.map((cat, i) => (
                      <option key={i} value={cat.name}>{cat.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-3 lg:col-span-2">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Amount (₹ INR)</label>
                <div className="relative">
                  <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 font-black text-lg">₹</span>
                  <input 
                    required
                    type="number"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-5 py-4 text-white focus:border-indigo-500 outline-none font-black text-xl"
                    placeholder="0"
                    value={formData.amount}
                    onChange={e => setFormData({...formData, amount: e.target.value})}
                  />
                  {formData.type === 'Child Sponsorship' && selectedChildren.length > 0 && (
                    <div className="absolute right-5 top-1/2 -translate-y-1/2 text-[10px] font-black text-indigo-400 uppercase tracking-widest">
                       Suggested: ₹{(2500 * selectedChildren.length).toLocaleString()} / mo
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Message or Dedication (Optional)</label>
              <textarea 
                className="w-full h-24 bg-slate-950 border border-slate-800 rounded-xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium resize-none"
                placeholder="Mention a specific cause details, dedication, or message..."
                value={formData.message}
                onChange={e => setFormData({...formData, message: e.target.value})}
              />
            </div>

            <div className="pt-4">
              {isDonor ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Payment method</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => { setPaymentMethod('razorpay'); setPaypalError(null); }}
                        className={`${paymentMethod === 'razorpay' ? 'bg-white text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-indigo-500/40'} font-black px-4 py-2 rounded-xl transition-all uppercase tracking-widest text-[10px] flex items-center`}
                      >
                        <i className="fa-solid fa-qrcode mr-2"></i>
                        UPI / Card
                        {!razorpayConfigured && (
                          <span className="ml-2 text-[9px] text-slate-500 font-black">(setup)</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setPaymentMethod('paypal'); setRazorpayError(null); }}
                        className={`${paymentMethod === 'paypal' ? 'bg-white text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-indigo-500/40'} font-black px-4 py-2 rounded-xl transition-all uppercase tracking-widest text-[10px] flex items-center`}
                      >
                        <i className="fa-brands fa-paypal mr-2"></i>
                        PayPal
                        {!paypalConfigured && (
                          <span className="ml-2 text-[9px] text-slate-500 font-black">(setup)</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {paymentMethod === 'razorpay' ? (
                    <div className="space-y-4">
                      {razorpayError && (
                        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-6 py-5 text-rose-200 text-xs font-bold">
                          {razorpayError}
                        </div>
                      )}

                      {!razorpayError && !razorpaySdkReady && (
                        <div className="rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-slate-400 text-xs font-bold flex items-center justify-center">
                          <i className="fa-solid fa-circle-notch animate-spin mr-3 text-lg"></i>
                          Loading payment gateway...
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleRazorpayCheckout}
                        disabled={isProcessing || !razorpaySdkReady}
                        className={`w-full ${isProcessing || !razorpaySdkReady ? 'bg-slate-800 text-slate-500' : 'bg-white text-slate-950 hover:bg-slate-100'} font-black py-5 rounded-2xl transition-all shadow-2xl uppercase tracking-[0.2em] text-xs flex items-center justify-center`}
                      >
                        {isProcessing ? (
                          <><i className="fa-solid fa-circle-notch animate-spin mr-3 text-lg"></i> Opening Checkout...</>
                        ) : (
                          'Pay with UPI or Card'
                        )}
                      </button>

                      <p className="text-center text-[9px] text-slate-600 uppercase font-bold tracking-widest flex items-center justify-center">
                        <i className="fa-solid fa-shield-halved mr-2 text-indigo-500"></i>
                        Secured by Razorpay
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {paypalError && (
                        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-6 py-5 text-rose-200 text-xs font-bold">
                          {paypalError}
                        </div>
                      )}

                      {!paypalError && !paypalSdkReady && (
                        <div className="rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-slate-400 text-xs font-bold flex items-center justify-center">
                          <i className="fa-solid fa-circle-notch animate-spin mr-3 text-lg"></i>
                          Loading PayPal...
                        </div>
                      )}

                      <div ref={paypalButtonsRef} className={`${isProcessing ? 'opacity-60 pointer-events-none' : ''}`} />

                      <p className="text-center text-[9px] text-slate-600 uppercase font-bold tracking-widest flex items-center justify-center">
                        <i className="fa-brands fa-paypal mr-2 text-indigo-500"></i>
                        Pay securely with PayPal
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <button 
                  type="submit" 
                  disabled={isProcessing}
                  className={`w-full ${isProcessing ? 'bg-slate-800 text-slate-500' : 'bg-white text-slate-950 hover:bg-slate-100'} font-black py-5 rounded-2xl transition-all shadow-2xl uppercase tracking-[0.2em] text-xs flex items-center justify-center`}
                >
                  {isProcessing ? (
                    <><i className="fa-solid fa-circle-notch animate-spin mr-3 text-lg"></i> Validating Account...</>
                  ) : (
                    'Verify and Log Entry'
                  )}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Direct Impact Statement */}
      <div className="mt-12 bg-indigo-600/5 border border-indigo-500/20 rounded-[3rem] p-10 flex flex-col items-center text-center">
        <div className="w-16 h-16 bg-indigo-600/20 rounded-2xl flex items-center justify-center text-2xl text-indigo-500 mb-6 border border-indigo-500/20">
          <i className="fa-solid fa-hand-holding-heart"></i>
        </div>
        <h2 className="text-2xl font-black mb-4 text-white">Our Commitment to Stewardship</h2>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          At OrphanageCare360, we believe in radical transparency. When you sponsor a child or donate to a specific program, 100% of the funds are utilized for direct beneficiary support. Our internal audit trail logs every expenditure against received donations, verified by independent caretakers.
        </p>
        <div className="flex mt-8 space-x-6">
           <div className="text-center">
              <p className="text-xl font-black text-white">100%</p>
              <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Direct Aid</p>
           </div>
           <div className="w-px h-10 bg-slate-800"></div>
           <div className="text-center">
              <p className="text-xl font-black text-white">Verified</p>
              <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Real-time Audits</p>
           </div>
           <div className="w-px h-10 bg-slate-800"></div>
           <div className="text-center">
              <p className="text-xl font-black text-white">Global</p>
              <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Standards</p>
           </div>
        </div>
      </div>
    </div>
  );
};

export default DonationManagement;
