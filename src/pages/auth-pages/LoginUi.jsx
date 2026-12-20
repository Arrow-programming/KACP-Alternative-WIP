
import { Link } from 'react-router-dom';

function RegisterFlag({ type }) {
  if (type === "register") return null

  return ( <p id = "signup-link">Don't have an account? <Link to="/register">Sign up</Link></p> );
}

export default function LoginUi ({ type, username, setUsername, password, setPassword, handleSubmit, oAuth, error }) {

  let title;

  if (type === "login") title = "Login";
  else if (type === "register") title = "Register";
  else throw "invalid type";

  return (
    <div id = "login-container">
      <p id = "login-title"> { title } </p>
      <p className = "login-info">Email</p>

      <input 
        className = "login-text" 
        spellCheck="false" 
        autoCorrect="off" 
        type="text" 
        autoComplete="off" 
        value={username} 
        onChange={(e) => setUsername(e.target.value)} 
      />

      <p class = "login-info">Password</p>

      <input className="login-text"
        spellCheck="false"
        autoCorrect="off"
        type="password"
        autoComplete="off"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <button id = "login-button" onClick={() => (handleSubmit(username, password))}> { title } </button>
      <p>{error}</p>

      <RegisterFlag type={type} />

      <button onClick={() => oAuth('github')} id = "github-login-button">
        <img src="../src/assets/github_logo.png" />
        Login with GitHub
           </button>
    </div>
  )
}