import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Badge } from '../components/ui/badge';
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';
import { Input } from '../components/ui/input';
import { ScrollArea } from '../components/ui/scroll-area';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription
} from '../components/ui/sheet';
import { toast } from 'sonner';
import {
  Warehouse, Home, Globe, MessageSquare, ArrowUpRight, Trash2,
  MapPin, Building2, Clock, Target, ChevronRight, X, Save, Ban
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CLASSIFICATION_STYLES = {
  hot: 'bg-rose-50 text-rose-700 border-rose-200',
  warm: 'bg-amber-50 text-amber-700 border-amber-200',
  cold: 'bg-blue-50 text-blue-700 border-blue-200',
};

export default function LeadsPage() {
  const [leads, setLeads] = useState([]);
  const [filter, setFilter] = useState('all');
  const [hideExpired, setHideExpired] = useState(true);
  const [selectedLead, setSelectedLead] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', phone: '', email: '', notes: '' });
  const [saving, setSaving] = useState(false);

  const fetchLeads = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.append('classification', filter);
      if (hideExpired) params.append('hide_expired', 'true');
      const { data } = await axios.get(`${API}/leads?${params}`, { withCredentials: true });
      setLeads(data);
    } catch { /* silent */ }
  }, [filter, hideExpired]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const openLead = async (lead) => {
    setSelectedLead(lead);
    setContactForm(lead.contact_info || { name: '', phone: '', email: '', notes: '' });
    setSheetOpen(true);
  };

  const saveContact = async () => {
    if (!selectedLead) return;
    setSaving(true);
    try {
      await axios.put(`${API}/leads/${selectedLead.id}/contact`, contactForm, { withCredentials: true });
      toast.success('Contact info saved');
      fetchLeads();
    } catch {
      toast.error('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const deleteLead = async (id) => {
    try {
      await axios.delete(`${API}/leads/${id}`, { withCredentials: true });
      toast.success('Lead deleted');
      setSheetOpen(false);
      fetchLeads();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const toggleExpire = async (id) => {
    try {
      const { data } = await axios.put(`${API}/leads/${id}/expire`, {}, { withCredentials: true });
      toast.success(data.message);
      fetchLeads();
      if (selectedLead?.id === id) {
        setSelectedLead(prev => ({ ...prev, is_expired: data.is_expired }));
      }
    } catch {
      toast.error('Failed to update');
    }
  };

  const counts = {
    all: leads.length,
    hot: leads.filter(l => l.classification === 'hot').length,
    warm: leads.filter(l => l.classification === 'warm').length,
    cold: leads.filter(l => l.classification === 'cold').length,
  };

  return (
    <div className="animate-fade-in" data-testid="leads-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Intelligence</p>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
            Leads
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Switch
            data-testid="hide-expired-toggle"
            checked={hideExpired}
            onCheckedChange={setHideExpired}
            className="data-[state=checked]:bg-black"
          />
          <Label className="text-xs font-semibold text-[#525252] cursor-pointer" onClick={() => setHideExpired(!hideExpired)}>
            Hide Expired
          </Label>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E5E5E5] mb-6 space-x-8" data-testid="leads-tabs">
        {['all', 'hot', 'warm', 'cold'].map(tab => (
          <button
            key={tab}
            data-testid={`leads-tab-${tab}`}
            onClick={() => setFilter(tab)}
            className={`pb-3 text-sm font-semibold transition-colors capitalize ${
              filter === tab
                ? 'border-b-2 border-black text-black'
                : 'text-[#525252] hover:text-black'
            }`}
          >
            {tab === 'all' ? 'All' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            <span className="ml-1.5 text-xs text-[#A3A3A3]">{counts[tab]}</span>
          </button>
        ))}
      </div>

      {/* Leads List */}
      {leads.length === 0 ? (
        <div className="border border-[#E5E5E5] py-16 text-center">
          <Target className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" />
          <p className="text-sm text-[#A3A3A3]">No leads found. Start scanning to discover opportunities.</p>
        </div>
      ) : (
        <div className="border border-[#E5E5E5] divide-y divide-[#E5E5E5]" data-testid="leads-list">
          {leads.map((lead, i) => (
            <div
              key={lead.id}
              onClick={() => openLead(lead)}
              className="flex items-center gap-4 px-6 py-4 cursor-pointer lead-row group"
              data-testid={`lead-row-${i}`}
            >
              {/* Source icon */}
              <div className={`w-8 h-8 flex items-center justify-center flex-shrink-0 ${
                lead.source === 'indextb' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'
              }`}>
                {lead.source === 'indextb' ? <Globe className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#0A0A0A] truncate">{lead.title}</span>
                  {lead.is_expired && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] bg-[#F5F5F5] px-1.5 py-0.5">Expired</span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-[#A3A3A3]">
                  {lead.location && (
                    <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{lead.location}</span>
                  )}
                  {lead.industry && (
                    <span className="flex items-center gap-1"><Building2 className="w-3 h-3" />{lead.industry}</span>
                  )}
                  {lead.timeline && (
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{lead.timeline}</span>
                  )}
                </div>
              </div>

              {/* Type badge */}
              <div className="flex-shrink-0">
                {lead.opportunity_type?.includes('warehouse') ? (
                  <span className="flex items-center gap-1 text-xs text-[#525252]"><Warehouse className="w-3.5 h-3.5" />Warehouse</span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-[#525252]"><Home className="w-3.5 h-3.5" />Residential</span>
                )}
              </div>

              {/* Classification */}
              <Badge
                className={`border rounded-none px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${CLASSIFICATION_STYLES[lead.classification] || CLASSIFICATION_STYLES.cold}`}
                data-testid={`lead-badge-${lead.classification}`}
              >
                {lead.classification}
              </Badge>

              <ChevronRight className="w-4 h-4 text-[#D4D4D4] group-hover:text-[#525252] transition-colors flex-shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Detail Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full sm:max-w-lg bg-white border-l border-[#E5E5E5] overflow-y-auto" data-testid="lead-detail-sheet">
          {selectedLead && (
            <>
              <SheetHeader className="pb-4 border-b border-[#E5E5E5]">
                <div className="flex items-center gap-2 mb-2">
                  <Badge className={`border rounded-none px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${CLASSIFICATION_STYLES[selectedLead.classification]}`}>
                    {selectedLead.classification}
                  </Badge>
                  {selectedLead.is_expired && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3] bg-[#F5F5F5] px-2 py-0.5">Expired</span>
                  )}
                </div>
                <SheetTitle className="text-xl font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>
                  {selectedLead.title}
                </SheetTitle>
                <SheetDescription className="text-sm text-[#525252]">
                  {selectedLead.insight}
                </SheetDescription>
              </SheetHeader>

              <div className="py-6 space-y-6">
                {/* Scores */}
                <div className="grid grid-cols-3 border border-[#E5E5E5] divide-x divide-[#E5E5E5]">
                  <ScoreBlock label="Warehouse" value={selectedLead.warehouse_score} />
                  <ScoreBlock label="Residential" value={selectedLead.residential_score} />
                  <ScoreBlock label="Urgency" value={selectedLead.urgency_score} />
                </div>

                {/* Details Grid */}
                <div className="space-y-3">
                  <DetailRow label="Source" value={selectedLead.source === 'indextb' ? 'IndexTB' : 'WhatsApp'} />
                  {selectedLead.source_url && <DetailRow label="URL" value={selectedLead.source_url} link />}
                  <DetailRow label="Industry" value={selectedLead.industry} />
                  <DetailRow label="Company Type" value={selectedLead.company_type} />
                  <DetailRow label="Origin" value={selectedLead.origin_hint} />
                  <DetailRow label="Location" value={selectedLead.location} />
                  <DetailRow label="Stage" value={selectedLead.stage} />
                  <DetailRow label="Land Req." value={selectedLead.land_requirement} />
                  <DetailRow label="Warehouse Demand" value={selectedLead.warehouse_demand} />
                  <DetailRow label="Timeline" value={selectedLead.timeline} />
                  <DetailRow label="Property Value" value={selectedLead.property_value_crores ? `${selectedLead.property_value_crores} Cr` : ''} />
                  <DetailRow label="Recommended" value={selectedLead.recommended_action} />
                  <DetailRow label="Opportunity" value={selectedLead.opportunity_type?.replace('_', ' ')} />
                </div>

                {/* Contact Form (WhatsApp leads) */}
                {selectedLead.source === 'whatsapp' && (
                  <div className="border border-[#E5E5E5] p-5">
                    <h4 className="text-sm font-bold uppercase tracking-wider text-[#525252] mb-4">Contact Information</h4>
                    <div className="space-y-3">
                      <div>
                        <Label className="text-xs text-[#A3A3A3]">Name</Label>
                        <Input
                          data-testid="contact-name-input"
                          value={contactForm.name || ''}
                          onChange={e => setContactForm(p => ({ ...p, name: e.target.value }))}
                          className="rounded-none border-[#E5E5E5] text-sm h-9 mt-1"
                          placeholder="Contact name"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-[#A3A3A3]">Phone</Label>
                        <Input
                          data-testid="contact-phone-input"
                          value={contactForm.phone || ''}
                          onChange={e => setContactForm(p => ({ ...p, phone: e.target.value }))}
                          className="rounded-none border-[#E5E5E5] text-sm h-9 mt-1"
                          placeholder="+91 XXXXX XXXXX"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-[#A3A3A3]">Email</Label>
                        <Input
                          data-testid="contact-email-input"
                          value={contactForm.email || ''}
                          onChange={e => setContactForm(p => ({ ...p, email: e.target.value }))}
                          className="rounded-none border-[#E5E5E5] text-sm h-9 mt-1"
                          placeholder="email@example.com"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-[#A3A3A3]">Notes</Label>
                        <textarea
                          data-testid="contact-notes-input"
                          value={contactForm.notes || ''}
                          onChange={e => setContactForm(p => ({ ...p, notes: e.target.value }))}
                          className="w-full border border-[#E5E5E5] rounded-none px-3 py-2 text-sm resize-none outline-none focus:border-black mt-1"
                          rows={3}
                          placeholder="Additional notes..."
                        />
                      </div>
                      <button
                        data-testid="save-contact-btn"
                        onClick={saveContact}
                        disabled={saving}
                        className="bg-[#0A0A0A] text-white rounded-none px-4 py-2 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Saving...' : 'Save Contact'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    data-testid="toggle-expire-btn"
                    onClick={() => toggleExpire(selectedLead.id)}
                    className="flex items-center gap-2 text-sm font-semibold text-[#525252] hover:text-black border border-[#E5E5E5] px-4 py-2 transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {selectedLead.is_expired ? 'Restore' : 'Mark Expired'}
                  </button>
                  <button
                    data-testid="delete-lead-btn"
                    onClick={() => deleteLead(selectedLead.id)}
                    className="flex items-center gap-2 text-sm font-semibold text-red-600 hover:text-red-700 border border-red-200 px-4 py-2 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ScoreBlock({ label, value }) {
  const color = value > 70 ? 'text-[#E11D48]' : value > 40 ? 'text-[#F59E0B]' : 'text-[#3B82F6]';
  return (
    <div className="px-4 py-3 text-center">
      <p className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3] mb-1">{label}</p>
      <p className={`text-xl font-extrabold ${color}`} style={{ fontFamily: 'Manrope' }}>{value}</p>
    </div>
  );
}

function DetailRow({ label, value, link }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between py-2 border-b border-[#F5F5F5] last:border-0">
      <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3] w-32 flex-shrink-0">{label}</span>
      {link ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline truncate max-w-[250px] flex items-center gap-1">
          {value.length > 40 ? value.substring(0, 40) + '...' : value}
          <ArrowUpRight className="w-3 h-3 flex-shrink-0" />
        </a>
      ) : (
        <span className="text-sm text-[#0A0A0A] text-right capitalize">{value}</span>
      )}
    </div>
  );
}
