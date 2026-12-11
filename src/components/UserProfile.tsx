'use client';

import { useState } from 'react';
import { useAuth } from '@/stores/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { User, LogOut } from 'lucide-react';

interface UserSession {
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  accessToken?: string;
}

export function UserProfile({ session }: { session: UserSession | null }) {
  const [loading, setLoading] = useState(false);
  const logout = useAuth((state) => state.logout);

  const handleLogout = async () => {
    setLoading(true);
    try {
      // Call the API to clear the httpOnly cookie
      await fetch('/api/auth', { method: 'DELETE' });
    } catch (error) {
      console.error('Logout API error:', error);
    } finally {
      // Use the store's logout (clears state + localStorage)
      logout();
      setLoading(false);
      // Reload to reflect unauthenticated state
      window.location.reload();
    }
  };

  if (!session?.user) {
    return null;
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <User className="h-5 w-5" />
          Account
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4 mb-4">
          <div className="flex-1">
            <h3 className="font-semibold">{session.user?.name || 'User'}</h3>
            <p className="text-sm text-muted-foreground">{session.user?.email}</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleLogout}
          disabled={loading}
          className="w-full"
        >
          <LogOut className="h-4 w-4 mr-2" />
          {loading ? 'Signing out...' : 'Sign Out'}
        </Button>
      </CardContent>
    </Card>
  );
}