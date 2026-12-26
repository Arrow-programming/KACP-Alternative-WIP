/**
 * Moderator report queue.
 * @module pages/ModCenter
 */
/**
 * todo:
    - look up individual users
    - search up comments
    - suspend [DONE] / ban
    - hide comments
**/
// a "target" refers to the program, user, or post being resolved

import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import ProfileAvatar from '../components/ProfileAvatar'
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { contentId, contentPages, contentRequest } from '../lib/content-api'
import CategoryIcon from '@mui/icons-material/Category';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import timeAgo from '../lib/timeAgo'

const baseURL = `${import.meta.env.BASE_URL}app/#/`;
/**
 * Confirmation dialog for a moderator action.
 * @param {Object} props `actionName`, `action` and `setVerifyOpen`.
 * @function VerificationPopup
 * @memberof module:pages/ModCenter~
 */
const VerificationPopup = ({ actionName, action, setVerifyOpen }) => {
    return (
        <section className='mod-action-verify-cover'>
            <h1>Are you sure you want to proceed ({actionName})?</h1>
            <div>
                <button className='verify-cancel' onClick={() => setVerifyOpen(false)}>Cancel</button>
                <button className='verify-confirm' onClick={() => action()}>Yes, {actionName}</button>
            </div>
        </section>
    );
    
};
/**
 * Records the outcome in whichever store holds the report.
 * @param {string} resolution
 * @function resolveReport
 * @memberof module:pages/ModCenter~
 */
const resolveReport = async (session, report, resolution, onResolved, setResolveFormOpen) => {
    if (report.source === 'v2') {
        await contentRequest(`/api/v2/mod/reports/${contentId(report.id)}/resolve`, {
            method: 'POST', session, body: { resolution },
        });
    } else {
        const { error } = await supabase.from('reports')
            .update({ status: `resolved:${resolution}`, resolved_by: session.user.id,
                resolved_at: new Date().toISOString() })
            .eq('id', report.id);
        if (error) throw error;
    }
    onResolved(report.id, report.source === 'v2' ? 'resolved' : `resolved:${resolution}`);
    if (setResolveFormOpen) setResolveFormOpen(false);
};
/**
 * Unpublishes a program and resolves the report.
 * @param {string} id
 * @function hideProgram
 * @memberof module:pages/ModCenter~
 */
const hideProgram = async (id, session, report, onResolved, setResolveFormOpen) => {
    const { error: hideError } = await supabase.from('projects')
        .update({
            'is_published': false,
            'is_hidden': true,
            updated_at: new Date().toISOString()
        })
        .eq('id', id);
    if (hideError) throw hideError;
    await resolveReport(session, report, 'hidden', onResolved, setResolveFormOpen);
};
/**
 * Changes a user's standing and resolves the report.
 * @param {string} id
 * @param {string} newStanding
 * @function punishUser
 * @memberof module:pages/ModCenter~
 */
const punishUser = async (id, newStanding, session, report, onResolved, setResolveFormOpen) => {
    const { error } = await supabase.rpc('set_user_standing', {
        target_id: id,
        new_standing: newStanding,
    });
    if (error) throw error;
    if (report) await resolveReport(session, report, newStanding, onResolved, setResolveFormOpen);
};
/**
 * Deletes the reported comment after confirmation.
 * @function removeComment
 * @memberof module:pages/ModCenter~
 */
const removeComment = async (session, report, onCommentRemoved) => {
    if (!window.confirm('Remove this comment and its replies?')) return;
    await contentRequest(`/api/v2/comments/${contentId(report.target_id)}`, {
        method: 'DELETE', session,
    });
    onCommentRemoved();
    await resolveReport('removed');
};
/**
 * Runs an action and shows any error.
 * @param {Function} action
 * @function perform
 * @memberof module:pages/ModCenter~
 */
const perform = async (action, setActionError) => {
    try { setActionError(''); await action(); }
    catch (error) { setActionError(error.message ?? String(error)); }
};

/**
 * Actions for resolving a report.
 * @param {Object} props The report, its target and callbacks.
 * @function ResolveForm
 * @memberof module:pages/ModCenter~
 */
