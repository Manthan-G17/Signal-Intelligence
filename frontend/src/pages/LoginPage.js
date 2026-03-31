import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Loader2, ArrowRight, Warehouse } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" data-testid="login-page">
      {/* Left - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 lg:p-16">
        <div className="w-full max-w-md animate-fade-in">
          <div className="mb-12">
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-8 h-8 bg-black flex items-center justify-center">
                <Warehouse className="w-4 h-4 text-white" strokeWidth={1.5} />
              </div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3]">Real Estate Signal Intelligence</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-[#0A0A0A] leading-tight" style={{ fontFamily: 'Manrope' }}>
              Intelligence<br />Engine
            </h1>
            <p className="text-sm text-[#525252] mt-3 leading-relaxed">
              Warehouse & Real Estate demand prediction platform
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="border border-red-200 bg-red-50 text-red-700 text-sm px-4 py-3" data-testid="login-error">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Email</Label>
              <Input
                data-testid="login-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="bg-white border-[#E5E5E5] rounded-none px-4 py-2.5 focus:border-black focus:ring-1 focus:ring-black text-sm h-11"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Password</Label>
              <Input
                data-testid="login-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="bg-white border-[#E5E5E5] rounded-none px-4 py-2.5 focus:border-black focus:ring-1 focus:ring-black text-sm h-11"
                required
              />
            </div>

            <button
              data-testid="login-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full bg-[#0A0A0A] text-white hover:bg-[#262626] rounded-none px-6 py-3 font-semibold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98]"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Sign In
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Right - Image */}
      <div className="hidden lg:block lg:w-1/2 relative overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1769778674824-e69f58d7c55d?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA2MTJ8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjB3YXJlaG91c2UlMjBhcmNoaXRlY3R1cmUlMjBleHRlcmlvcnxlbnwwfHx8fDE3NzQ5NjcwNjZ8MA&ixlib=rb-4.1.0&q=85"
          alt="Modern warehouse"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 login-image-overlay" />
        <div className="absolute bottom-0 left-0 right-0 p-10">
          <div className="border border-white/20 bg-white/10 backdrop-blur-xl p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/60 mb-2">Gujarat, India</p>
            <p className="text-white text-lg font-semibold" style={{ fontFamily: 'Manrope' }}>
              #1 Ranked State in Logistics Index
            </p>
            <p className="text-white/70 text-sm mt-1">Handling 40% of India's port cargo</p>
          </div>
        </div>
      </div>
    </div>
  );
}
