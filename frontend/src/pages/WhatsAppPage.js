import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ScrollArea } from '../components/ui/scroll-area';
import { Badge } from '../components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../components/ui/select';
import { toast } from 'sonner';
import {
  MessageSquare, Scan, Send, Loader2, Clock, AlertTriangle,
  CheckCircle2, Link2, User, Phone, ChevronRight, Zap, Radio
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const TIMELINE_OPTIONS = [
  { value: '1', label: 'Last 1 hour' },
  { value: '6', label: 'Last 6 hours' },
  { value: '12', label: 'Last 12 hours' },
  { value: '24', label: 'Last 24 hours' },
  { value: '48', label: 'Last 48 hours' },
  { value: '168', label: 'Last 7 days' },
];

export default function WhatsAppPage() {
  const [tab, setTab] = useState('scanner');
  const [integration, setIntegration] = useState(null);
  const [timeline, setTimeline] = useState('24');
  const [messages, setMessages] = useState({ messages: [], total: 0, unprocessed: 0 });
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  // Broadcast state
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [phoneNumbers, setPhoneNumbers] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState(null);

  // Manual input state
  const [manualText, setManualText] = useState('');
  const [manualScanning, setManualScanning] = useState(false);

  const checkIntegration = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/integrations/whatsapp`, { withCredentials: true });
      setIntegration(data);
    } catch { setIntegration({ configured: false }); }
  }, []);

  const fetchMessages = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/whatsapp/messages?hours_back=${timeline}`, { withCredentials: true });
      setMessages(data);
    } catch { /* silent */ }
  }, [timeline]);

  useEffect(() => { checkIntegration(); }, [checkIntegration]);
  useEffect(() => { if (integration?.configured) fetchMessages(); }, [integration, fetchMessages]);

  const scanMessages = async () => {
    setScanning(true);
    setScanResult(null);
    try {
      const { data } = await axios.post(`${API}/whatsapp/scan?hours_back=${timeline}`, {}, { withCredentials: true });
      setScanResult(data);
      if (data.leads_found > 0) toast.success(`Extracted ${data.leads_found} lead(s) from ${data.messages_processed} messages`);
      else toast.info(`Processed ${data.messages_processed} messages — no actionable leads`);
      fetchMessages();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Scan failed');
    } finally { setScanning(false); }
  };

  const broadcast = async () => {
    if (!broadcastMsg.trim() || !phoneNumbers.trim()) { toast.error('Enter message and phone numbers'); return; }
    setBroadcasting(true);
    setBroadcastResult(null);
    try {
      const numbers = phoneNumbers.split('\n').map(n => n.trim()).filter(Boolean);
      const { data } = await axios.post(`${API}/whatsapp/broadcast`, { message: broadcastMsg, phone_numbers: numbers }, { withCredentials: true });
      setBroadcastResult(data);
      toast.success(`Sent to ${data.sent}/${data.total} numbers`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Broadcast failed');
    } finally { setBroadcasting(false); }
  };

  const manualScan = async () => {
    if (!manualText.trim()) return;
    setManualScanning(true);
    try {
      const { data } = await axios.post(`${API}/scan/whatsapp`, { text: manualText }, { withCredentials: true });
      if (data.leads_found > 0) toast.success(`Found ${data.leads_found} lead(s)`);
      else toast.info('No actionable leads found');
      setManualText('');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Scan failed');
    } finally { setManualScanning(false); }
  };

  const isConfigured = integration?.configured;

  return (
    <div className="animate-fade-in" data-testid="whatsapp-page">
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Engine</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          WhatsApp Intelligence
        </h1>
        <p className="text-sm text-[#525252] mt-1">Auto-scan broker messages, extract leads, broadcast to groups</p>
      </div>

      {/* Integration Status */}
      {!isConfigured && (
        <div className="border border-amber-200 bg-amber-50 px-6 py-4 mb-6 flex items-start gap-3" data-testid="wa-not-configured">
          <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-800">WhatsApp Business API not configured</p>
            <p className="text-xs text-amber-700 mt-1">
              Auto-scan and broadcast require WhatsApp Cloud API credentials.
              <a href="/integrations" className="underline ml-1 font-semibold">Configure in Integrations</a>
            </p>
            <p className="text-xs text-amber-600 mt-2">Manual message input is available below as a fallback.</p>
          </div>
        </div>
      )}
      {isConfigured && (
        <div className="border border-emerald-200 bg-emerald-50 px-6 py-3 mb-6 flex items-center gap-3" data-testid="wa-configured">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <p className="text-xs font-semibold text-emerald-700">WhatsApp Business API connected</p>
          <span className="text-[10px] text-emerald-600 ml-auto">Webhook: {process.env.REACT_APP_BACKEND_URL}/api/whatsapp/webhook</span>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-[#FAFAFA] rounded-none border border-[#E5E5E5] p-0.5 h-auto mb-6">
          <TabsTrigger value="scanner" data-testid="wa-tab-scanner"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <Scan className="w-3.5 h-3.5 mr-1.5" />Scanner
          </TabsTrigger>
          <TabsTrigger value="broadcast" data-testid="wa-tab-broadcast"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <Send className="w-3.5 h-3.5 mr-1.5" />Broadcast
          </TabsTrigger>
          <TabsTrigger value="manual" data-testid="wa-tab-manual"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <MessageSquare className="w-3.5 h-3.5 mr-1.5" />Manual Input
          </TabsTrigger>
        </TabsList>

        {/* Scanner Tab */}
        <TabsContent value="scanner">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Controls */}
            <div className="lg:col-span-1 space-y-4">
              <div className="border border-[#E5E5E5] p-5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252] mb-4">Scan Controls</h3>
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs text-[#A3A3A3] mb-1 block">Timeline Window</Label>
                    <Select value={timeline} onValueChange={setTimeline}>
                      <SelectTrigger data-testid="timeline-select" className="rounded-none border-[#E5E5E5] h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIMELINE_OPTIONS.map(o => (
                          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-[#A3A3A3] mt-1">Only processes messages within this window</p>
                  </div>

                  <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#A3A3A3]">Total messages</span>
                      <span className="font-semibold">{messages.total}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#A3A3A3]">Unprocessed</span>
                      <span className="font-semibold text-[#E11D48]">{messages.unprocessed}</span>
                    </div>
                  </div>

                  <button data-testid="scan-messages-btn" onClick={scanMessages} disabled={scanning || !isConfigured}
                    className="w-full bg-[#0A0A0A] text-white px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
                    {scanning ? <><Loader2 className="w-4 h-4 animate-spin" />Scanning...</> : <><Scan className="w-4 h-4" />Scan Messages</>}
                  </button>
                  {!isConfigured && <p className="text-[10px] text-amber-600 text-center">Requires WhatsApp API — use Manual Input tab instead</p>}
                </div>

                {/* Scan Result */}
                {scanResult && (
                  <div className="mt-4 border-t border-[#E5E5E5] pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#525252] mb-2">Last Scan</p>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span className="text-[#A3A3A3]">Processed</span><span>{scanResult.messages_processed} msgs</span></div>
                      <div className="flex justify-between"><span className="text-[#A3A3A3]">Leads found</span><span className="font-bold text-[#E11D48]">{scanResult.leads_found}</span></div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Message Inbox */}
            <div className="lg:col-span-2 border border-[#E5E5E5]">
              <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#A3A3A3]" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Message Inbox</h3>
                </div>
                {isConfigured && (
                  <button onClick={fetchMessages} className="text-xs text-[#A3A3A3] hover:text-black flex items-center gap-1">
                    <Loader2 className="w-3 h-3" /> Refresh
                  </button>
                )}
              </div>
              <ScrollArea className="h-[400px]">
                {!isConfigured ? (
                  <div className="py-16 text-center">
                    <Link2 className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" />
                    <p className="text-sm text-[#A3A3A3]">Connect WhatsApp Business API to see messages</p>
                    <p className="text-xs text-[#A3A3A3] mt-1">Messages arrive via webhook once configured</p>
                  </div>
                ) : messages.messages?.length === 0 ? (
                  <div className="py-16 text-center">
                    <MessageSquare className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" />
                    <p className="text-sm text-[#A3A3A3]">No messages in this timeline</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E5E5]">
                    {messages.messages?.map((msg, i) => (
                      <div key={msg.id || i} className="px-6 py-3 lead-row" data-testid={`wa-msg-${i}`}>
                        <div className="flex items-center gap-2 mb-1">
                          <User className="w-3 h-3 text-[#A3A3A3]" />
                          <span className="text-xs font-semibold">{msg.from_name || msg.from_number}</span>
                          {msg.from_number && <span className="text-[10px] text-[#A3A3A3]">{msg.from_number}</span>}
                          <span className="text-[10px] text-[#A3A3A3] ml-auto flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />{msg.received_at ? new Date(msg.received_at).toLocaleTimeString() : ''}
                          </span>
                          {msg.processed && <span className="text-[10px] text-emerald-600 font-bold">PROCESSED</span>}
                        </div>
                        <p className="text-xs text-[#525252] line-clamp-2">{msg.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </div>
          </div>
        </TabsContent>

        {/* Broadcast Tab */}
        <TabsContent value="broadcast">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-[#E5E5E5] p-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252] mb-4">Compose Message</h3>
              <textarea data-testid="broadcast-message" value={broadcastMsg} onChange={e => setBroadcastMsg(e.target.value)}
                placeholder="Type your message to broadcast to multiple groups/contacts..."
                rows={6}
                className="w-full border border-[#E5E5E5] rounded-none px-4 py-3 text-sm resize-none outline-none focus:border-black" />
              <p className="text-[10px] text-[#A3A3A3] mt-1">{broadcastMsg.length} characters</p>
            </div>
            <div className="border border-[#E5E5E5] p-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252] mb-4">Recipients</h3>
              <textarea data-testid="broadcast-numbers" value={phoneNumbers} onChange={e => setPhoneNumbers(e.target.value)}
                placeholder={"Enter phone numbers (one per line)\n919876543210\n919123456789"}
                rows={6}
                className="w-full border border-[#E5E5E5] rounded-none px-4 py-3 text-sm resize-none outline-none focus:border-black font-mono" />
              <p className="text-[10px] text-[#A3A3A3] mt-1">{phoneNumbers.split('\n').filter(n => n.trim()).length} recipients</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button data-testid="broadcast-send-btn" onClick={broadcast} disabled={broadcasting || !isConfigured}
              className="bg-[#0A0A0A] text-white px-6 py-2.5 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
              {broadcasting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Broadcast to All
            </button>
            {!isConfigured && <p className="text-xs text-amber-600">Requires WhatsApp Business API credentials</p>}
            {broadcastResult && (
              <span className="text-xs text-[#525252]">
                Sent: {broadcastResult.sent}/{broadcastResult.total}
                {broadcastResult.failed > 0 && <span className="text-red-600 ml-2">{broadcastResult.failed} failed</span>}
              </span>
            )}
          </div>
        </TabsContent>

        {/* Manual Input Tab */}
        <TabsContent value="manual">
          <div className="border border-[#E5E5E5] p-6">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-4 h-4 text-[#A3A3A3]" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Paste Messages</h3>
            </div>
            <p className="text-xs text-[#525252] mb-4">
              Paste WhatsApp group messages directly. AI will extract property requirements and warehouse demand leads.
            </p>
            <textarea data-testid="manual-text-input" value={manualText} onChange={e => setManualText(e.target.value)}
              placeholder={"Paste broker messages here...\n\nExample:\nLooking for 2BHK in Satellite, Ahmedabad. Budget 55L. Client visiting this weekend.\n\nNeed 30000 sqft godown near Naroda GIDC. Manufacturing company, immediate requirement.\n\nClient looking for plot in Dholera SIR, 500 sq yard, budget 1.5 Cr."}
              rows={10}
              className="w-full border border-[#E5E5E5] rounded-none px-4 py-3 text-sm resize-none outline-none focus:border-black" />
            <div className="mt-4 flex items-center gap-4">
              <button data-testid="manual-scan-btn" onClick={manualScan} disabled={manualScanning}
                className="bg-[#0A0A0A] text-white px-6 py-2.5 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
                {manualScanning ? <><Loader2 className="w-4 h-4 animate-spin" />Analyzing...</> : <><Zap className="w-4 h-4" />Analyze & Extract Leads</>}
              </button>
              <p className="text-xs text-[#A3A3A3]">Works without WhatsApp API — directly processes pasted text</p>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