const ResolveForm = ({ report, target, setResolveFormOpen, onResolved, onCommentRemoved }) => {
    const [verifyOpen, setVerifyOpen] = useState(false);
    const { session } = useAuth();
    const [actionError, setActionError] = useState('');

    const targetHref = report.target_type === 'program'
        ? `${baseURL}project/${report.target_id}`
        : report.target_type === 'user'
          ? `${baseURL}profile/${report.target_id}`
          : null;
    const targetName = target.title ?? target.username ?? (report.target_type === 'post' ? 'comment' : 'Reported content');
    return (
        <section className='resolve-form-cover'>
            <div className='resolve-form'>
                <button type="button" className='close-resolve-form' aria-label="Close resolve report dialog"
                    onClick={() => setResolveFormOpen(false)}>
                    <CloseIcon />
                </button>
                <h2>Resolve report on {report.target_type}
                    {' '}{targetHref
                        ? <a target="_blank" rel="noreferrer" href={targetHref}>{targetName}</a>
                        : targetName}
                    <span style={{ color: "var(--muted)", fontSize: "0.7rem" }}><br></br>Report ID: {report.id}</span>
                </h2>
                <h4>{report.profiles?.username ?? 'Member'} reported for <span style={{ color: "var(--primary)" }}>{report.reason}</span></h4>
                <i style={{ color: "var(--muted)", marginBottom: "1rem" }}>{report.notes || "They did not provide any additional reasoning"}</i>
                {report.target_type === 'post' && (
                    <div className='reported-comment'>
                        <p>{target.body ?? 'Comment content is unavailable.'}</p>
                        {target.projectId && <a href={`${baseURL}project/${target.projectId}?comment=${target.id}`} target="_blank" rel="noreferrer">View program</a>}
                        {target.authorId && <a href={`${baseURL}profile/${target.authorId}`} target="_blank" rel="noreferrer">View author</a>}
                        {target.category && <span>Category: {target.category}</span>}
                        {target.deletedAt && <span>Comment already removed</span>}
                    </div>
                )}
                {report.target_type === 'user' &&
                    <i style={{ color: "var(--muted)", marginBottom: "1rem" }}>Recommended action:
                        {' '}<span style={{ fontWeight: 'bold' }}>
                            {target.standing === 'outstanding' ? 'Suspend' : (target.standing === 'suspended' || target.standing === 'banned' ? 'Ban' : 'Suspend')}
                        </span>
                    </i>}
                <div className='resolve-options'>
                    <button className='resolve-dismiss'
                        onClick={() => {
                            setVerifyOpen(true);
                            setActionError('');
                        }}>
                        Dismiss
                    </button>
                    {report.target_type === "program" &&
                        <button onClick={() => void perform(() => hideProgram(target.id, session, report, onResolved, setResolveFormOpen), setActionError)}>
                            Hide Program
                        </button>
                    }
                    {report.target_type === "user" && (
                        <>
                            <button onClick={() => void perform(() => punishUser(target.id, 'suspended', session, report, onResolved, setResolveFormOpen), setActionError)}>
                                Suspend User
                            </button>
                            <button onClick={() => void perform(() => punishUser(target.id, 'banned', session, report, onResolved, setResolveFormOpen), setActionError)}>
                                Ban User
                            </button>
                        </>
                    )}
                    {report.source === 'v2' && report.target_type === 'post' && report.status === 'unresolved' && target.id && !target.deletedAt && (
                        <button onClick={() => void perform(() => removeComment(session, report, onCommentRemoved))}>Remove Comment</button>
                    )}
                </div>
                {verifyOpen && <VerificationPopup actionName='dismiss' action={() => void perform(() => resolveReport(session, report, 'dismissed', onResolved, setResolveFormOpen))} setVerifyOpen={setVerifyOpen} />}
                {actionError && <p role='alert'>{actionError}</p>}
            </div>
        </section>
    );
};

