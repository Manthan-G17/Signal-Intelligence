import { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { Lock, Save, Loader2, User } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function SettingsPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      await axios.put(`${API}/auth/change-password`, {
        current_password: currentPassword,
        new_password: newPassword,
      }, { withCredentials: true });
      toast.success('Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const detail = err.response?.data?.detail;
      toast.error(typeof detail === 'string' ? detail : 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in max-w-lg" data-testid="settings-page">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#A3A3A3] mb-1">Configuration</p>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#0A0A0A]" style={{ fontFamily: 'Manrope' }}>
          Settings
        </h1>
      </div>

      {/* Profile Info */}
      <div className="border border-[#E5E5E5] p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <User className="w-4 h-4 text-[#A3A3A3]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Profile</h3>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between py-2 border-b border-[#F5F5F5]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">Name</span>
            <span className="text-sm text-[#0A0A0A]">{user?.name || 'Admin'}</span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#F5F5F5]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">Email</span>
            <span className="text-sm text-[#0A0A0A]">{user?.email || ''}</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A3A3A3]">Role</span>
            <span className="text-sm text-[#0A0A0A] capitalize">{user?.role || 'admin'}</span>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="border border-[#E5E5E5] p-6">
        <div className="flex items-center gap-3 mb-6">
          <Lock className="w-4 h-4 text-[#A3A3A3]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#525252]">Change Password</h3>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Current Password</Label>
            <Input
              data-testid="current-password-input"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="rounded-none border-[#E5E5E5] text-sm h-11 focus:border-black focus:ring-1 focus:ring-black"
              required
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">New Password</Label>
            <Input
              data-testid="new-password-input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-none border-[#E5E5E5] text-sm h-11 focus:border-black focus:ring-1 focus:ring-black"
              required
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase tracking-[0.15em] text-[#525252]">Confirm New Password</Label>
            <Input
              data-testid="confirm-password-input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="rounded-none border-[#E5E5E5] text-sm h-11 focus:border-black focus:ring-1 focus:ring-black"
              required
            />
          </div>

          <button
            data-testid="change-password-btn"
            type="submit"
            disabled={loading}
            className="bg-[#0A0A0A] text-white rounded-none px-6 py-2.5 text-sm font-semibold flex items-center gap-2 hover:bg-[#262626] transition-all disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
