import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ScrollArea } from '../components/ui/scroll-area';
import { toast } from 'sonner';
import {
  Scan, Warehouse, Home, DollarSign, Activity, Loader2, Globe, MessageSquare,
  ArrowUpRight, CheckCircle2, XCircle, Clock
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [scanTab, setScanTab] = useState('indextb');
  const [indextbUrl, setIndextbUrl] = useState('');
  const [whatsappText, setWhatsappText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [recentScans, setRecentScans] = useState([]);

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/dashboard/stats`, { withCredentials: true });
      setStats(data);
      setRecentScans(data.recent_scans || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const handleScan = async () => {
    if (scanTab === 'indextb' && !indextbUrl.trim()) {
      toast.error('Enter an IndexTB URL');
      return;
    }
    if (scanTab === 'whatsapp' && !whatsappText.trim()) {
      toast.error('Paste WhatsApp messages');
      return;
    }

    setScanning(true);
    try {
      const endpoint = scanTab === 'indextb' ? '/scan/indextb' : '/scan/whatsapp';
      const payload = scanTab === 'indextb' ? { url: indextbUrl } : { text: whatsappText };
      const { data } = await axios.post(`${API}${endpoint}`, payload, { withCredentials: true });

      if (data.leads_found > 0) {
        toast.success(`Found ${data.leads_found} lead(s)`);
      } else {
        toast.info('No actionable leads found in this content');
      }

      if (scanTab === 'indextb') setIndextbUrl('');
      else setWhatsappText('');

      fetchStats();
    } catch (err) {
      const msg = err.response?.data?.detail || 'Scan failed';
      toast.error(typeof msg === 'string' ? msg : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const formatTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const diff = Math.floor((now - d) / 60000);
    if (diff < 1) return 'Just now';
    if (diff < 60) return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return d.toLocaleDateString();
  };

  return (
    <div className="animate-fade-in" data-testid="dashboard-page">
      {/* Greeting */}
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Dashboard</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
        </h1>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E5E5] divide-x divide-y lg:divide-y-0 divide-[#E5E5E5] mb-8 stagger-children" data-testid="metrics-grid">
        <MetricBlock icon={<Scan className="w-4 h-4" />} label="Total Scans" value={stats?.total_scans ?? '-'} />
        <MetricBlock icon={<Activity className="w-4 h-4" />} label="Leads Found" value={stats?.total_leads ?? '-'} accent />
        <MetricBlock icon={<Warehouse className="w-4 h-4" />} label="Hot Leads" value={stats?.hot_leads ?? '-'} hot />
        <MetricBlock icon={<DollarSign className="w-4 h-4" />} label="Est. Billing" value={stats ? `$${stats.est_billing_usd}` : '-'} />
      </div>

      {/* Main Grid: Scanner + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Scanner - 2 cols */}
        <div className="lg:col-span-2 border border-[#E5E5E5] animate-slide-up" data-testid="scanner-section">
          <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>Scan & Predict Engine</h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">Extract leads from IndexTB or WhatsApp messages</p>
            </div>
          </div>

          <div className="p-6">
            <Tabs value={scanTab} onValueChange={setScanTab}>
              <TabsList className="bg-[#FAFAFA] rounded-none border border-[#E5E5E5] p-0.5 h-auto">
                <TabsTrigger
                  value="indextb"
                  data-testid="scan-tab-indextb"
                  className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2 transition-all"
                >
                  <Globe className="w-3.5 h-3.5 mr-1.5" />
                  IndexTB URL
                </TabsTrigger>
                <TabsTrigger
                  value="whatsapp"
                  data-testid="scan-tab-whatsapp"
                  className="rounded-none data-[state=active]:bg-black data-[state=active]:text-white text-sm px-4 py-2 transition-all"
                >
                  <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
                  WhatsApp Text
                </TabsTrigger>
              </TabsList>

              <TabsContent value="indextb" className="mt-4 space-y-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">IndexTB Page URL</Label>
                  <Input
                    data-testid="indextb-url-input"
                    value={indextbUrl}
                    onChange={(e) => setIndextbUrl(e.target.value)}
                    placeholder="https://indextb.com/sector/logistics"
                    className="bg-white border-[#E5E5E5] rounded-none px-4 py-2.5 focus:border-black focus:ring-1 focus:ring-black text-sm h-11"
                  />
                  <p className="text-xs text-[#A3A3A3]">Paste any IndexTB page URL to scan for warehouse lease demand signals</p>
                </div>
              </TabsContent>

              <TabsContent value="whatsapp" className="mt-4 space-y-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">WhatsApp Messages</Label>
                  <textarea
                    data-testid="whatsapp-text-input"
                    value={whatsappText}
                    onChange={(e) => setWhatsappText(e.target.value)}
                    placeholder="Paste WhatsApp group messages here...&#10;&#10;Example: Looking for 2BHK in Ahmedabad, budget 45L. Client ready to visit this week.&#10;&#10;Or: Need 50,000 sqft warehouse near Sanand GIDC for auto parts storage. Immediate requirement."
                    rows={6}
                    className="w-full bg-white border border-[#E5E5E5] rounded-none px-4 py-3 focus:border-black focus:ring-1 focus:ring-black text-sm resize-none outline-none"
                  />
                  <p className="text-xs text-[#A3A3A3]">Paste broker messages, property requirements, or warehouse inquiries</p>
                </div>
              </TabsContent>
            </Tabs>

            <button
              data-testid="scan-submit-btn"
              onClick={handleScan}
              disabled={scanning}
              className="mt-5 w-full bg-[#0A0A0A] text-white hover:bg-[#262626] rounded-none px-6 py-3 font-semibold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 scan-btn"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="scanning-pulse">Analyzing with AI...</span>
                </>
              ) : (
                <>
                  <Scan className="w-4 h-4" />
                  Scan & Extract Leads
                </>
              )}
            </button>
          </div>
        </div>

        {/* Activity Feed - 1 col */}
        <div className="border border-[#E5E5E5] animate-slide-up" style={{ animationDelay: '0.1s' }} data-testid="activity-section">
          <div className="border-b border-[#E5E5E5] px-6 py-4">
            <h3 className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>Activity Log</h3>
            <p className="text-xs text-[#A3A3A3] mt-0.5">Recent scan activity</p>
          </div>

          <ScrollArea className="h-[340px]">
            <div className="p-4 space-y-1">
              {recentScans.length === 0 ? (
                <div className="text-center py-12 text-[#A3A3A3] text-sm">
                  <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  No scans yet
                </div>
              ) : (
                recentScans.map((scan, i) => (
                  <div key={scan.id || i} className="flex items-start gap-3 px-3 py-3 lead-row" data-testid={`activity-item-${i}`}>
                    <div className={`mt-0.5 w-6 h-6 flex items-center justify-center flex-shrink-0 ${
                      scan.status === 'completed' ? 'text-emerald-600' : 'text-[#A3A3A3]'
                    }`}>
                      {scan.status === 'completed' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">
                          {scan.type === 'indextb' ? 'IndexTB' : 'WhatsApp'}
                        </span>
                        <span className="text-xs text-[#A3A3A3]">{scan.leads_found} leads</span>
                      </div>
                      <p className="text-xs text-[#A3A3A3] mt-0.5 truncate">{scan.input_summary}</p>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#A3A3A3] flex-shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatTime(scan.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Quick Stats Row */}
      <div className="mt-6 grid grid-cols-3 border border-[#E5E5E5] divide-x divide-[#E5E5E5]">
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#E11D48]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">Hot</span>
          <span className="text-lg font-bold ml-auto" style={{ fontFamily: 'Manrope' }}>{stats?.hot_leads ?? 0}</span>
        </div>
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">Warm</span>
          <span className="text-lg font-bold ml-auto" style={{ fontFamily: 'Manrope' }}>{stats?.warm_leads ?? 0}</span>
        </div>
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">Cold</span>
          <span className="text-lg font-bold ml-auto" style={{ fontFamily: 'Manrope' }}>{stats?.cold_leads ?? 0}</span>
        </div>
      </div>
    </div>
  );
}

function MetricBlock({ icon, label, value, accent, hot }) {
  return (
    <div className="px-6 py-5 metric-card">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-[#A3A3A3]">{icon}</span>
        <span className="text-xs font-bold uppercase tracking-[0.15em] text-[#A3A3A3]">{label}</span>
      </div>
      <p className={`text-2xl font-extrabold tracking-tight ${
        hot ? 'text-[#E11D48]' : accent ? 'text-[#0A0A0A]' : 'text-[#0A0A0A]'
      }`} style={{ fontFamily: 'Manrope' }}>
        {value}
      </p>
    </div>
  );
}
