
import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const Ctx = createContext({ session: null, loading: true, profileRevision: 0, refreshProfile: () => {} });

export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [profileRevision, setProfileRevision] = useState(0);

    const refreshProfile = () => setProfileRevision(revision => revision + 1);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
        return () => sub.subscription.unsubscribe();
    }, []);

    return <Ctx.Provider value={{ session, loading, profileRevision, refreshProfile }}>{children}</Ctx.Provider>;
}

export const signIn = (provider) =>
    supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
    });
export const signOut = () => supabase.auth.signOut();
