import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import RoleBadges from '../components/RoleBadges';
import SearchOpener from '../components/Home/SearchOpener';
import { contentRequest } from '../lib/content-api';

const PAGE_SIZE = 12;

const sortTabs = [
  {id: "hot", label: "Hot"},
  {id: "recent", label: "Recent"},
  {id: "votes", label: "Votes"}
]

function fetchProjectsPage({ page, term, searchType, category, sort, range, rangeStart, rangeEnd }) {
  const query = new URLSearchParams({ page, term, searchType, category, sort, range, rangeStart, rangeEnd });
  return contentRequest(`/api/v2/discovery/projects?${query}`)
    .then(({ items, total }) => ({ data: items, count: total, error: null }))
    .catch(error => ({ data: null, count: 0, error }));
}

export default function Home() {
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('hot');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState(''); // search text after a short typing pause
  const [searchType, setSearchType] = useState('project');
  const [category, setCategory] = useState('all');
  const [toggled, setToggled] = useState(true);
  const [projectType, setProjectType] = useState('all');
  const [range, setRange] = useState('none');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const latestRequest = useRef(0);

  function DateRange({rangeStart, rangeEnd}) {
    return (<>
      <div className='range-element'>Start</div>
      <input 
        className='range-element'
        type="date" 
        value={rangeStart} 
        min="2026-12-16"
        max={rangeEnd}
        onChange={event => {
          setRangeStart(event.target.value);
          setPage(1);
        }}
      />
      <div className='range-element'>End</div>
      <input 
        className='range-element'
        type="date" 
        value={rangeEnd} 
        min={rangeStart}
        onChange={event => {
          setRangeEnd(event.target.value);
          setPage(1);
        }}
      />
    </>);
  }
  function AgeRange({rangeStart, rangeEnd}) {
    return (<select
      className='range-element'
      aria-label="Filter for age"
      value={rangeStart}
      onChange={event => {
        setRangeStart(event.target.value);
        setRangeEnd("Some Age");
        setPage(1);
      }}
    >
      <option value='minute'>Last Minute</option>
      <option value='hour'>Last Hour</option>
      <option value='day'>Last Day</option>
      <option value='week'>Last Week</option>
      <option value='month'>Last Month</option>
      <option value='year'>Last Year</option>
    </select>);
  }
  function VotesRange({rangeStart, rangeEnd}) {
    return (<>
      <input
        className='range-element'
        type="number"
        placeholder="Vote min"
        min="0"
        max={rangeEnd}
        aria-label="Vote range"
        value={rangeStart}
        onChange={event => {
          setRangeStart(event.target.value);
          setPage(1)
        }}
      />
      <input
        className='range-element'
        type="number"
        placeholder="Vote max"
        min={rangeStart}
        max="1000000"
        aria-label="Vote range"
        value={rangeEnd}
        onChange={event => {
          setRangeEnd(event.target.value);
          setPage(1)
        }}
      />
    </>);
  }



  // Wait for a pause in typing so we don't query on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const requestId = ++latestRequest.current;
    const filters = { page, term, searchType, category, sort, projectType, range, rangeStart, rangeEnd };

    fetchProjectsPage(filters).then(result => {
      if (requestId !== latestRequest.current) return; // a newer request replaced this one

      const { data, count, error: queryError } = result;

      if (queryError) {
        setError(queryError.message);
        setProjects([]);
        setTotal(0);
      } else {
        const lastPage = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setError('');
        setProjects(data ?? []);
        setTotal(count ?? 0);
      }
      setLoading(false);
    });
  }, [page, term, searchType, category, sort, projectType, range, rangeStart, rangeEnd]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const filtering = term !== '' || category !== 'all';

  return (
    <main className="home-page">
        <section className="project-list-section">
          {toggled && <div className="filter-search-main">
            <div className="filter-search ">
              <span className='title'>Search & Filter</span>
              <input
                type="search"
                placeholder={"Search query"}
                aria-label="Search programs"
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              <div><span className='material-symbols-outlined'><span className="material-symbols-outlined">subdirectory_arrow_right</span></span>Attribute</div>
              <select
                aria-label="Search type"
                value={searchType}
                onChange={event => {
                  setSearchType(event.target.value);
                  setPage(1);
                }}
              >
                <option value="project">Title</option>
                <option value="author">Author</option>
                <option value="tag">Tag</option>
              </select>
              <div><span className='material-symbols-outlined'>category</span>Category</div>
              <select
                aria-label="Filter category"
                value={category}
                onChange={event => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Programs</option>
                <option value="regular">Non-Contest</option>
                <option value="contests">Contests</option>
              </select>
              <div><span className='material-symbols-outlined'>description</span>Type</div>
              <select
                aria-label="Filter type"
                value={projectType}
                onChange={event => {
                  setProjectType(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All</option>
                <option value="pjs">ProcessingJS</option>
                <option value="p5js">p5.js</option>
                <option value="html">HTML</option>
                <option value="glsl">GLSL</option>
              </select>
              <div><span className='material-symbols-outlined'>sort</span>Sort</div>
              <select
                aria-label="Sort programs"
                value={sort}
                onChange={event => {
                  setSort(event.target.value);
                  setPage(1);
                }}
              >
                <option value="hot">Hot</option>
                <option value="recent">Recent</option>
                <option value="votes">Votes</option>
                <option value="oldest">Oldest</option>
                <option value="title">A–Z</option>
              </select>
              <div><span className='material-symbols-outlined'>date_range</span>Range</div>
              <select
                aria-label="Range"
                value={range}
                onChange={event => {
                  setRange(event.target.value);
                  setRangeStart('');
                  setRangeEnd('');
                  setPage(1);
                }}
              >
                <option value="none">None</option>
                <option value="date">Date</option>
                <option value="age">Age</option>
                <option value="votes">Votes</option>
                <option value="length">Length</option>
              </select>
                {range === 'date' && <DateRange rangeStart={rangeStart} rangeEnd={rangeEnd} />}
                {range === 'age' && <AgeRange rangeStart={rangeStart} rangeEnd={rangeEnd} />}
                {range === 'votes' && <VotesRange rangeStart={rangeStart} rangeEnd={rangeEnd} />}
            </div>
          </div>}
          <div>
          <div className="section-heading">
            <h1>Programs</h1>
            <div className="project-controls">
              <SearchOpener isToggled={toggled} setToggled={setToggled} />
              <div className="home-page-main-tabs" role="tablist" aria-label="Project sort">
              {sortTabs.map(tab => (
                <button
                  className={`home-page-main-tab${sort === tab.id ? ' is-active' : ''}`}
                  id={`home-page-tab-${tab.id}`}
                  key={tab.id}
                  onClick={() => {
                    setSort(tab.id);
                    setPage(1);
                  }}
                  role="tab"
                  aria-selected={sort === tab.id}
                  aria-controls="home-page-tab-content"
                >
                  {tab.label}
                </button>
              ))}
            </div>
              {/* <input
                type="search"
                placeholder={"Search " + searchType + "s"}
                aria-label="Search programs"
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              <select
                aria-label="Search type"
                value={searchType}
                onChange={event => {
                  setSearchType(event.target.value);
                  setPage(1);
                }}
              >
                <option value="project">Project</option>
                <option value="author">Author</option>
                <option value="tag">Tag</option>
              </select>
              <select
                aria-label="Filter category"
                value={category}
                onChange={event => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Programs</option>
                <option value="regular">Non-Contest</option>
                <option value="contests">Contests</option>
              </select>
              <select
                aria-label="Sort programs"
                value={sort}
                onChange={event => {
                  setSort(event.target.value);
                  setPage(1);
                }}
              >
                <option value="hot">Hot</option>
                <option value="recent">Recent</option>
                <option value="votes">Votes</option>
                <option value="oldest">Oldest</option>
                <option value="title">A–Z</option>
              </select> */}
            </div>

          </div>
        {loading && <div className="project-grid">{
          (() => {
            const out = []

            for (let i = 0; i < PAGE_SIZE; i++) {
              out.push(<article
                className="project-card" key={i}>
                <div className='project-card-preview loading' aria-label='loading'></div>
                <div className='project-card-details'>
                  <h2 className='loading loading-text'></h2>
                  <div className="project-card-author-row">
                    <span className='project-card-author loading loading-text loading-author'></span>
                    <span className='project-card-votes loading loading-text loading-votes'></span>
                  </div>
                </div>
              </article>)
            }
            return out
          })()}</div>}
          {error && <p className="state-message state-error" role="alert">{error}</p>}
          {!loading && !error && projects.length === 0 && (
            <p className="state-message">{filtering ? 'No matching programs.' : 'No programs.'}</p>
          )}


          <div className="project-grid">
            {projects.map(project => {
              const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles;
              const username = profile?.username || 'Member';

              return (
                <article className="project-card" key={project.id}>
                  {project.tags && project.tags.toLowerCase() !== 'other' && (
                    <span className="project-card-tag" title={project.tags}>
                      {project.tags.toUpperCase()}
                    </span>
                  )}
                  <Link
                    className="project-card-preview"
                    to={`/project/${project.id}`}
                    aria-label={project.title}
                  >
                    {project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
                  </Link>
                  <div className="project-card-details">
                    <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                    <div className="project-card-author-row">
                      {profile?.id
                        ? <Link className="project-card-author" to={`/profile/${profile.id}`}>
                            {username}
                            <RoleBadges roles={profile.project_moderators} />
                          </Link>
                        : <span className="project-card-author">{username}</span>}
                      <span className="project-card-votes" title={`${project.vote_count ?? 0} ${(project.vote_count ?? 0) === 1 ? 'vote' : 'votes'}`}>
                        {project.vote_count ?? 0} {(project.vote_count ?? 0) === 1 ? 'Vote' : 'Votes'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {!loading && !error && total > 0 && (
            <nav className="project-pagination" aria-label="Project pages">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setPage(current => Math.max(1, current - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </button>
              <span>Page {currentPage} of {totalPages}</span>
              <button
                className="button-secondary"
                type="button"
                onClick={() => setPage(current => Math.min(totalPages, current + 1))}
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </nav>
          )}
          </div>
        </section>
    </main>
  );
}
