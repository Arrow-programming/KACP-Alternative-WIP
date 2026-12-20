import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';


 // for some reason I couldn't get the import of this to work so I posted this in for now maybe someone can help
 const signIn = (provider) =>
  supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'app/' },
  });

export default function Login() {

  return (
    <main className="login-page">
      <div id = "login-background"></div>
        <div id = "login-container">
            <p id = "login-title">Login</p>
            <p class = "login-info">Username</p>
            <input class = "login-text" spellcheck="false" autocorrect="off" type="text" autocomplete="off" placeholder="Username" />
            <p class = "login-info">Password</p>
            <input class = "login-text" spellcheck="false" autocorrect="off" type="password" autocomplete="off" placeholder="Password" />
            <button id = "login-button">Login</button>

            <p id = "signup-link">Don't have an account? <Link to="/signup">Sign up</Link></p>
            <button onClick={() => signIn('github')} id = "github-login-button">
              <img src="../src/assets/github_logo.png" />
              Login with GitHub
                 </button>
        </div>
    </main>
  );
}