import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Camera, Lock, Mail, AlertCircle, Loader2 } from 'lucide-react';
import { auth } from '../lib/api';

export function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@dsms.io');
  const [password, setPassword] = useState('');
  const [show2FA, setShow2FA] = useState(false);
  const [partialToken, setPartialToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (!show2FA) {
        const res = await auth.login(email, password);
        if (res.requiresTwoFactor && res.partialToken) {
          setPartialToken(res.partialToken);
          setShow2FA(true);
        } else if (res.token && res.user) {
          auth.saveSession(res.token, res.user);
          navigate('/live');
        }
      } else {
        const res = await auth.verify2fa(partialToken, totpCode);
        if (res.token && res.user) {
          auth.saveSession(res.token, res.user);
          navigate('/live');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-900 to-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-800 rounded-2xl shadow-2xl p-8 border border-gray-700">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mb-4">
              <Camera className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">VisionNxt DSMS</h1>
            <p className="text-gray-400 text-sm mt-1">Digital Safety Monitoring System</p>
            <p className="text-gray-500 text-xs mt-1">BPCL Bina Refinery</p>
          </div>

          {error && (
            <div className="flex items-center gap-2 mb-4 p-3 bg-red-900/40 border border-red-700 rounded-lg text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            {!show2FA ? (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter your email"
                      required
                      disabled={loading}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter your password"
                      required
                      disabled={loading}
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Two-Factor Authentication Code
                </label>
                <input
                  type="text"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white text-center text-2xl tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="000000"
                  maxLength={6}
                  pattern="[0-9]*"
                  required
                  disabled={loading}
                />
                <p className="text-xs text-gray-400 mt-2">Enter the 6-digit code from your authenticator app</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {show2FA ? 'Verify & Login' : 'Sign In'}
            </button>

            {show2FA && (
              <button
                type="button"
                onClick={() => { setShow2FA(false); setError(''); }}
                className="w-full py-2 text-gray-400 hover:text-white text-sm transition-colors"
              >
                Back to login
              </button>
            )}
          </form>

          <div className="mt-6 pt-6 border-t border-gray-700">
            <p className="text-xs text-center text-gray-500">
              Credentials: admin@dsms.io / Admin@123
            </p>
          </div>
        </div>

        <p className="text-center text-gray-500 text-xs mt-6">
          © 2024 VisionNxt. All rights reserved.
        </p>
      </div>
    </div>
  );
}