const UserLookup = ({ input, setOpen, punishUser }) => {
    const [userData, setUserData] = useState([]);
    const [messageOpen, setMessageOpen] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [discussion, setDiscussion] = useState([]);
    const [reports, setReports] = useState([]); // Reports that the user has issued
    const [standingHistory, setStandingHistory] = useState([]);
    const [refresh, setRefresh] = useState(0);
    const [tipsMax, setTipsMax] = useState(15);
    const [questionsMax, setQuestionsMax] = useState(15);
    const [helpRequestsMax, setHelpRequestsMax] = useState(15);
    const [tipsExpanded, setTipsExpanded] = useState(true);
    const [questionsExpanded, setQuestionsExpanded] = useState(false);
    const [helpExpanded, setHelpExpanded] = useState(false);

    const lookupMethod = (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input?.trim())) ? 'id' : 'username';
    useEffect(() => {
        const fetchUser = async () => {
            const { data, error: fetchUserError } = await supabase.from('profiles')
                .select('*')
                .eq(lookupMethod, input?.trim())
                .maybeSingle();
            setError('');
            if (fetchUserError){
                console.error('[MODERATION] User lookup error', fetchUserError);
                setError(fetchUserError?.message ?? fetchUserError);
                return;
            }
            setError(false);
            setUserData(data);
        };
        fetchUser();
    }, [input, lookupMethod, refresh]);
    useEffect(() => {
        const fetchDiscussion = async () => {
            const { data, error: fetchDiscussionError } = await supabase.from('project_comments')
                .select('*')
                .eq('author_id', userData?.id)
                .order('created_at', { ascending: false })
                .range(0, Math.max(tipsMax, questionsMax, helpRequestsMax));
            if (fetchDiscussionError){
                console.error('[MODERATION] Discussion fetching error', fetchDiscussionError);
                setError(fetchDiscussionError?.mesage ?? fetchDiscussionError);
                return;
            }
            setError(false);
            setDiscussion(data);
        };
        fetchDiscussion();

        const fetchStandingHistory = async () => {
            const { data, fetchStandingsError } = await supabase.from('standing_history')
                .select('*')
                .eq('user_id', userData?.id);
            if (fetchStandingsError) {
                console.error('[MODERATION] Standing history fetching error', fetchStandingsError);
                setError(fetchStandingsError?.message ?? fetchStandingsError);
                return;
            }
            setError(false);
            setStandingHistory(data);
        };
        fetchStandingHistory();
    }, [userData?.id, tipsMax, questionsMax, helpRequestsMax])
    const joined_at = new Date(userData?.created_at).toLocaleDateString('en-US', {
        month: 'long', day: 'numeric', year: 'numeric'
    });
    const sendModMessage = async () => {
        const { error: sendError } = await supabase.rpc('mod_notify_user', {
            content: message.trim(),
            reportid: null,
            recipientid: userData.id,
        });
        if (sendError){
            console.error(error);
            setError(sendError?.message ?? sendError);
            return;
        }
        console.log('[MODERATION] Successfully sent message to user', input)
        setOpen(false);
    };
    return userData ? (
        <div className='popup-cover user-lookup-cover'>
            <div className='popup user-lookup'>
                <button className='popup-close' onClick={() => setOpen(false)}>
                    <CloseIcon />
                </button>
                <section>
                    <div style={{ display: "flex", alignItems: "center", gap: "2rem" }}>
                        <ProfileAvatar avatarUrl={userData?.avatar_url} size='large' />
                        <div>
                            <h1>{userData?.username}</h1>
                            <p>Joined on {joined_at}</p>
                        </div>
                    </div>
                    <p className='popup-subtle'>User ID: <span style={{ fontWeight: 'bold' }}>{userData?.id}</span></p>
                    <p className='popup-subtle'>Bio: <i>{userData?.bio}</i></p>
                    <div data-standing={userData?.standing} className='user-lookup-standing'>Standing: <span style={{ fontWeight: 'bold' }}>{userData?.standing?.[0].toUpperCase() + userData?.standing?.slice(1)}</span></div>

                    <div className='user-lookup-actions'>
                        {(userData?.standing === 'outstanding') ? 
                            <button onClick={async () => {
                                await punishUser(userData?.id, 'suspended')
                                setRefresh(prev => prev + 1)
                            }}>Suspend</button> 
                            : userData?.standing === 'suspended' ? <button onClick={async () => {
                                await punishUser(userData?.id, 'outstanding')
                                setRefresh(prev => prev + 1)
                            }}>Lift Suspension</button> 
                            : (<></>)}
                        {['outstanding', 'suspended'].includes(userData?.standing) ? 
                            <button onClick={async () => {
                                await punishUser(userData?.id, 'banned')
                                setRefresh(prev => prev + 1)
                            }}>Ban</button> 
                            : userData?.standing === 'banned' ? <button onClick={async () => {
                                await punishUser(userData?.id, 'outstanding')
                                setRefresh(prev => prev + 1)
                            }}>Unban</button> 
                            : (<></>)}
                        <button onClick={() => setMessageOpen(true)}>Send Message</button>
                    </div>
                    {messageOpen && (
                        <div className='user-lookup-actions' style={{ display: "flex", gap: "1rem", alignItems: "1rem" }}>
                            <input placeholder={`Send a message as a moderator to ${userData?.username}...`} 
                                style={{ padding: "1rem !important" }}
                                onChange={(e) => setMessage(e.target.value)} />
                            <button onClick={() => sendModMessage()}>Send</button>
                        </div>
                    )}
                </section>
                <section class='user-lookup-discussion'>
                    <h2>Discussion</h2>
{/* <span style={{ marginLeft: '0.5rem', rotate: `${tipsExpanded ? '90' : '0'}deg`}}>{'▶'}</span> */}
                    <h3 onClick={() => setTipsExpanded(prev => !prev)}>Comments</h3>
                    <div
                        aria-selected={tipsExpanded}>
                        {discussion.length > 0 &&
                        discussion.filter(comment => ['tips', 'thanks'].includes(comment.category)).map(comment => {
                            return (
                                <a href={`${baseURL}project/${comment.project_id}?comment=${comment.id}`}>
                                    <time dateTime={comment.created_at}><b>{timeAgo(comment.created_at)}</b></time> - 
                                    {' '}{comment.body}
                                </a>
                            );
                        })}
                    </div>

                    <h3 onClick={() => setQuestionsExpanded(prev => !prev)}>Questions</h3>
                    <div
                        aria-selected={questionsExpanded}>
                        {discussion.length > 0 &&
                        discussion.filter(comment => comment.category === 'question').map(comment => {
                            return (
                                <a href={`${baseURL}project/${comment.project_id}?comment=${comment.id}`}>
                                    <time dateTime={comment.created_at}><b>{timeAgo(comment.created_at)}</b></time> - 
                                    {' '}{comment.body}
                                </a>
                            );
                        })}
                    </div>

                    <h3 onClick={() => setHelpExpanded(prev => !prev)}>Help Requests</h3>
                    <div aria-selected={helpExpanded}>
                        {discussion.length > 0 &&
                        discussion.filter(comment => comment.category === 'help').map(comment => {
                            return (
                                <a href={`${baseURL}project/${comment.project_id}?comment=${comment.id}`}>
                                    <time dateTime={comment.created_at}><b>{timeAgo(comment.created_at)}</b></time> - 
                                    {' '}{comment.body}
                                </a>
                            );
                        })}
                    </div>
                </section>
                <section>
                    <h2>Report History</h2>
                    <h2>Standing Record</h2>
                    {standingHistory?.length > 0 &&
                    standingHistory?.map(incident => {
                        return (
                            <div className='incident'>
                                <time dateTime={incident.created_at}><b>{timeAgo(incident.created_at)}</b></time>
                            </div>
                        );
                    })}
                </section>
                {error && <p style={{ color: "red" }}>{error?.message ?? error}</p>}
            </div>
        </div>
    ) : (
        <div className='popup-cover'>
            <div className='popup'>
                <div className='popup-close' onClick={() => setOpen(false)}><CloseIcon /></div>
                <h1>User not found</h1>
                <p className='popup-subtle'>Searched for user with {lookupMethod} "{input}"</p>
                <p>Try checking their username or ID and try again (case-sensitive)</p>
            </div>
        </div>
    );
};

