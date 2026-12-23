import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useNavigate } from 'react-router-dom'

const reasons = {
    "AI-Generated" : "The user created all or a majority of the program with artificial intelligence",
    "Plagarism" : "The user copied all or a majority of the program from another user without proper credits",
    "Offensive" : "The program targets and insults a specific group due to race, gender, sexual orientation, religion, etc.",
    "Off-Topic" : "The program instigates unnecessary conflicts, or is too personal or unhelpful to be considered appropriate",
    "Invasive" : "The program attempts to intefere with user information (e.g. delete projects, edit usernames, etc.)",
    "Pleading" : "The author requests other users to vote up the program or has agreements with other users to exchange votes",
    "Other" : ""
};

const FlagForm = ({ program, setFlagFormIsOpen }) => {
    const [reason, setReason] = useState("AI-Generated");
    const [description, setDescription] = useState(reasons[reason]);
    const [notes, setNotes] = useState("");
    const [customReason, setCustomReason] = useState(null);
    const [error, setError] = useState("");

    const { session } = useAuth();

    const navigate = useNavigate();
    if (!session?.user.id) {
        navigate('/login');
        return;
    }

    const sendFlag = async (e) => {
        e.preventDefault();

        try {
            const { data, error: submitError } = await supabase.from("reports")
                .insert([{
                    reporter_id: session.user.id,
                    reason: reason !== 'Other' ? reason : customReason,
                    notes,
                    status: "unresolved",
                    target_type: "program",
                    target_id: program.id,
                }]);
            if (submitError){
                console.error(submitError)
                setError(submitError);
            } else {
                console.log(data);
                console.log("Successfully submitted report! Thank you!")
            }
        } catch (err) {
            console.error(err);
            setError(err);
        } finally {
            setFlagFormIsOpen(false);
        }
    };

    // keep for now
    // const testFetch = async () => {
    //     const { data, error } = await supabase.from('reports').select("*");
    //     console.log("current reports:", { data, error });
    // };
    // testFetch();

    const updateReason = (newReason) => {
        setReason(newReason);
        setDescription(reasons[newReason]);
    };

    return (
        <div className='flag-form-cover'>
            <form className='flag-form' onSubmit={sendFlag}>
                <div className='close-flag-form'
                    onClick={() => setFlagFormIsOpen(false)}>
                    <svg xmlns="http://w3.org" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--dark-subtle)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </div>
                <h2>Flag "{program.title}"</h2>
                <p>
                    If this project breaks the guidelines, 
                    please report down below
                </p>

                <h3>Reason</h3>
                <select onChange={(e) => updateReason(e.target.value)}>
                    {Object.keys(reasons).map((key, index) => (
                        <option key={index}>{key}</option>
                    ))}
                </select>
                {description && <p class='reason-description'>{description}</p>}
                
                {reason === "Other" && (
                    <input placeholder='State your custom reason here (e.g underage user, harrassment, phishing...)'></input>
                )}

                <label htmlFor="notes">Provide additional details down below (optional):</label>
                <textarea onChange={(e) => setNotes(e.target.value)}></textarea>

                <button type='submit'>Submit Flag</button>
                
                {error && <p style={{ color: "red" }}>{error}</p>}
            </form>
        </div>
    );
};

export default FlagForm;