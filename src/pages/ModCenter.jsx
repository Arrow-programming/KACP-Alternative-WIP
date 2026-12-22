/**
 * todo:
    - look up individual users
    - search up comments
    - suspend / ban
    - hide comments
**/

import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import ProfileAvatar from '../components/ProfileAvatar'
import { contentId, contentPages, contentRequest } from '../lib/content-api'

const VerificationPopup = ({ action }) => {
    return (
        <section className='mod-action-verify-cover'>

        </section>
    );
};

const ResolveForm = ({ report, target, index, setResolveFormOpen }) => {
    const { session } = useAuth();
    const hideProgram = async (id) => {
        const { error: hideError } = await supabase.from('projects')
            .update({ is_published: false, updated_at: new Date().toISOString() })
            .eq('id', id);
        
        if (hideError) {
            console.error(hideError);
            return;
        }
        console.log("Hid program successfully!");
        setResolveFormOpen(false);
    };

    const baseURL = `${import.meta.env.BASE_URL}app/#/`;
    const linkToTarget = report.target_type === 'program' ?
        <a href={`${baseURL}project/${report.target_id}`} target='_blank'> {target.title ?? "Unknown Program"}</a> :
        (report.target_type === 'user' ?
        <a href={`${baseURL}profile/${import.meta.env.BASE_URL}`} target='_blank'> {target.username ?? "Unknown user"}</a> :
        <a></a> // Set up for jumping to comments later
    );
    return (
        <section className='resolve-form-cover'>
            <div className='resolve-form'>
                <div className='close-resolve-form'
                    onClick={() => setResolveFormOpen(false)}>
                    <svg xmlns="http://w3.org" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--dark-subtle)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </div>
                <h2>Resolve report on {report.target_type}
                    {linkToTarget}
                    <span style={{ color: "var(--dark-subtle)" }}> #{index}</span>
                </h2>
                <h4>{report.profiles.username} reported for <span style={{ color: "var(--primary)" }}>{report.reason}</span></h4>
                <i style={{ color: "var(--dark-subtle)", marginBottom: "1rem" }}>{report.notes ?? "They did not provide any additional reasoning"}</i>
                {report.target_type === "program" && 
                    <button onClick={() => hideProgram(target.id)}>
                        Hide Program
                    </button>
                }
            </div>
        </section>
    );
};

const ModCenter = () => {
    const { session } = useAuth();
    const [reports, setReports] = useState([]);
    const [targets, setTargets] = useState([]); // Reported users, programs, or comments
    const [error, setError] = useState("");
    const [resolveFormOpen, setResolveFormOpen] = useState(true);
    const [selectedReportIndex, setSelectedReportIndex] = useState(0);

    useEffect(() => {
        const fetchReports = async () => {
            try {
                if (!session) return;
                const [legacy, fresh] = await Promise.all([
                    supabase.from('reports').select('*, profiles!reports_reporter_id_fkey(*)'),
                    contentPages('/api/v2/mod/reports', session),
                ]);
                if (legacy.error) throw new Error(legacy.error.message);
                const reporterIds = [...new Set(fresh.map(row => row.reporterId))];
                const profiles = reporterIds.length ? await supabase.from('profiles')
                    .select('id,username,avatar_url').in('id', reporterIds) : { data: [], error: null };
                if (profiles.error) throw new Error(profiles.error.message);
                const byId = new Map((profiles.data ?? []).map(row => [row.id, row]));
                const data = [...(legacy.data ?? []).map(row => ({ ...row, source: 'legacy' })),
                    ...fresh.map(row => ({
                        id: row.id, reporter_id: row.reporterId, target_type: row.targetType,
                        target_id: row.targetId, reason: row.reason, notes: row.notes,
                        status: row.status, profiles: byId.get(row.reporterId) ?? {}, source: 'v2',
                    }))];
                const fetchedPrograms = await Promise.all(data.map((report) => fetchProgram(report.target_id)));
                setTargets(fetchedPrograms)
                // data.forEach(async (report) => {
                //     console.log("data:", data)
                //     if (report.target_type === "program"){
                //         const reportedProgram = await fetchProgram(report.target_id);
                //         setTargets(prevTargets => [...prevTargets, reportedProgram]);
                //     }
                // });
                setReports(data);

                // console.log(data)
            } catch (err) {
                setError(err);
                console.error(err);
            }
        };
        fetchReports()
    }, [session]);

    const fetchProgram = async (targetId) => {
        try {
            const { data, error: fetchProgramError } = await supabase.from('projects')
                .select('*')
                .eq('id', targetId);
            if (fetchProgramError){
                console.error(fetchProgramError)
                return [];
            }
            return data;
        } catch (err){ 
            console.error(err)
        }
    };
    
    return (
        <main className='mod-center'>
            <h1>Mod Center</h1>
            <h2>Project Reports</h2>
            {error && <p style={{ color: "red" }}>{error}</p>}
            <div className='reports-wrapper'>
                {reports.map((report, index) => {
                    const reporterProfile = report.profiles;
                    const target = targets[index]?.[0] ?? {};
                    return (
                        <div key={report.id} className='report-log'>
                            <div className='report-log-title'>
                                <ProfileAvatar avatarUrl={reporterProfile?.avatar_url} />
                                <h3>{reporterProfile?.username ?? 'Member'} reported on {report.target_type} <a target='_blank' href={`${import.meta.env.BASE_URL}app/#/project/${target.id}`}>{target.title}</a></h3>
                            </div>
                            <h4>Reason: <span style={{ color: "var(--dark-primary", fontWeight: "normal" }}>{report.reason}</span></h4>
                            <p><span style={{ fontWeight: "bold" }}>Additional Info</span>: {report.notes ?? "None provided"}</p>
                            <div className='report-actions'>
                                <button onClick={() => {
                                    setResolveFormOpen(true);
                                    setSelectedReportIndex(index);
                                }}>
                                    Resolve
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {resolveFormOpen && 
                reports.length > 0 && 
                targets.length > 0 && 
                <ResolveForm report={reports[selectedReportIndex]} target={targets[selectedReportIndex][0]} index={selectedReportIndex} setResolveFormOpen={setResolveFormOpen} />}
        </main>
    );
};

export default ModCenter;
