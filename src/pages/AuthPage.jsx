/**
 * Log in and sign up.
 * @module pages/AuthPage
 */
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { signIn, useAuth } from '../lib/AuthContext';
import PlayfulAvatar from '../components/Landing/PlayfulAvatar';

const GITHUB_ICON = 'https://cdn.simpleicons.org/github/000000';
const GOOGLE_ICON = 'https://external-content.duckduckgo.com/iu/?u=https%3A%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2Fthumb%2Fc%2Fc1%2FGoogle_%2522G%2522_logo.svg%2F3840px-Google_%2522G%2522_logo.svg.png&f=1&nofb=1&ipt=188cde6c3b2fdc642030d86f4f0b521faa4c9c4668fc939d18a7cc878efee324&ipo=images';

/**
 * @param {Object} props `signup`, `active` and `returnTo`.
 * @function AuthPanel
 * @memberof module:pages/AuthPage~
 */
function AuthPanel({ signup, active, returnTo }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const id = signup ? 'signup' : 'login';
  const action = signup ? 'Sign up' : 'Log in';

  /**
   * Runs an auth request and shows its error or notice.
   * @param {Function} request
   * @function run
   * @memberof module:pages/AuthPage~
   */
  async function run(request) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data, error: authError } = await request();
      if (authError) setError(authError.message);
      // A new account without a session still has to confirm its email.
      else if (signup && data.user && !data.session) setNotice('Check your email to finish signing up.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : String(requestError));
    } finally {
      setBusy(false);
    }
  }

  /**
   * @param {Event} event
   * @function submit
   * @memberof module:pages/AuthPage~
   */
  function submit(event) {
    event.preventDefault();
    const credentials = { email: email.trim(), password };
    void run(() => signup
      ? supabase.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
        })
      : supabase.auth.signInWithPassword(credentials));
  }

  const emailField = (
    <div className="text-box">
      <label htmlFor={`${id}-email`}>{signup ? 'Email address' : 'Email'}</label>
      <input id={`${id}-email`} type="email" autoComplete="email" spellCheck="false" required
        placeholder={signup ? 'Enter your email address' : 'Email'}
        value={email} onChange={event => setEmail(event.target.value)} />
    </div>
  );
  const passwordField = (
    <div className="text-box">
      <label htmlFor={`${id}-password`}>Password</label>
      <input id={`${id}-password`} type="password" required
        autoComplete={signup ? 'new-password' : 'current-password'}
        minLength={signup ? 6 : undefined} placeholder="Password"
        value={password} onChange={event => setPassword(event.target.value)} />
    </div>
  );

  return (
    <section className={`panel ${signup ? 'right' : 'left'}`} inert={!active}>
      <h2>{signup ? 'Sign up' : 'Log in'}</h2>
      <p className="auth-intro">{signup ? 'Create your free CloverCode account.' : 'Enter your details to access your account.'}</p>
      <form className="form" onSubmit={submit}>
        <>{emailField}{passwordField}</>
        <button className="submit" type="submit" disabled={busy}>
          {busy ? 'Just a moment…' : signup ? 'Create account' : 'Log in'}
        </button>
      </form>
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message" role="status">{notice}</p>}
      <p className="line">Or</p>
      <div className="btns">
        <button type="button" disabled={busy} onClick={() => void run(() => signIn('github'))}>
          <img className="github-icon" src={GITHUB_ICON} alt="" />
          <span>{action} with GitHub</span>
        </button>
        <button type="button" disabled={busy} onClick={() => void run(() => signIn('google'))}>
          <img src={GOOGLE_ICON} alt="" />
          <span>{action} with Google</span>
        </button>
      </div>
      <p>
        {signup ? 'Already have an account? ' : "Don't have an account? "}
        <Link to={signup ? '/login' : '/register'} state={{ returnTo }}>{signup ? 'Log in' : 'Sign up'}</Link>
      </p>
    </section>
  );
}

/**
 * Redirects signed-in users to an allowed `returnTo` path.
 * @function AuthPage
 * @memberof module:pages/AuthPage~
 */
export default function AuthPage() {
  const { session } = useAuth();
  const location = useLocation();
  const signup = location.pathname === '/register';
  const returnTo = /^\/new\/(html|js|pjs|shader)$/.test(location.state?.returnTo ?? '')
    ? location.state.returnTo
    : '/';

  if (session) return <Navigate to={returnTo} replace />;

  return (
    <main className="auth-page">
      <div className={`auth-frame${signup ? ' is-signup' : ''}`}>
        <aside className={`auth-welcome ${signup ? 'auth-scene-create' : 'auth-scene-orbit'}`}>
          <h1>{signup ? <>Start learning.<br />Start creating.</> : <>Welcome back.</>}</h1>
          <p>{signup ? 'Learn to code, make your first game, and find people to build with.' : 'Your projects, your people, and your next discovery are waiting for you.'}</p>
          <div className="auth-avatar-garden">
            <span className="auth-garden-orbit" aria-hidden="true" />
            {signup ? <>
              <span className="auth-scene-code" aria-hidden="true">{'<hello world />'}</span>
              <PlayfulAvatar character="clover" className="auth-friend auth-friend-clover" />
              <PlayfulAvatar character="dino" className="auth-friend auth-friend-dino" />
              <PlayfulAvatar character="leaf" className="auth-friend auth-friend-leaf" />
            </> : <>
              <span className="auth-scene-moon" aria-hidden="true" />
              <PlayfulAvatar character="planet" className="auth-friend auth-friend-planet" />
              <PlayfulAvatar character="bird" className="auth-friend auth-friend-bird" />
              <PlayfulAvatar character="leaf" className="auth-friend auth-friend-leaf" />
            </>}
          </div>
        </aside>
        <div className="auth-forms-window"><div className="auth-forms-track">
          <AuthPanel active={!signup} returnTo={returnTo} />
          <AuthPanel signup active={signup} returnTo={returnTo} />
        </div></div>
      </div>
    </main>
  );
}
