/**
 * Sign-in state for the app.
 * @module lib/AuthContext
 */

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const Ctx = createContext({ session: null, loading: true, profileRevision: 0, refreshProfile: () => {}, refreshSession: async () => {} });

/**
 * Hook for the current auth state.
 * @returns {Object} `session`, `loading`, `profileRevision`, `refreshProfile` and `refreshSession`.
 */
export const useAuth = () => useContext(Ctx);

/**
 * Keeps the Supabase session in React context.
 * @param {Object} props
 */
export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [profileRevision, setProfileRevision] = useState(0);

    const refreshProfile = () => setProfileRevision(revision => revision + 1);
    const refreshSession = async () => {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        setSession(data.session);
        return data.session;
    };

    useEffect(() => {
        let active = true;
        supabase.auth.getSession()
            .then(({ data }) => { if (active) setSession(data.session); })
            .catch(() => { if (active) setSession(null); })
            .finally(() => { if (active) setLoading(false); });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
            if (active) {
                setSession(s);
                setLoading(false);
            }
        });
        return () => { active = false; sub.subscription.unsubscribe(); };
    }, []);

    return <Ctx.Provider value={{ session, loading, profileRevision, refreshProfile, refreshSession }}>{children}</Ctx.Provider>;
}

/**
 * Starts OAuth sign-in.
 * @param {string} provider
 * @returns {Promise<Object>}
 */
export const signIn = (provider) =>
    supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
    });
/**
 * @returns {Promise<Object>}
 */
export const signOut = () => supabase.auth.signOut();
