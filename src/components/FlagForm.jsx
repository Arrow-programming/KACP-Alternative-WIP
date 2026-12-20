import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useNavigate } from 'react-router-dom'

const FlagForm = ({ programTitle }) => {
    const { session } = useAuth();

    const navigate = useNavigate();
    if (!session?.user.id) {
        navigate('/login');
        return;
    }

    return (
        <div className='flag-form-cover'>
            <section className='flag-form'>
                <h2>Flag "{programTitle}"</h2>
                <p>If this project breaks the guidelines, please report down below</p>
            </section>
        </div>
    );
};

export default FlagForm;