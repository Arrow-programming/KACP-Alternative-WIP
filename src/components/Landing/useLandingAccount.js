import { useEffect, useState } from 'react';

export default function useLandingAccount() {
  const [account, setAccount] = useState({ session: null, loading: true });
  const [profile, setProfile] = useState(null);
  const user = account.session?.user;

  useEffect(() => {
    let active = true;
    let subscription;
    let revision = 0;
    import('../../lib/supabase').then(async ({ supabase }) => {
      if (!active) return;
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        revision++;
        if (active) setAccount({ session, loading: false });
      });
      subscription = data.subscription;
      const requestedRevision = revision;
      const { data: initial, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (active && revision === requestedRevision) setAccount({ session: initial.session, loading: false });
    }).catch(() => {
      if (active && revision === 0) setAccount({ session: null, loading: false });
    });
    return () => { active = false; subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    import('../../lib/supabase').then(async ({ supabase }) => {
      const { data, error } = await supabase.from('profiles').select('username').eq('id', user.id).maybeSingle();
      if (error) throw error;
      if (active) setProfile({ userId: user.id, username: data?.username });
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  async function logout() {
    const { supabase } = await import('../../lib/supabase');
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setAccount({ session: null, loading: false });
  }

  return {
    ...account,
    username: (profile?.userId === user?.id ? profile?.username : null)
      || user?.user_metadata?.username || user?.user_metadata?.full_name || 'friend',
    logout,
  };
}