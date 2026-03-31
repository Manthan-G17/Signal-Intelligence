import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import {
  MessageSquare, Save, Trash2, Loader2, CheckCircle2, XCircle,
  Link2, Copy, ExternalLink, Shield, Key, Globe
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const WEBHOOK_URL = `${process.env.REACT_APP_BACKEND_URL}/api/whatsapp/webhook`;

export default function IntegrationsPage() {
  const [waConfig, setWaConfig] = useState({
    phone_number_id: '', access_token: '', webhook_verify_token: '', business_account_id: ''
  });
  const [waStatus, setWaStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchWaStatus = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/integrations/whatsapp`, { withCredentials: true });
      setWaStatus(data);
      if (data.configured && data.config) {
        setWaConfig(prev => ({
          ...prev,
          phone_number_id: data.config.phone_number_id || '',
          access_token: data.config.access_token || '',
          webhook_verify_token: data.config.webhook_verify_token || '',
          business_account_id: data.config.business_account_id || '',
        }));
      }
    } catch { setWaStatus({ configured: false }); }
  }, []);

  useEffect(() => { fetchWaStatus(); }, [fetchWaStatus]);

  const saveWa = async () => {
    if (!waConfig.phone_number_id || !waConfig.access_token || !waConfig.webhook_verify_token) {
      toast.error('Phone Number ID, Access Token, and Webhook Verify Token are required');
      return;
    }
    setSaving(true);
    try {
      await axios.put(`${API}/integrations/whatsapp`, { config: waConfig }, { withCredentials: true });
      toast.success('WhatsApp integration saved');
      fetchWaStatus();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to save');
    } finally { setSaving(false); }
  };

  const deleteWa = async () => {
    setDeleting(true);
    try {
      await axios.delete(`${API}/integrations/whatsapp`, { withCredentials: true });
      toast.success('WhatsApp integration removed');
      setWaConfig({ phone_number_id: '', access_token: '', webhook_verify_token: '', business_account_id: '' });
      setWaStatus({ configured: false });
    } catch { toast.error('Failed to delete'); }
    finally { setDeleting(false); }
  };

  const copyWebhook = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(WEBHOOK_URL).then(() => toast.success('Webhook URL copied')).catch(() => {
        const el = document.createElement('textarea');
        el.value = WEBHOOK_URL;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        toast.success('Webhook URL copied');
      });
    } else {
      const el = document.createElement('textarea');
      el.value = WEBHOOK_URL;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      toast.success('Webhook URL copied');
    }
  };

  return (
    <div className="animate-fade-in max-w-3xl" data-testid="integrations-page">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Configuration</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Integrations
        </h1>
        <p className="text-sm text-[#525252] mt-1">Connect external APIs to enable automated scanning and messaging</p>
      </div>

      {/* WhatsApp Business API */}
      <div className="border border-[#E5E5E5] mb-6" data-testid="wa-integration-card">
        <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-emerald-50 flex items-center justify-center">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold" style={{ fontFamily: 'Manrope' }}>WhatsApp Business Cloud API</h3>
              <p className="text-[10px] text-[#A3A3A3]">Auto-receive messages, scan leads, broadcast to groups</p>
            </div>
          </div>
          {waStatus?.configured ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-600" data-testid="wa-status-connected">
              <CheckCircle2 className="w-3.5 h-3.5" /> Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#A3A3A3]" data-testid="wa-status-disconnected">
              <XCircle className="w-3.5 h-3.5" /> Not configured
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* Webhook URL */}
          <div className="border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Link2 className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Webhook URL</span>
            </div>
            <div className="flex items-center gap-2">
              <code className="text-xs bg-white border border-blue-200 px-3 py-1.5 flex-1 font-mono text-blue-800 truncate" data-testid="webhook-url">
                {WEBHOOK_URL}
              </code>
              <button onClick={copyWebhook} className="p-1.5 hover:bg-blue-100 transition-colors" data-testid="copy-webhook-btn">
                <Copy className="w-4 h-4 text-blue-600" />
              </button>
            </div>
            <p className="text-[10px] text-blue-600 mt-2">
              Add this URL in your Meta Business Manager &gt; WhatsApp &gt; Configuration &gt; Webhook URL
            </p>
          </div>

          {/* Credentials Form */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Phone Number ID *</Label>
              <Input data-testid="wa-phone-id-input" value={waConfig.phone_number_id}
                onChange={e => setWaConfig(p => ({ ...p, phone_number_id: e.target.value }))}
                placeholder="1234567890" className="rounded-none border-[#E5E5E5] text-sm h-10 mt-1 font-mono" />
              <p className="text-[10px] text-[#A3A3A3] mt-1">From Meta Business Manager</p>
            </div>
            <div>
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Business Account ID</Label>
              <Input data-testid="wa-biz-id-input" value={waConfig.business_account_id}
                onChange={e => setWaConfig(p => ({ ...p, business_account_id: e.target.value }))}
                placeholder="Optional" className="rounded-none border-[#E5E5E5] text-sm h-10 mt-1 font-mono" />
            </div>
            <div className="md:col-span-2">
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Access Token *</Label>
              <Input data-testid="wa-token-input" type="password" value={waConfig.access_token}
                onChange={e => setWaConfig(p => ({ ...p, access_token: e.target.value }))}
                placeholder="EAAxxxxxx..." className="rounded-none border-[#E5E5E5] text-sm h-10 mt-1 font-mono" />
              <p className="text-[10px] text-[#A3A3A3] mt-1">System User Token or Temporary Access Token from Meta</p>
            </div>
            <div className="md:col-span-2">
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Webhook Verify Token *</Label>
              <Input data-testid="wa-verify-token-input" value={waConfig.webhook_verify_token}
                onChange={e => setWaConfig(p => ({ ...p, webhook_verify_token: e.target.value }))}
                placeholder="my_secret_verify_token" className="rounded-none border-[#E5E5E5] text-sm h-10 mt-1 font-mono" />
              <p className="text-[10px] text-[#A3A3A3] mt-1">You create this - must match what you enter in Meta webhook config</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button data-testid="save-wa-btn" onClick={saveWa} disabled={saving}
              className="bg-[#0A0A0A] text-white px-5 py-2 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Integration
            </button>
            {waStatus?.configured && (
              <button data-testid="delete-wa-btn" onClick={deleteWa} disabled={deleting}
                className="text-red-600 border border-red-200 px-4 py-2 text-sm font-semibold flex items-center gap-2 hover:bg-red-50 transition-colors disabled:opacity-50">
                <Trash2 className="w-4 h-4" /> Remove
              </button>
            )}
          </div>

          {/* Setup Guide */}
          <div className="border-t border-[#E5E5E5] pt-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#525252] mb-3 flex items-center gap-2">
              <Shield className="w-3.5 h-3.5" /> Setup Guide
            </h4>
            <ol className="space-y-2 text-xs text-[#525252]">
              <li className="flex gap-2">
                <span className="font-bold text-[#A3A3A3] w-4 flex-shrink-0">1.</span>
                Go to <a href="https://developers.facebook.com" target="_blank" rel="noopener noreferrer" className="underline text-blue-600 inline-flex items-center gap-0.5">
                  Meta for Developers <ExternalLink className="w-2.5 h-2.5" /></a> and create an app with WhatsApp product
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#A3A3A3] w-4 flex-shrink-0">2.</span>
                Under WhatsApp &gt; API Setup, get your Phone Number ID and generate Access Token
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#A3A3A3] w-4 flex-shrink-0">3.</span>
                Under WhatsApp &gt; Configuration, set webhook URL to the URL shown above
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#A3A3A3] w-4 flex-shrink-0">4.</span>
                Set the Webhook Verify Token to match what you enter here, then subscribe to "messages"
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#A3A3A3] w-4 flex-shrink-0">5.</span>
                Messages will auto-flow in. Use the Scanner tab on the WhatsApp page to process them with AI.
              </li>
            </ol>
          </div>
        </div>
      </div>

      {/* IndexTB - No external API needed */}
      <div className="border border-[#E5E5E5]" data-testid="indextb-integration-card">
        <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-50 flex items-center justify-center">
              <Globe className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold" style={{ fontFamily: 'Manrope' }}>IndexTB Web Crawler</h3>
              <p className="text-[10px] text-[#A3A3A3]">Crawls indextb.com for MoU data, investment signals</p>
            </div>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
            <CheckCircle2 className="w-3.5 h-3.5" /> Ready (no API needed)
          </span>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#525252]">
            IndexTB crawler uses direct web scraping - no external API key required. 
            It crawls indextb.com pages, extracts text, and uses AI to identify warehouse lease demand and industrial investment signals.
          </p>
          <a href="/indextb" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A0A0A] mt-3 hover:underline">
            Go to IndexTB Engine <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
