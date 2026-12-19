import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

function createOfflineSupabaseStub() {
  console.warn(
    '[AI Studio] Supabase is not configured (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) — using offline stub.'
  );

  const notConfiguredError = {
    message: 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable backend features.',
    code: 'SUPABASE_NOT_CONFIGURED',
  };

  const makeQueryBuilder = () => {
    let mode = 'select';
    let singleMode = null;

    const execute = () => {
      if (mode === 'insert' || mode === 'update' || mode === 'delete') {
        return { data: null, count: 0, error: notConfiguredError };
      }
      if (singleMode === 'single') {
        return { data: null, count: 0, error: notConfiguredError };
      }
      if (singleMode === 'maybeSingle') {
        return { data: null, count: 0, error: null };
      }
      return { data: [], count: 0, error: null };
    };

    const builder = {
      select() { return builder; },
      insert() { mode = 'insert'; return builder; },
      update() { mode = 'update'; return builder; },
      delete() { mode = 'delete'; return builder; },
      eq() { return builder; },
      neq() { return builder; },
      in() { return builder; },
      is() { return builder; },
      not() { return builder; },
      ilike() { return builder; },
      like() { return builder; },
      order() { return builder; },
      limit() { return builder; },
      range() { return builder; },
      maybeSingle() { singleMode = 'maybeSingle'; return builder; },
      single() { singleMode = 'single'; return builder; },
      then(onFulfilled, onRejected) {
        return Promise.resolve(execute()).then(onFulfilled, onRejected);
      },
      catch(onRejected) {
        return Promise.resolve(execute()).catch(onRejected);
      },
      finally(onFinally) {
        return Promise.resolve(execute()).finally(onFinally);
      },
    };

    return builder;
  };

  return {
    from() {
      return makeQueryBuilder();
    },
    rpc() {
      return Promise.resolve({ data: false, error: null });
    },
    functions: {
      invoke() {
        return Promise.resolve({ data: null, error: notConfiguredError });
      },
    },
    auth: {
      getSession() {
        return Promise.resolve({ data: { session: null }, error: null });
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
      signInWithOAuth() {
        return Promise.resolve({ data: null, error: notConfiguredError });
      },
      signOut() {
        return Promise.resolve({ error: null });
      },
    },
  };
}

export const supabase = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createOfflineSupabaseStub();