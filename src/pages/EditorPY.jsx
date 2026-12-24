import { useMemo, useState } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_PYTHON_FILES } from '../lib/pythonProject';
import { useProfileStatus } from '../App';
import ProjectLowerSection from './project-editor/ProjectLowerSection';

export default function EditorPY() {
    const { session } = useAuth();
    const profileStatus = useProfileStatus(session?.user.id);
    const [projectTab, setProjectTab] = useState('documentation');
    const [draft, setProject] = useState(() => ({
        title: 'New Python Project',
        code: {
            format: 'multifile',
            kind: 'python',
            entry: 'main.py',
            files: DEFAULT_PYTHON_FILES.map(file => ({ ...file })),
        },
        is_published: false,
        newly_made: true,
        type: 'python',
    }));

    const userId = session?.user.id;
    const username = profileStatus?.username || 'Not signed in';
    const project = useMemo(() => ({
        ...draft,
        author_id: userId,
        profiles: { id: userId, username, project_moderators: [] },
    }), [draft, userId, username]);

    return (
        <main className="project-page">
            <CodeEditor
                project={project}
                setProject={setProject}
                currentUserId={userId}
                openHelpRequests={false}
            />
            <ProjectLowerSection
                isNew={true}
                isPublished={false}
                identity={{
                    project,
                    currentUserId: userId,
                    session,
                    profile: profileStatus,
                }}
                tabs={{
                    projectTab,
                    setProjectTab,
                }}
            />
        </main>
    );
}
