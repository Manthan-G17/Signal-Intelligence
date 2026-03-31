import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { ScrollArea } from '../components/ui/scroll-area';
import {
  Scan, Warehouse, Home, DollarSign, Activity, Globe, MessageSquare,
  ArrowRight, CheckCircle2, XCircle, Clock, Target, Link2, Zap
} from 'lucide-react';
import { Link } from 'react-router-dom';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentScans, setRecentScans] = useState([]);

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/dashboard/stats`, { withCredentials: true });
      setStats(data);
      setRecentScans(data.recent_scans || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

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
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Dashboard</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
        </h1>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E5E5] divide-x divide-y lg:divide-y-0 divide-[#E5E5E5] mb-8 stagger-children" data-testid="metrics-grid">
        <MetricBlock icon={<Scan className="w-4 h-4" />} label="Total Scans" value={stats?.total_scans ?? '-'} />
        <MetricBlock icon={<Activity className="w-4 h-4" />} label="Leads Found" value={stats?.total_leads ?? '-'} />
        <MetricBlock icon={<Warehouse className="w-4 h-4" />} label="Hot Leads" value={stats?.hot_leads ?? '-'} hot />
        <MetricBlock icon={<DollarSign className="w-4 h-4" />} label="Est. Billing" value={stats ? `$${stats.est_billing_usd}` : '-'} />
      </div>

      {/* Engine Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Link to="/indextb" className="block border border-[#E5E5E5] hover:border-[#A3A3A3] transition-colors group" data-testid="indextb-card">
          <div className="p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-blue-50 flex items-center justify-center"><Globe className="w-5 h-5 text-blue-600" /></div>
              <div>
                <h3 className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>IndexTB Engine</h3>
                <p className="text-xs text-[#A3A3A3]">Full site crawl — MoUs, investments, warehouse demand</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#D4D4D4] group-hover:text-black transition-colors ml-auto" />
            </div>
            <p className="text-xs text-[#525252]">
              Crawls indextb.com to discover companies setting up in Gujarat. Every MoU = potential warehouse tenant.
              Auto-deduplicates. Run 2-3x per month.
            </p>
          </div>
        </Link>
        <Link to="/whatsapp" className="block border border-[#E5E5E5] hover:border-[#A3A3A3] transition-colors group" data-testid="whatsapp-card">
          <div className="p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-emerald-50 flex items-center justify-center"><MessageSquare className="w-5 h-5 text-emerald-600" /></div>
              <div>
                <h3 className="text-lg font-bold tracking-tight" style={{ fontFamily: 'Manrope' }}>WhatsApp Engine</h3>
                <p className="text-xs text-[#A3A3A3]">Auto-scan broker messages, broadcast to groups</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#D4D4D4] group-hover:text-black transition-colors ml-auto" />
            </div>
            <p className="text-xs text-[#525252]">
              Scan 5000+ weekly messages for property seekers & warehouse demand. One-click analysis with timeline filter.
              Broadcast listings to multiple groups.
            </p>
          </div>
        </Link>
      </div>

      {/* Main Grid: Quick Stats + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lead Breakdown */}
        <div className="lg:col-span-1">
          <div className="border border-[#E5E5E5] divide-y divide-[#E5E5E5]">
            <div className="px-6 py-4"><h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Lead Pipeline</h3></div>
            <div className="px-6 py-4 flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
              <span className="text-xs font-semibold text-[#525252] flex-1">Hot</span>
              <span className="text-lg font-bold" style={{ fontFamily: 'Manrope' }}>{stats?.hot_leads ?? 0}</span>
            </div>
            <div className="px-6 py-4 flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
              <span className="text-xs font-semibold text-[#525252] flex-1">Warm</span>
              <span className="text-lg font-bold" style={{ fontFamily: 'Manrope' }}>{stats?.warm_leads ?? 0}</span>
            </div>
            <div className="px-6 py-4 flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
              <span className="text-xs font-semibold text-[#525252] flex-1">Cold</span>
              <span className="text-lg font-bold" style={{ fontFamily: 'Manrope' }}>{stats?.cold_leads ?? 0}</span>
            </div>
            <Link to="/leads" className="block px-6 py-3 text-xs font-semibold text-[#0A0A0A] hover:bg-[#FAFAFA] transition-colors flex items-center gap-1" data-testid="view-leads-link">
              View All Leads <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Activity Feed */}
        <div className="lg:col-span-2 border border-[#E5E5E5]">
          <div className="border-b border-[#E5E5E5] px-6 py-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Recent Activity</h3>
          </div>
          <ScrollArea className="h-[280px]">
            <div className="p-4 space-y-1">
              {recentScans.length === 0 ? (
                <div className="text-center py-12 text-[#A3A3A3] text-sm">
                  <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />No activity yet — start scanning
                </div>
              ) : (
                recentScans.map((scan, i) => (
                  <div key={scan.id || i} className="flex items-start gap-3 px-3 py-3 lead-row" data-testid={`activity-item-${i}`}>
                    <div className={`mt-0.5 w-6 h-6 flex items-center justify-center flex-shrink-0 ${scan.status === 'completed' ? 'text-emerald-600' : 'text-[#A3A3A3]'}`}>
                      {scan.status === 'completed' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">
                          {scan.type?.includes('indextb') ? 'IndexTB' : scan.type?.includes('whatsapp') ? 'WhatsApp' : scan.type}
                        </span>
                        <span className="text-xs text-[#A3A3A3]">{scan.leads_found} leads</span>
                      </div>
                      <p className="text-xs text-[#A3A3A3] mt-0.5 truncate">{scan.input_summary}</p>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#A3A3A3] flex-shrink-0">
                      <Clock className="w-3 h-3" />{formatTime(scan.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}

function MetricBlock({ icon, label, value, hot }) {
  return (
    <div className="px-6 py-5 metric-card">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-[#A3A3A3]">{icon}</span>
        <span className="text-xs font-bold uppercase tracking-[0.15em] text-[#A3A3A3]">{label}</span>
      </div>
      <p className={`text-2xl font-extrabold tracking-tight ${hot ? 'text-[#E11D48]' : 'text-[#0A0A0A]'}`} style={{ fontFamily: 'Manrope' }}>
        {value}
      </p>
    </div>
  );
}
