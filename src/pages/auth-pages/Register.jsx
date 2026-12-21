import { supabase } from '../../lib/supabase';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import LoginUi from './LoginUi';

 // for some reason I couldn't get the import of this to work so I posted this in for now maybe someone can help
 const signIn = (provider) =>
  supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
  });

function CheckEmail () {
  return (
      <div id = "login-container">
      <p id = "login-title"> Check your email </p>
    </div>
  );
}

export default function Login() {

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [registered, setRegistered] = useState(false);

  const navigate = useNavigate();

  async function registerWithUsername (email, password) {
    const { error } = await supabase.auth.signUp({ email, password });
    
    if (error) {
      setError(error + "");
    } else {
      setRegistered(true)
    }
  }

  return (
    <main className="login-page">
      <div id = "login-background"></div>
      {registered ? (
        <CheckEmail />
      ) : (
        <LoginUi 
          type="register" 
          username={username}
          setUsername={setUsername}
          password={password}
          setPassword={setPassword}
          handleSubmit={registerWithUsername}
          oAuth={signIn}
          error={error}
        />
      )}
     
    </main>
  );
}