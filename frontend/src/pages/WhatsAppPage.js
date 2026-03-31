import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ScrollArea } from '../components/ui/scroll-area';
import { Checkbox } from '../components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../components/ui/select';
import { toast } from 'sonner';
import {
  MessageSquare, Scan, Send, Loader2, Clock, AlertTriangle,
  CheckCircle2, Link2, User, Zap, Radio, Plus, Trash2,
  Paperclip, Image, FileText, X, Users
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

  // Group message state
  const [groups, setGroups] = useState([]);
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [groupMsg, setGroupMsg] = useState('');
  const [groupFile, setGroupFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupId, setNewGroupId] = useState('');
  const fileInputRef = useRef(null);

  // Manual input state
  const [manualText, setManualText] = useState('');
  const [manualScanning, setManualScanning] = useState(false);

  const isConfigured = integration?.configured;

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

  const fetchGroups = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/whatsapp/groups`, { withCredentials: true });
      setGroups(data);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { checkIntegration(); fetchGroups(); }, [checkIntegration, fetchGroups]);
  useEffect(() => { if (isConfigured) fetchMessages(); }, [isConfigured, fetchMessages]);

  const scanMessages = async () => {
    setScanning(true);
    setScanResult(null);
    try {
      const { data } = await axios.post(`${API}/whatsapp/scan?hours_back=${timeline}`, {}, { withCredentials: true });
      setScanResult(data);
      if (data.leads_found > 0) toast.success(`Extracted ${data.leads_found} lead(s) from ${data.messages_processed} messages`);
      else toast.info(`Processed ${data.messages_processed} messages, no actionable leads`);
      fetchMessages();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Scan failed');
    } finally { setScanning(false); }
  };

  const addGroup = async () => {
    if (!newGroupName.trim() || !newGroupId.trim()) { toast.error('Enter group name and ID'); return; }
    try {
      await axios.post(`${API}/whatsapp/groups`, { name: newGroupName, group_id: newGroupId }, { withCredentials: true });
      toast.success('Group added');
      setNewGroupName(''); setNewGroupId('');
      fetchGroups();
    } catch { toast.error('Failed to add group'); }
  };

  const removeGroup = async (id) => {
    try {
      await axios.delete(`${API}/whatsapp/groups/${id}`, { withCredentials: true });
      setSelectedGroups(prev => prev.filter(g => g !== id));
      fetchGroups();
    } catch { toast.error('Failed to remove'); }
  };

  const toggleGroup = (id) => {
    setSelectedGroups(prev => prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]);
  };

  const selectAll = () => {
    if (selectedGroups.length === groups.length) setSelectedGroups([]);
    else setSelectedGroups(groups.map(g => g.id));
  };

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (f) {
      const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      if (!allowed.includes(f.type) && !f.type.startsWith('image/')) {
        toast.error('Only images (PNG, JPG) and documents (PDF, DOC) allowed');
        return;
      }
      setGroupFile(f);
    }
  };

  const sendToGroups = async () => {
    if (selectedGroups.length === 0) { toast.error('Select at least one group'); return; }
    if (!groupMsg.trim() && !groupFile) { toast.error('Enter a message or attach a file'); return; }
    if (!isConfigured) { toast.error('WhatsApp API not configured'); return; }
    setSending(true);
    setSendResult(null);
    try {
      const formData = new FormData();
      formData.append('message', groupMsg);
      formData.append('group_ids', JSON.stringify(selectedGroups));
      if (groupFile) formData.append('file', groupFile);
      const { data } = await axios.post(`${API}/whatsapp/send-to-groups`, formData, {
        withCredentials: true,
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSendResult(data);
      if (data.sent > 0) toast.success(`Sent to ${data.sent}/${data.total} groups`);
      else toast.error(`Failed to send to groups`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Send failed');
    } finally { setSending(false); }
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

  return (
    <div className="animate-fade-in" data-testid="whatsapp-page">
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Engine</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          WhatsApp Intelligence
        </h1>
        <p className="text-sm text-[#525252] mt-1">Auto-scan broker messages, extract leads, send to multiple groups</p>
      </div>

      {/* Integration Status */}
      {!isConfigured && (
        <div className="border border-amber-200 bg-amber-50 px-6 py-4 mb-6 flex items-start gap-3" data-testid="wa-not-configured">
          <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-800">WhatsApp Business API not configured</p>
            <p className="text-xs text-amber-700 mt-1">
              Auto-scan and group messaging require WhatsApp Cloud API credentials.
              <a href="/integrations" className="underline ml-1 font-semibold">Configure in Integrations</a>
            </p>
            <p className="text-xs text-amber-600 mt-1">Manual message input is available as a fallback.</p>
          </div>
        </div>
      )}
      {isConfigured && (
        <div className="border border-emerald-200 bg-emerald-50 px-6 py-3 mb-6 flex items-center gap-3" data-testid="wa-configured">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <div>
            <p className="text-xs font-semibold text-emerald-700">WhatsApp Business API connected</p>
            <p className="text-[10px] text-emerald-600">DM replies within 24h are free (Service Window). Webhook active.</p>
          </div>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-[#FAFAFA] rounded-none border border-[#E5E5E5] p-0.5 h-auto mb-6">
          <TabsTrigger value="scanner" data-testid="wa-tab-scanner"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <Scan className="w-3.5 h-3.5 mr-1.5" />Scanner
          </TabsTrigger>
          <TabsTrigger value="groups" data-testid="wa-tab-groups"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <Users className="w-3.5 h-3.5 mr-1.5" />Group Message
          </TabsTrigger>
          <TabsTrigger value="manual" data-testid="wa-tab-manual"
            className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2">
            <MessageSquare className="w-3.5 h-3.5 mr-1.5" />Manual Input
          </TabsTrigger>
        </TabsList>

        {/* Scanner Tab */}
        <TabsContent value="scanner">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
                    <div className="flex justify-between text-xs"><span className="text-[#A3A3A3]">Total messages</span><span className="font-semibold">{messages.total}</span></div>
                    <div className="flex justify-between text-xs"><span className="text-[#A3A3A3]">Unprocessed</span><span className="font-semibold text-[#E11D48]">{messages.unprocessed}</span></div>
                  </div>
                  <button data-testid="scan-messages-btn" onClick={scanMessages} disabled={scanning || !isConfigured}
                    className="w-full bg-[#0A0A0A] text-white px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
                    {scanning ? <><Loader2 className="w-4 h-4 animate-spin" />Scanning...</> : <><Scan className="w-4 h-4" />Scan Messages</>}
                  </button>
                  {!isConfigured && <p className="text-[10px] text-amber-600 text-center">Requires WhatsApp API - use Manual Input tab instead</p>}
                </div>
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
            <div className="lg:col-span-2 border border-[#E5E5E5]">
              <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2"><Radio className="w-4 h-4 text-[#A3A3A3]" /><h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Message Inbox</h3></div>
                {isConfigured && <button onClick={fetchMessages} className="text-xs text-[#A3A3A3] hover:text-black flex items-center gap-1"><Loader2 className="w-3 h-3" /> Refresh</button>}
              </div>
              <ScrollArea className="h-[400px]">
                {!isConfigured ? (
                  <div className="py-16 text-center"><Link2 className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" /><p className="text-sm text-[#A3A3A3]">Connect WhatsApp Business API to see messages</p></div>
                ) : messages.messages?.length === 0 ? (
                  <div className="py-16 text-center"><MessageSquare className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" /><p className="text-sm text-[#A3A3A3]">No messages in this timeline</p></div>
                ) : (
                  <div className="divide-y divide-[#E5E5E5]">
                    {messages.messages?.map((msg, i) => (
                      <div key={msg.id || i} className="px-6 py-3 lead-row" data-testid={`wa-msg-${i}`}>
                        <div className="flex items-center gap-2 mb-1">
                          <User className="w-3 h-3 text-[#A3A3A3]" />
                          <span className="text-xs font-semibold">{msg.from_name || msg.from_number}</span>
                          <span className="text-[10px] text-[#A3A3A3] ml-auto flex items-center gap-1"><Clock className="w-2.5 h-2.5" />{msg.received_at ? new Date(msg.received_at).toLocaleTimeString() : ''}</span>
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

        {/* Group Message Tab */}
        <TabsContent value="groups">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Groups List */}
            <div className="lg:col-span-1 border border-[#E5E5E5]">
              <div className="border-b border-[#E5E5E5] px-5 py-3 flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Groups ({groups.length})</h3>
                {groups.length > 0 && (
                  <button onClick={selectAll} className="text-[10px] text-[#A3A3A3] hover:text-black" data-testid="select-all-groups">
                    {selectedGroups.length === groups.length ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>
              <ScrollArea className="h-[280px]">
                {groups.length === 0 ? (
                  <div className="py-10 text-center text-[#A3A3A3]"><Users className="w-8 h-8 mx-auto mb-2 opacity-30" /><p className="text-xs">No groups added yet</p></div>
                ) : (
                  <div className="divide-y divide-[#F5F5F5]">
                    {groups.map(g => (
                      <div key={g.id} className="px-4 py-2.5 flex items-center gap-3 lead-row" data-testid={`group-item-${g.id}`}>
                        <Checkbox checked={selectedGroups.includes(g.id)} onCheckedChange={() => toggleGroup(g.id)} className="rounded-none" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{g.name}</p>
                          <p className="text-[10px] text-[#A3A3A3] font-mono truncate">{g.group_id}</p>
                        </div>
                        <button onClick={() => removeGroup(g.id)} className="text-[#D4D4D4] hover:text-red-500 transition-colors"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
              {/* Add Group */}
              <div className="border-t border-[#E5E5E5] p-4 space-y-2">
                <Input data-testid="new-group-name" value={newGroupName} onChange={e => setNewGroupName(e.target.value)} placeholder="Group name" className="rounded-none border-[#E5E5E5] text-xs h-8" />
                <Input data-testid="new-group-id" value={newGroupId} onChange={e => setNewGroupId(e.target.value)} placeholder="Group JID / phone number" className="rounded-none border-[#E5E5E5] text-xs h-8 font-mono" />
                <button onClick={addGroup} data-testid="add-group-btn" className="w-full bg-[#FAFAFA] border border-[#E5E5E5] text-xs font-semibold py-1.5 flex items-center justify-center gap-1 hover:bg-[#F0F0F0] transition-colors">
                  <Plus className="w-3 h-3" /> Add Group
                </button>
              </div>
            </div>

            {/* Compose */}
            <div className="lg:col-span-2 space-y-4">
              <div className="border border-[#E5E5E5] p-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252] mb-4">Compose Message</h3>
                <textarea data-testid="group-message-input" value={groupMsg} onChange={e => setGroupMsg(e.target.value)}
                  placeholder="Type your message to send to all selected groups..."
                  rows={5}
                  className="w-full border border-[#E5E5E5] rounded-none px-4 py-3 text-sm resize-none outline-none focus:border-black" />

                {/* File Upload */}
                <div className="mt-3">
                  <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/jpg,application/pdf,.doc,.docx" onChange={handleFileChange} className="hidden" />
                  {groupFile ? (
                    <div className="flex items-center gap-3 border border-[#E5E5E5] bg-[#FAFAFA] px-4 py-2">
                      {groupFile.type.startsWith('image/') ? <Image className="w-4 h-4 text-blue-600" /> : <FileText className="w-4 h-4 text-amber-600" />}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{groupFile.name}</p>
                        <p className="text-[10px] text-[#A3A3A3]">{(groupFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                      <button onClick={() => setGroupFile(null)} className="text-[#A3A3A3] hover:text-red-500"><X className="w-4 h-4" /></button>
                    </div>
                  ) : (
                    <button onClick={() => fileInputRef.current?.click()} data-testid="attach-file-btn"
                      className="flex items-center gap-2 text-xs text-[#525252] border border-dashed border-[#D4D4D4] px-4 py-2.5 w-full justify-center hover:border-black hover:text-black transition-colors">
                      <Paperclip className="w-3.5 h-3.5" /> Attach Image (PNG, JPG) or Document (PDF, DOC)
                    </button>
                  )}
                </div>

                {/* Send */}
                <div className="mt-4 flex items-center gap-4">
                  <button data-testid="send-to-groups-btn" onClick={sendToGroups} disabled={sending || !isConfigured || selectedGroups.length === 0}
                    className="bg-[#0A0A0A] text-white px-6 py-2.5 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50">
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Send to {selectedGroups.length} Group{selectedGroups.length !== 1 ? 's' : ''}
                  </button>
                  {!isConfigured && <p className="text-xs text-amber-600">Requires WhatsApp Business API</p>}
                </div>

                {sendResult && (
                  <div className="mt-3 border border-[#E5E5E5] bg-[#FAFAFA] p-3">
                    <p className="text-xs font-bold text-[#525252]">Result: {sendResult.sent} sent, {sendResult.failed} failed out of {sendResult.total}</p>
                    {sendResult.results?.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 mt-1 text-[10px]">
                        {r.status === 'sent' ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <AlertTriangle className="w-3 h-3 text-red-500" />}
                        <span>{r.group}</span>
                        <span className="text-[#A3A3A3]">{r.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-blue-100 bg-blue-50 px-5 py-3">
                <p className="text-xs text-blue-700"><span className="font-bold">Service Window:</span> When contacts message you first, you have 24 hours to reply for free (no template needed). Outbound messages to new contacts require approved templates.</p>
              </div>
            </div>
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
                {manualScanning ? <><Loader2 className="w-4 h-4 animate-spin" />Analyzing...</> : <><Zap className="w-4 h-4" />Analyze and Extract Leads</>}
              </button>
              <p className="text-xs text-[#A3A3A3]">Works without WhatsApp API - directly processes pasted text</p>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
