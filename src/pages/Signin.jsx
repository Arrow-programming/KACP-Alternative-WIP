import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import background from '../assets/login_background.svg'
import '../auth.css'

const Signin = () => {
    const { session, authLoading } = useAuth();

    return (
        <main className='auth-main'>
            <form className='auth-form'>
                <h1>Welcome Back!</h1>
            </form>
        </main>
    );
};
export default Signin;