const reportsPerPage = 20;
/**
 * The report queue page.
 * @function ModCenter
 * @memberof module:pages/ModCenter~
 */
const ModCenter = () => {
    const { session } = useAuth();
    const [reports, setReports] = useState([]);
    const [targets, setTargets] = useState([]); // Reported users, programs, or comments
    const [error, setError] = useState("");
    const [resolveFormOpen, setResolveFormOpen] = useState(false);
    const [selectedReportIndex, setSelectedReportIndex] = useState(0);
    const [curPage, setCurPage] = useState(0);
    const [totalReports, setTotalReports] = useState(0);
    const [inputPage, setInputPage] = useState(curPage);
    const [category, setCategory] = useState('program');
    const [loading, setLoading] = useState(true);
    const [lookupUserId, setLookupUserId] = useState('');
    const [userInfoOpen, setUserInfoOpen] = useState(false);
    const [statusTab, setStatusTab] = useState('unresolved');
    const [tipsOpen, setTipsOpen] = useState(false);
    const [questionsOpen, setQuestionsOpen] = useState(false);
    const [helpRequestsOpen, setHelpRequestsOpen] = useState(false);

    const possibleTargets = ['Program', 'User', 'Post'];
    
    /**
     * Loads the reported program, user or comment.
     * @param {string} targetType
     * @param {string} targetId
     * @function fetchTarget
     * @memberof module:pages/ModCenter~
     */
    const fetchTarget = async (targetType, targetId) => {
        try {
            let data = [];
            switch (targetType) {
                case 'program': {
                    const { data: programData, error: fetchProgramError } = await supabase.from('projects')
                        .select('*')
                        .eq('id', targetId);

                    if (fetchProgramError) {
                        console.error(fetchProgramError)
                        return [];
                    }
                    data = programData?.[0];
                }
                break;
                case 'user': {
                    const { data: userData, error: fetchUserError } = await supabase.from('profiles')
                        .select('*')
                        .eq('id', targetId);
                    if (fetchUserError) {
                        console.error(fetchUserError)
                        return [];
                    }
                    data = userData?.[0];
                }
                break;
                case 'post': {
                    const postData = await contentRequest(`/api/v2/comments/${targetId}`, {
                        method: 'GET'
                    });
                    data = postData;
                }
                break;
            }
            return data;
        } catch (err) {
            console.error(err)
        }
    };

    useEffect(() => {
        (() => {
            setCurPage(0);
            setInputPage(0);
        })();
    }, [category]);
    useEffect(() => {
        let active = true;
        /**
         * Loads reports based on `statusTab` (unresolved or resolved) from both stores.
         * @function fetchReports
         * @memberof module:pages/ModCenter~
         */
        const fetchReports = async () => {
            try {
                setLoading(true);
                if (!session) return;
                const legacy = [];
                for (let offset = 0; ; offset += 500) {
                    const { data, error } = await supabase.from('reports')
                        .select('*, profiles!reports_reporter_id_fkey(*)')
                        .ilike('status', `${statusTab}%`)
                        .order('created_at', { ascending: false })
                        .range(offset, offset + 499);
                    if (error) throw error;
                    legacy.push(...(data ?? []));
                    if ((data?.length ?? 0) < 500) break;
                }
                const fresh = await contentPages('/api/v2/mod/reports', session);
                const reporterIds = [...new Set(fresh.map(row => row.reporterId))];
                const profiles = reporterIds.length ? await supabase.from('profiles')
                    .select('id,username,avatar_url').in('id', reporterIds) : { data: [], error: null };
                if (profiles.error) throw profiles.error;
                const byId = new Map((profiles.data ?? []).map(row => [row.id, row]));
                const combined = [
                    ...legacy.map(row => ({ ...row, source: 'legacy' })),
                    ...fresh.map(row => ({
                        id: row.id, reporter_id: row.reporterId,
                        target_type: row.targetType === 'comment' ? 'post' : row.targetType,
                        target_id: row.targetId, reason: row.reason, notes: row.notes,
                        status: row.status, created_at: row.createdAt,
                        profiles: byId.get(row.reporterId) ?? {}, source: 'v2',
                        comment: row.comment,
                    })).filter(row => row.status.startsWith(statusTab)),
                ].filter(row => row.target_type === category && row.status === 'unresolved')
                    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
                const data = combined.slice(curPage * reportsPerPage, (curPage + 1) * reportsPerPage);
                const fetchedTargets = await Promise.all(data.map(report => fetchTarget(report.target_type, report.target_id)));
                if (!active) return;
                setTargets(fetchedTargets);
                setTotalReports(combined.length);
                setInputPage(curPage + 1);
                setLoading(false);
                setReports(data);
                setError("");
            } catch (err) {
                if (!active) return;
                setError(err);
                setLoading(false);
                console.error(err);
            }
        };
        void fetchReports();
        return () => { active = false; };
    }, [curPage, category, session, statusTab]);
    const LoadingScreen = <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "30vh" }}>
        <h1 style={{ color: "var(--muted)" }}>Loading...</h1>
    </div>;

    return (
        <main className='mod-center'>
            <nav className='mod-center-nav'>
                <h1>Mod Center</h1>
                <hr />
                <h2><CategoryIcon />Category</h2>
                <select onChange={(e) => setCategory(e.target.value.toLowerCase())}>
                    {possibleTargets.map((key, index) => <option key={index}>{key}</option>)}
                </select>
                <h2><SearchIcon />User Lookup</h2>
                <input placeholder='User ID or username here' onChange={(e) => setLookupUserId(e.target.value)} onKeyDown={(e) => {
                    if (e.key === 'Enter') setUserInfoOpen(true);
                }} />
            </nav>
            <section>
                <h2>{category[0].toUpperCase() + category.slice(1)} Reports</h2>
                <div style={{ display: "flex", gap: "2rem" }}>
                    <p aria-selected={statusTab === 'unresolved'} onClick={() => setStatusTab('unresolved')} className='status-tab'>Unresolved</p>
                    <p aria-selected={statusTab === 'resolved'} onClick={() => setStatusTab('resolved')} className='status-tab'>Resolved</p>
                </div>
                {loading && LoadingScreen}
                {error && <p className="state-error">{error.message ?? error}</p>}
                <div className='reports-wrapper'>
                    {reports.map((report, index) => {
                        const reporterProfile = report.profiles;
                        const target = targets[index] ?? {};
                        const targetHref = report.target_type === 'program'
                            ? `${import.meta.env.BASE_URL}app/#/project/${report.target_id}`
                            : report.target_type === 'user'
                              ? `${import.meta.env.BASE_URL}app/#/profile/${report.target_id}`
                              : null;
                        const targetName = target.title ?? target.username ?? (report.target_type === 'post' ? 'comment' : 'Reported content');
                        // console.log(target)
                        return (
                            <div key={report.id} className='report-log'>
                                <div className='report-log-title'>
                                    <ProfileAvatar avatarUrl={reporterProfile?.avatar_url} />
                                    <h3>
                                        <a href={`${import.meta.env.BASE_URL}app/#/profile/${report.reporter_id}`}>{reporterProfile?.username ?? 'Member'}</a>
                                        {' '}reported on {report.target_type}{' '}
                                        {targetHref
                                            ? <a target="_blank" rel="noreferrer" href={targetHref}>{targetName}</a>
                                            : targetName}
                                    </h3>
                                </div>
                                <h4>Reason: <span style={{ color: "var(--primary)", fontWeight: "normal" }}>{report.reason}</span></h4>
                                <p><span style={{ fontWeight: "bold" }}>Additional Info</span>: {report.notes ?? "None provided"}</p>
                                {report.target_type === 'post' && (
                                    <p className="reported-comment-preview">{target.body ? `${target.body.slice(0, 20)}...` : 'Comment content is unavailable.'}</p>
                                )}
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

                {loading && totalReports > 12 && LoadingScreen}
                <div className='reports-nav'>
                    <button onClick={() => setCurPage(cur => Math.max(cur - 1, 0))}
                        disabled={curPage === 0}>
                        <ArrowBackIcon />
                    </button>
                    <p>Page </p>
                    <input
                        type='number'
                        min={1}
                        value={inputPage}
                        max={Math.max(1, Math.ceil(totalReports / reportsPerPage))}
                        onChange={(e) => setInputPage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                setCurPage(Math.max(0, Math.min(Number(e.target.value) - 1, Math.ceil(totalReports / reportsPerPage) - 1)));
                            }
                        }} />
                    <p>of {Math.max(1, Math.ceil(totalReports / reportsPerPage))}</p>
                    <button onClick={() => setCurPage(cur => Math.min(cur + 1, Math.max(0, Math.ceil(totalReports / reportsPerPage) - 1)))}
                        disabled={curPage >= Math.ceil(totalReports / reportsPerPage) - 1}>
                        <ArrowForwardIcon />
                    </button>
                </div>
            </section>
            {resolveFormOpen &&
                reports.length > 0 &&
                targets.length > 0 &&
                <ResolveForm
                    report={reports[selectedReportIndex]}
                    target={targets[selectedReportIndex] ?? {}}
                    setResolveFormOpen={setResolveFormOpen}
                    onResolved={(reportId, status) => setReports(current => current.map(item =>
                        item.id === reportId ? { ...item, status } : item))}
                    onCommentRemoved={() => setTargets(current => current.map((target, index) =>
                        index === selectedReportIndex && target
                            ? { ...target, deletedAt: new Date().toISOString() }
                            : target
                    ))}
                />}
            {userInfoOpen && <UserLookup input={lookupUserId} setOpen={setUserInfoOpen} punishUser={punishUser} />}
        </main>
    );
};

export default ModCenter;
