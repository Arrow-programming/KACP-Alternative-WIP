import { Link } from 'react-router-dom';
import { useState } from 'react';

export function NewProgramGateView({ session, loading, refreshSession, returnTo, children, wasSignedIn }) {
  const [checkError, setCheckError] = useState('');
  async function checkSignIn() {
    setCheckError('');
    try {
      await refreshSession();
    } catch {
      setCheckError('Could not check your sign-in. Please try again.');
    }
  }

  if (loading && !wasSignedIn) {
    return <main className="project-page"><p className="state-message">Checking sign-in…</p></main>;
  }

  if (!session && !wasSignedIn) {
    return (
      <main className="project-page">
        <h1>Log in to create a program</h1>
        <p><Link to="/login" state={{ returnTo }}>Log in</Link> to start a new program.</p>
      </main>
    );
  }

  return (
    <>
      <p className="state-message" role="alert" hidden={Boolean(session)}>
        You are signed out. Your draft is still in this tab. Keep it open and{' '}
        <Link to="/login" state={{ returnTo }} target="_blank" rel="noopener noreferrer">
          log in in another tab
        </Link>{' '}
        before saving. <button type="button" onClick={() => void checkSignIn()}>Check sign-in</button>
        {checkError && <span role="alert">{checkError}</span>}
      </p>
      {children}
    </>
  );
}

export default function NewProgramGate(props) {
  const [wasSignedIn, setWasSignedIn] = useState(Boolean(props.session));
  if (props.session && !wasSignedIn) setWasSignedIn(true);
  return <NewProgramGateView {...props} wasSignedIn={wasSignedIn} />;
}
