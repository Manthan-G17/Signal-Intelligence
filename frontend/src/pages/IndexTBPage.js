import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Progress } from '../components/ui/progress';
import { ScrollArea } from '../components/ui/scroll-area';
import { toast } from 'sonner';
import {
  Globe, Play, Square, Loader2, RefreshCw, Clock, FileText,
  ArrowUpRight, Zap, AlertCircle, CheckCircle2, Settings2
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function IndexTBPage() {
  const [maxPages, setMaxPages] = useState(50);
  const [recrawlDays, setRecrawlDays] = useState(7);
  const [status, setStatus] = useState({ running: false });
  const [pages, setPages] = useState([]);
  const [quickUrl, setQuickUrl] = useState('');
  const [quickScanning, setQuickScanning] = useState(false);
  const pollRef = useRef(null);

  const fetchStatus = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/indextb/status`, { withCredentials: true });
      setStatus(data);
    } catch { /* silent */ }
  }, []);

  const fetchPages = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/indextb/pages?limit=100`, { withCredentials: true });
      setPages(data);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchPages();
  }, [fetchStatus, fetchPages]);

  // Poll while crawling
  useEffect(() => {
    if (status.running) {
      pollRef.current = setInterval(() => {
        fetchStatus();
        fetchPages();
      }, 3000);
    } else if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [status.running, fetchStatus, fetchPages]);

  const startCrawl = async () => {
    try {
      await axios.post(`${API}/indextb/crawl`, { max_pages: maxPages, recrawl_days: recrawlDays }, { withCredentials: true });
      toast.success('Full site crawl started');
      fetchStatus();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to start crawl');
    }
  };

  const stopCrawl = async () => {
    try {
      await axios.post(`${API}/indextb/stop`, {}, { withCredentials: true });
      toast.info('Crawl stop requested');
    } catch { toast.error('Failed to stop'); }
  };

  const quickScan = async () => {
    if (!quickUrl.trim()) return;
    setQuickScanning(true);
    try {
      const { data } = await axios.post(`${API}/scan/indextb`, { url: quickUrl }, { withCredentials: true });
      toast.success(`Found ${data.leads_found} lead(s)`);
      setQuickUrl('');
      fetchPages();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Scan failed');
    } finally {
      setQuickScanning(false);
    }
  };

  const progress = status.total > 0 ? Math.round((status.progress / status.total) * 100) : 0;

  return (
    <div className="animate-fade-in" data-testid="indextb-page">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Engine</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          IndexTB Intelligence
        </h1>
        <p className="text-sm text-[#525252] mt-1">Full-site crawl of indextb.com — discovers MoUs, expansions, warehouse demand signals</p>
      </div>

      {/* Crawl Controls */}
      <div className="border border-[#E5E5E5] mb-6" data-testid="crawl-controls">
        <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#525252]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Full Site Crawl</h3>
          </div>
          <div className="flex items-center gap-2">
            {status.running ? (
              <button data-testid="stop-crawl-btn" onClick={stopCrawl}
                className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors">
                <Square className="w-3.5 h-3.5" /> Stop Crawl
              </button>
            ) : (
              <button data-testid="start-crawl-btn" onClick={startCrawl}
                className="flex items-center gap-2 bg-[#0A0A0A] text-white px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#262626] transition-colors">
                <Play className="w-3.5 h-3.5" /> Start Crawl
              </button>
            )}
          </div>
        </div>

        <div className="px-6 py-4">
          <div className="grid grid-cols-2 gap-6 mb-4">
            <div>
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#A3A3A3]">Max Pages</Label>
              <Input data-testid="max-pages-input" type="number" value={maxPages} onChange={e => setMaxPages(+e.target.value)}
                className="rounded-none border-[#E5E5E5] text-sm h-9 mt-1 w-32" min={10} max={200} />
              <p className="text-[10px] text-[#A3A3A3] mt-1">Pages to crawl per session</p>
            </div>
            <div>
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#A3A3A3]">Skip if crawled within (days)</Label>
              <Input data-testid="recrawl-days-input" type="number" value={recrawlDays} onChange={e => setRecrawlDays(+e.target.value)}
                className="rounded-none border-[#E5E5E5] text-sm h-9 mt-1 w-32" min={1} max={30} />
              <p className="text-[10px] text-[#A3A3A3] mt-1">Dedup: skips recently crawled pages</p>
            </div>
          </div>

          {/* Live Status */}
          {status.running && (
            <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-4 space-y-3" data-testid="crawl-status">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#0A0A0A]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">Crawling...</span>
                <span className="text-xs text-[#A3A3A3] ml-auto">{status.pages_crawled || 0} pages analyzed</span>
              </div>
              <Progress value={progress} className="h-1.5 rounded-none" />
              <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
                <span className="truncate max-w-md">{status.current_url}</span>
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1"><Zap className="w-3 h-3 text-[#E11D48]" />{status.leads_found || 0} leads</span>
                  {status.errors > 0 && <span className="flex items-center gap-1"><AlertCircle className="w-3 h-3 text-amber-500" />{status.errors} errors</span>}
                </div>
              </div>
            </div>
          )}

          {/* Completed Status */}
          {!status.running && status.completed_at && (
            <div className="border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3" data-testid="crawl-completed">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <div>
                <p className="text-xs font-bold text-emerald-700">Last crawl completed</p>
                <p className="text-[10px] text-emerald-600">{status.pages_crawled} pages, {status.leads_found} leads found — {new Date(status.completed_at).toLocaleString()}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Single URL Scan */}
      <div className="border border-[#E5E5E5] mb-6 p-6" data-testid="quick-scan">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-4 h-4 text-[#A3A3A3]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Quick Page Scan</h3>
        </div>
        <div className="flex gap-3">
          <Input data-testid="quick-url-input" value={quickUrl} onChange={e => setQuickUrl(e.target.value)}
            placeholder="https://indextb.com/sector/logistics"
            className="rounded-none border-[#E5E5E5] text-sm h-10 flex-1" />
          <button data-testid="quick-scan-btn" onClick={quickScan} disabled={quickScanning}
            className="bg-[#0A0A0A] text-white px-5 h-10 text-xs font-bold uppercase tracking-wider hover:bg-[#262626] transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap">
            {quickScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            Scan Page
          </button>
        </div>
      </div>

      {/* Crawled Pages */}
      <div className="border border-[#E5E5E5]" data-testid="crawled-pages">
        <div className="border-b border-[#E5E5E5] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#A3A3A3]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Crawled Pages</h3>
            <span className="text-xs text-[#A3A3A3]">({pages.length})</span>
          </div>
          <button onClick={fetchPages} className="text-xs text-[#A3A3A3] hover:text-black flex items-center gap-1 transition-colors">
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>

        <ScrollArea className="h-[400px]">
          {pages.length === 0 ? (
            <div className="py-16 text-center">
              <Globe className="w-10 h-10 mx-auto mb-3 text-[#D4D4D4]" />
              <p className="text-sm text-[#A3A3A3]">No pages crawled yet. Start a full crawl or scan a specific URL.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E5]">
              {pages.map((pg, i) => (
                <div key={pg.url || i} className="px-6 py-3 flex items-center gap-4 lead-row" data-testid={`page-row-${i}`}>
                  <div className="flex-1 min-w-0">
                    <a href={pg.url} target="_blank" rel="noopener noreferrer"
                      className="text-sm text-[#0A0A0A] hover:underline truncate block flex items-center gap-1">
                      {pg.url?.replace('https://indextb.com', '') || pg.url}
                      <ArrowUpRight className="w-3 h-3 flex-shrink-0 text-[#A3A3A3]" />
                    </a>
                    {pg.text_preview && <p className="text-[10px] text-[#A3A3A3] truncate mt-0.5">{pg.text_preview}</p>}
                  </div>
                  <div className="flex items-center gap-4 flex-shrink-0">
                    {pg.leads_count > 0 && (
                      <span className="text-xs font-bold text-[#E11D48] bg-rose-50 border border-rose-200 px-2 py-0.5">{pg.leads_count} leads</span>
                    )}
                    <span className="text-[10px] text-[#A3A3A3] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {pg.crawled_at ? new Date(pg.crawled_at).toLocaleDateString() : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
