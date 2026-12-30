'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, ArrowRight, Loader2, MessageCircle, PlugZap, Radio, Send, ShieldCheck, Unplug } from 'lucide-react';

interface Connection {
  connected: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  displayPhoneNumber: string | null;
  hasToken: boolean;
}

interface EmbeddedSignupConfig {
  available: boolean;
  appId: string | null;
  configId: string | null;
  graphVersion: string;
  missing: string[];
}

interface EmbeddedSessionInfo {
  wabaId: string | null;
  phoneNumberId: string | null;
  event: string;
}

declare global {
  interface Window {
    FB?: {
      init: (params: Record<string, unknown>) => void;
      login: (
        callback: (response: { authResponse?: { code?: string } | null; status?: string }) => void,
        params: Record<string, unknown>,
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

const SUPPORT_WHATSAPP_URL =
  'https://wa.me/2349026365853?text=' +
  encodeURIComponent('Hello CloseCraft, please help me connect my WhatsApp number to my workspace.');

export function WhatsAppConfigCard() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loading, setLoading] = useState(true);
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [businessAccountId, setBusinessAccountId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<{ ok: boolean; text: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [webhookCheck, setWebhookCheck] = useState<{
    webhookVerified: boolean;
    webhookMessage: string;
    appSecretConfigured: boolean;
    liveDispatchEnabled: boolean;
    wabaSubscribed?: boolean;
    testSendResult?: { attempted: boolean; delivered: boolean; detail: string };
  } | null>(null);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [embedded, setEmbedded] = useState<EmbeddedSignupConfig | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [connectingFacebook, setConnectingFacebook] = useState(false);
  const [twoStepPin, setTwoStepPin] = useState('');
  const [pinToSave, setPinToSave] = useState<string | null>(null);
  const sessionInfoRef = useRef<EmbeddedSessionInfo | null>(null);
  // Operator-only diagnostics/manual form. Clients never see Meta IDs,
  // tokens or configuration names; support can open ?advanced=1 on a call.
  const [showAdvanced, setShowAdvanced] = useState(false);
  useEffect(() => {
    setShowAdvanced(new URLSearchParams(window.location.search).get('advanced') === '1');
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations/whatsapp/status');
      const data = await res.json();
      if (res.ok) {
        setConnection(data.connection);
        setEmbedded(data.embeddedSignup || null);
      }
    } catch {
      // leave connection null; the form explains itself
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Embedded Signup: Meta returns the selected account IDs on a separate
  // postMessage channel from the authorization code. Listen for it (only
  // from facebook.com origins) and keep the latest finish event; the server
  // re-validates every ID against the exchanged token regardless.
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.origin !== 'https://www.facebook.com' && event.origin !== 'https://web.facebook.com') return;
      let data: any = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || data.type !== 'WA_EMBEDDED_SIGNUP') return;
      const eventName = String(data.event || '').toUpperCase();
      const payload = data.data || {};
      const digits = (value: unknown) => {
        const text = String(value ?? '').trim();
        return /^\d{5,25}$/.test(text) ? text : null;
      };
      if (eventName === 'CANCEL') {
        setConnectingFacebook(false);
        setError('No problem, nothing was changed. Tap the button whenever you are ready.');
        return;
      }
      if (eventName === 'ERROR') {
        setConnectingFacebook(false);
        setError('That did not finish. Nothing is connected yet. Tap the button to try again, or message us and we will do it with you.');
        return;
      }
      sessionInfoRef.current = {
        wabaId:
          digits(payload.waba_id) ||
          digits(Array.isArray(payload.messaging_account_ids) ? payload.messaging_account_ids[0] : null),
        phoneNumberId: digits(payload.phone_number_id),
        event: eventName,
      };
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);

  // Preload the Facebook SDK so FB.login can run synchronously inside the
  // click handler — awaiting anything first makes browsers block the popup.
  useEffect(() => {
    if (!embedded?.available || !embedded.appId || connection?.connected) return;
    if (window.FB) {
      setSdkReady(true);
      return;
    }
    window.fbAsyncInit = () => {
      window.FB?.init({
        appId: embedded.appId,
        autoLogAppEvents: true,
        xfbml: true,
        version: embedded.graphVersion,
      });
      setSdkReady(true);
    };
    if (!document.getElementById('facebook-jssdk')) {
      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      document.body.appendChild(script);
    }
  }, [embedded, connection?.connected]);

  const completeEmbeddedSignup = useCallback(
    async (code: string) => {
      // The ID message and the code race; give the message a short grace
      // period before sending what we have (the server can also discover
      // the granted account from the token itself).
      for (let i = 0; i < 15 && !sessionInfoRef.current; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      const session = sessionInfoRef.current;
      try {
        const res = await fetch('/api/integrations/whatsapp/embedded-signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            wabaId: session?.wabaId || undefined,
            phoneNumberId: session?.phoneNumberId || undefined,
            flowEvent: session?.event || undefined,
            pin: twoStepPin.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Facebook connection failed');
        setConnection(data.connection);
        setNotice(data.message || 'WhatsApp connected.');
        setWarning(data.warning || null);
        setPinToSave(data.pinToSave || null);
        setTwoStepPin('');
        setLiveState(null);
      } catch (err: any) {
        setError(err.message || 'Facebook connection failed. Try again.');
      } finally {
        setConnectingFacebook(false);
        sessionInfoRef.current = null;
      }
    },
    [twoStepPin],
  );

  const handleConnectWithFacebook = () => {
    setError(null);
    setNotice(null);
    setWarning(null);
    setPinToSave(null);
    if (twoStepPin.trim() && !/^\d{6}$/.test(twoStepPin.trim())) {
      setError('The two-step verification PIN must be exactly 6 digits, or leave it blank if your number has none.');
      return;
    }
    if (!embedded?.available || !embedded.configId || !window.FB || !sdkReady) {
      setError('Still getting ready. Wait a moment and tap the button again.');
      return;
    }
    sessionInfoRef.current = null;
    setConnectingFacebook(true);
    window.FB.login(
      (response) => {
        const code = response.authResponse?.code;
        if (code) {
          void completeEmbeddedSignup(code);
        } else {
          setConnectingFacebook(false);
          setError('That did not finish, so nothing is connected yet. Tap the button and complete each Facebook step.');
        }
      },
      {
        config_id: embedded.configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: {},
          sessionInfoVersion: '3',
          // Offer keeping the number on the WhatsApp Business app
          // (coexistence) — most clients already run their number there.
          featureType: 'whatsapp_business_app_onboarding',
        },
      },
    );
  };

  const operatorFeedbackRef = useRef<HTMLDivElement | null>(null);
  const showOperatorFeedback = () => {
    // The shared error/notice banners render at the top of the card, far
    // above this form — a failed connect looked like "nothing happens".
    // Feedback is mirrored inside the form and scrolled into view.
    requestAnimationFrame(() =>
      operatorFeedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setWarning(null);
    // Client-side validation first, with the message inside the form.
    if (!/^\d{5,25}$/.test(phoneNumberId.trim())) {
      setError('Phone Number ID must be digits only (the numeric ID from Meta, not the phone number itself).');
      showOperatorFeedback();
      return;
    }
    if (businessAccountId.trim() && !/^\d{5,25}$/.test(businessAccountId.trim())) {
      setError('WhatsApp Business Account ID must be digits only.');
      showOperatorFeedback();
      return;
    }
    if (accessToken.trim().length < 20) {
      setError('Paste the full system-user access token (it is a long string starting with EAA).');
      showOperatorFeedback();
      return;
    }
    setSubmitting(true);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45_000);
      let res: Response;
      try {
        res = await fetch('/api/integrations/whatsapp/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneNumberId: phoneNumberId.trim(),
            businessAccountId: businessAccountId.trim(),
            accessToken: accessToken.trim(),
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Connection failed (server returned ${res.status}). Check the IDs and token.`);
      setConnection(data.connection);
      setNotice(data.message || 'WhatsApp connected.');
      setWarning(data.subscription?.warning || null);
      setAccessToken('');
      setLiveState(null);
      showOperatorFeedback();
    } catch (err: any) {
      setError(
        err?.name === 'AbortError'
          ? 'Meta did not answer within 45 seconds, so nothing was connected. Check the IDs/token and press Connect again.'
          : err.message || 'Connection failed. Check the IDs and token.',
      );
      showOperatorFeedback();
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyLive = async () => {
    setChecking(true);
    setLiveState(null);
    try {
      const res = await fetch('/api/integrations/whatsapp/status?live=1');
      const data = await res.json();
      if (data.live?.ok) {
        if (data.live.subscribed === false) {
          setLiveState({ ok: false, text: 'Your number is reachable, but incoming messages are not switched on yet. Message support and we will fix it with you.' });
        } else {
          setLiveState({ ok: true, text: `All good — your number is reachable${data.live.verifiedName ? ` as ${data.live.verifiedName}` : ''}${data.live.subscribed === true ? ' and incoming messages are switched on' : ''}.` });
        }
      } else {
        setLiveState({ ok: false, text: 'We could not confirm the connection just now. Message support and we will check it with you.' });
      }
    } catch {
      setLiveState({ ok: false, text: 'Could not reach the verification endpoint.' });
    } finally {
      setChecking(false);
    }
  };

  const handleWebhookSelfTest = async (sendLiveTest: boolean) => {
    setTestingWebhook(true);
    setError(null);
    try {
      const res = await fetch('/api/integrations/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendLiveTest, testPhone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'WhatsApp self-test failed');
      setWebhookCheck(data);
    } catch (err: any) {
      setError(err?.message || 'WhatsApp webhook self-test failed.');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Disconnect this WhatsApp number? Inbound enquiries to it will stop routing to this workspace.')) return;
    setSubmitting(true);
    setError(null);
    setWarning(null);
    try {
      const res = await fetch('/api/integrations/whatsapp/disconnect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Disconnect failed');
      setConnection({ connected: false, phoneNumberId: null, businessAccountId: null, displayPhoneNumber: connection?.displayPhoneNumber || null, hasToken: false });
      setNotice(data.message);
      setLiveState(null);
    } catch (err: any) {
      setError(err.message || 'Disconnect failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-400">
        <Loader2 size={14} className="animate-spin" /> Checking WhatsApp connection…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs">
          <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span>{error}</span>
        </div>
      )}
      {warning && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs">
          <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span>{warning}</span>
        </div>
      )}
      {pinToSave && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs">
          <ShieldCheck size={14} className="mt-0.5 shrink-0" />
          <span>
            Save this two-step verification PIN for your WhatsApp number now — Meta may ask for it later and
            CloseCraft does not store it: <strong className="font-mono text-sm tracking-widest">{pinToSave}</strong>
          </span>
        </div>
      )}

      {connection?.connected ? (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[#0a0d12] border border-emerald-500/20 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sm font-bold text-white">Your WhatsApp number is connected</span>
            </div>
            {connection.displayPhoneNumber && (
              <p className="text-sm text-gray-200 font-mono">{connection.displayPhoneNumber}</p>
            )}
            <p className="text-xs text-gray-400 leading-relaxed">
              Enquiries sent to this number now land in your CloseCraft inbox, and replies go out from
              this same number. Nothing else for you to set up here.
            </p>
            <p className="text-xs text-gray-300">
              <strong className="text-white">Your next step:</strong> send a test message to this number
              from another phone, then open your inbox to see it arrive.
            </p>
            <a
              href="/inbox"
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[48px] bg-[#45bfae] text-[#0f1214] hover:bg-[#5cd4c3] font-bold text-sm rounded-xl transition-all"
            >
              Open my inbox <ArrowRight size={16} />
            </a>
          </div>

          {liveState && (
            <div className={`flex items-start gap-2 p-3 rounded-xl text-xs border ${liveState.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-red-500/10 border-red-500/20 text-red-300'}`}>
              {liveState.ok ? <ShieldCheck size={14} className="mt-0.5 shrink-0" /> : <AlertCircle size={14} className="mt-0.5 shrink-0" />}
              <span>{liveState.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={handleVerifyLive} disabled={checking} className="text-xs font-bold text-gray-300 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-60">
              {checking ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Check connection
            </button>
            <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer" className="text-xs font-bold text-gray-300 hover:text-white inline-flex items-center gap-1.5">
              <MessageCircle size={13} /> Get help
            </a>
            <button type="button" onClick={handleDisconnect} disabled={submitting} className="text-xs font-bold text-gray-500 hover:text-red-300 inline-flex items-center gap-1.5 disabled:opacity-60">
              <Unplug size={13} /> Disconnect
            </button>
          </div>

          {showAdvanced && (
            <div className="space-y-3 rounded-2xl border border-white/5 bg-[#0a0d12]/60 p-4">
              <p className="text-[11px] text-gray-500 font-mono">
                Operator view · Phone Number ID: {connection.phoneNumberId}
                {connection.businessAccountId ? ` · WABA: ${connection.businessAccountId}` : ' · No WABA stored (inbound subscription missing)'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => handleWebhookSelfTest(false)} disabled={testingWebhook} className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/25 inline-flex items-center gap-1.5 disabled:opacity-60">
                  {testingWebhook ? <Loader2 size={13} className="animate-spin" /> : <Radio size={13} />} Verify Webhook
                </button>
                <input type="tel" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Test recipient (+234...)" className="px-3 py-2 rounded-xl bg-[#0a0d12] border border-white/10 text-xs text-white placeholder:text-gray-600 focus:outline-none font-mono w-48" />
                <button type="button" onClick={() => handleWebhookSelfTest(true)} disabled={testingWebhook} className="px-3.5 py-2 bg-white/5 hover:bg-white/10 text-white font-bold text-xs rounded-xl border border-white/10 inline-flex items-center gap-1.5 disabled:opacity-60">
                  <Send size={13} /> Send hello_world Test
                </button>
              </div>
            </div>
          )}
        </div>
      ) : embedded?.available ? (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-[#0a0d12] border border-white/5 space-y-4">
            <div>
              <p className="text-base font-bold text-white">Connect your WhatsApp number</p>
              <p className="text-xs text-gray-400 leading-relaxed mt-1">
                You only need your WhatsApp number — no account IDs, no tokens, nothing technical.
                This takes about two minutes, and you can keep using the number on your phone.
              </p>
            </div>
            <ol className="space-y-2.5 text-xs text-gray-300">
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">1</span> Tap the button below.</li>
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">2</span> Facebook opens. Log in and choose your WhatsApp number. If Facebook asks you to create a business account, follow its steps — it is free.</li>
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">3</span> Approve, and you are done. Enquiries to your number will start landing in your CloseCraft inbox.</li>
            </ol>
            <details>
              <summary className="cursor-pointer text-xs font-bold text-gray-400 hover:text-gray-200">
                My number has a two-step verification PIN
              </summary>
              <label className="space-y-1.5 block max-w-xs mt-3">
                <span className="text-[11px] text-gray-400">Enter the 6-digit PIN you set in WhatsApp. Most people can skip this.</span>
                <input value={twoStepPin} onChange={(e) => setTwoStepPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 digits" inputMode="numeric" autoComplete="off" className="w-full px-3.5 py-2.5 rounded-xl bg-black/30 border border-white/10 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[#45bfae]/60 font-mono" />
              </label>
            </details>
            <button type="button" onClick={handleConnectWithFacebook} disabled={connectingFacebook} className="w-full sm:w-auto px-6 py-3.5 min-h-[52px] bg-[#45bfae] text-[#0f1214] hover:bg-[#5cd4c3] font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-60">
              {connectingFacebook ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
              {connectingFacebook ? 'Connecting…' : 'Connect WhatsApp with Facebook'}
            </button>
            <p className="text-[11px] text-gray-500">
              Stuck at any step?{' '}
              <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer" className="font-bold text-[#45bfae] hover:underline">Message us</a>
              {' '}and we will connect it with you.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-[#0a0d12] border border-white/5 space-y-4">
            <div>
              <p className="text-base font-bold text-white">We will connect your WhatsApp number with you</p>
              <p className="text-xs text-gray-400 leading-relaxed mt-1">
                You do not need any account IDs or technical details — just your WhatsApp number.
                Tap the button, tell us the number you want connected, and we will guide you through
                the approval on a short call and test your first enquiry together.
              </p>
            </div>
            <ol className="space-y-2.5 text-xs text-gray-300">
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">1</span> Tap the button below and send the message.</li>
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">2</span> We reply and walk you through approving the connection. You keep using your number on your phone.</li>
              <li className="flex gap-2.5"><span className="w-5 h-5 shrink-0 rounded-full bg-[#45bfae]/15 text-[#45bfae] font-bold flex items-center justify-center">3</span> We send a test enquiry together so you see it land in your inbox before we finish.</li>
            </ol>
            <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer" className="w-full sm:w-auto px-6 py-3.5 min-h-[52px] bg-[#45bfae] text-[#0f1214] hover:bg-[#5cd4c3] font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2">
              <MessageCircle size={16} /> Connect my WhatsApp with support
            </a>
            <p className="text-[11px] text-gray-500">That is the only step you need to take here. We handle the rest with you.</p>
          </div>
        </div>
      )}

      {showAdvanced && !connection?.connected && (
        <details className="rounded-2xl border border-white/5 bg-[#0a0d12]/60" open>
          <summary className="cursor-pointer px-4 py-3 text-xs font-bold text-gray-300">
            Operator manual connection (Meta IDs and token)
          </summary>
          <form onSubmit={handleConnect} className="space-y-4 px-4 pb-4">
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Operator only, from Meta Business Settings → WhatsApp Accounts → API Setup:
              Phone Number ID, WhatsApp Business Account ID, and a system-user access token with
              whatsapp_business_messaging and whatsapp_business_management permissions.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 block">
                <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wider">Phone Number ID *</span>
                <input disabled={submitting} value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} placeholder="e.g. 105234987654321" className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0d12] border border-white/10 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[#45bfae]/60 font-mono" required />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wider">WhatsApp Business Account ID</span>
                <input disabled={submitting} value={businessAccountId} onChange={(e) => setBusinessAccountId(e.target.value)} placeholder="e.g. 987654321098765" className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0d12] border border-white/10 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[#45bfae]/60 font-mono" />
              </label>
            </div>
            <label className="space-y-1.5 block">
              <span className="text-[11px] font-bold text-gray-300 uppercase tracking-wider">System-User Access Token *</span>
              <input disabled={submitting} type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="EAA…" autoComplete="off" className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0d12] border border-white/10 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[#45bfae]/60 font-mono" required />
              <span className="text-[10px] text-gray-500 block">Stored encrypted, validated with Meta before saving, never shown again.</span>
            </label>
            <div ref={operatorFeedbackRef} aria-live="polite" className="space-y-2">
              {submitting && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-white/5 border border-white/10 text-gray-200 text-xs">
                  <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" />
                  <span>Validating the IDs and token with Meta… this can take up to 45 seconds. Do not press Connect again.</span>
                </div>
              )}
              {error && (
                <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span><strong>Not connected:</strong> {error}</span>
                </div>
              )}
              {notice && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> <span>{notice}</span>
                </div>
              )}
              {warning && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span>{warning}</span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={submitting} className="px-4 py-2.5 bg-[#45bfae] text-[#0f1214] hover:bg-[#5cd4c3] font-bold text-xs rounded-xl flex items-center gap-2 disabled:opacity-60">
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}
                {submitting ? 'Connecting… validating with Meta' : 'Connect WhatsApp Number'}
              </button>
              <button type="button" onClick={() => handleWebhookSelfTest(false)} disabled={testingWebhook} className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/25 flex items-center gap-2 disabled:opacity-60">
                {testingWebhook ? <Loader2 size={14} className="animate-spin" /> : <Radio size={14} />} Verify Webhook
              </button>
            </div>
          </form>
        </details>
      )}

      {showAdvanced && webhookCheck && (
        <div className="p-3.5 rounded-xl bg-[#0a0d12] border border-white/10 space-y-1.5 text-[11px] text-gray-300">
          <p className="flex items-center gap-2">
            {webhookCheck.webhookVerified ? (
              <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle size={13} className="text-red-400 shrink-0" />
            )}
            <span>{webhookCheck.webhookMessage}</span>
          </p>
          <p className="flex items-center gap-2">
            {webhookCheck.liveDispatchEnabled ? (
              <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle size={13} className="text-amber-400 shrink-0" />
            )}
            <span>
              {webhookCheck.liveDispatchEnabled
                ? 'Live outbound WhatsApp dispatch is enabled ✓'
                : 'Outbound sends are in Dry-Run mode (set WHATSAPP_LIVE_DISPATCH_ENABLED=true in Vercel for live sends).'}
            </span>
          </p>
          {webhookCheck.wabaSubscribed !== undefined && (
            <p className="flex items-center gap-2">
              {webhookCheck.wabaSubscribed ? (
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle size={13} className="text-amber-400 shrink-0" />
              )}
              <span>
                {webhookCheck.wabaSubscribed
                  ? 'WABA subscribed to CloseCraft Meta App ✓'
                  : 'WABA not yet subscribed to CloseCraft Meta App.'}
              </span>
            </p>
          )}
          {webhookCheck.testSendResult?.detail && webhookCheck.testSendResult.detail !== 'No test send requested.' && (
            <p className="flex items-center gap-2 pt-1 border-t border-white/5">
              {webhookCheck.testSendResult.delivered ? (
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle size={13} className="text-amber-400 shrink-0" />
              )}
              <span>{webhookCheck.testSendResult.detail}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
