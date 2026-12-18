import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const Ctx = createContext({ session: null, loading: true });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  return <Ctx.Provider value={{ session, loading }}>{children}</Ctx.Provider>;
}

export const signIn = (provider) =>
  supabase.auth.signInWithOAuth({
    provider,
<<<<<<< HEAD
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
  });
export const signOut = () => supabase.auth.signOut();
=======
    options: { 
      redirectTo: window.location.origin + import.meta.env.BASE_URL,
    },
  })
export const signOut = () => supabase.auth.signOut()
>>>>>>> a7111d6 (refactor nav as a component, fix self-upvoting, incomplete signin)
