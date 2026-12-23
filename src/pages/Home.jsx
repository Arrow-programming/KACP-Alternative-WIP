/**
 * Home page: project browsing and search.
 * @module pages/Home
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import RoleBadges from '../components/RoleBadges';
import { contentRequest } from '../lib/content-api';

const PAGE_SIZE = 12;

const sortTabs = [
  {id: "hot", label: "Hot"},
  {id: "recent", label: "Recent"},
  {id: "votes", label: "Popular"}
]

/**
 * @param {Object} filters Page, search, category, sort and range.
 * @param {AbortSignal} signal
 * @returns {Promise<Object>} `data`, `count` and `error`; it does not reject.
 * @function fetchProjectsPage
 * @memberof module:pages/Home~
 */
function fetchProjectsPage({ page, term, searchType, category, sort, range, rangeStart, rangeEnd }, signal) {
  const query = new URLSearchParams({ page, term, searchType, category, sort, range, rangeStart, rangeEnd });
  return contentRequest(`/api/v2/discovery/projects?${query}`, { signal })
    .then(({ items, total }) => ({ data: items, count: total, error: null }))
    .catch(error => ({ data: null, count: 0, error }));
}
/**
 * Date range filter.
 * @param {Object} props
 * @function DateRange
 * @memberof module:pages/Home~
 */
function DateRange({ rangeStart, rangeEnd, onStartChange, onEndChange }) {
  return (
    <>
      <label className="range-control">
        <span>From</span>
        <input
          className="range-element"
          type="date"
          value={rangeStart}
          max={rangeEnd}
          aria-label="Start date"
          onChange={event => onStartChange(event.target.value)}
        />
      </label>
      <label className="range-control">
        <span>To</span>
        <input
          className="range-element"
          type="date"
          value={rangeEnd}
          min={rangeStart}
          aria-label="End date"
          onChange={event => onEndChange(event.target.value)}
        />
      </label>
    </>
  );
}

/**
 * Age filter.
 * @param {Object} props
 * @function AgeRange
 * @memberof module:pages/Home~
 */
function AgeRange({ rangeStart, onChange }) {
  return (
    <select
      className="range-element"
      aria-label="Filter for age"
      value={rangeStart}
      onChange={event => onChange(event.target.value)}
    >
      <option value="minute">Last Minute</option>
      <option value="hour">Last Hour</option>
      <option value="day">Last Day</option>
      <option value="week">Last Week</option>
      <option value="month">Last Month</option>
      <option value="year">Last Year</option>
    </select>
  );
}

/**
 * Vote count filter.
 * @param {Object} props
 * @function VotesRange
 * @memberof module:pages/Home~
 */
function VotesRange({ rangeStart, rangeEnd, onStartChange, onEndChange }) {
  return (
    <>
      <label className="range-control">
        <span>At least</span>
        <input
          className="range-element"
          type="number"
          placeholder="Any"
          min="0"
          max={rangeEnd}
          aria-label="Minimum votes"
          value={rangeStart}
          onChange={event => onStartChange(event.target.value)}
        />
      </label>
      <label className="range-control">
        <span>No more than</span>
        <input
          className="range-element"
          type="number"
          placeholder="Any"
          min={rangeStart}
          max="1000000"
          aria-label="Maximum votes"
          value={rangeEnd}
          onChange={event => onEndChange(event.target.value)}
        />
      </label>
    </>
  );
}

/**
 * Project list with search, filters and loading more on scroll.
 * @function Home
 * @memberof module:pages/Home~
 */
export default function Home() {
  const [results, setResults] = useState(null);
  const [sort, setSort] = useState('hot');
  const [request, setRequest] = useState(null);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState(''); // search text after a short typing pause
  const [searchType, setSearchType] = useState('project');
  const [category, setCategory] = useState('all');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [range, setRange] = useState('none');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const latestRequest = useRef(0);
  const loadMoreRef = useRef(null);
  const filterKey = JSON.stringify([term, searchType, category, sort, range, rangeStart, rangeEnd]);
  const page = request?.filterKey === filterKey ? request.page : 1;
  const attempt = request?.filterKey === filterKey ? request.attempt : 0;
  const requestKey = JSON.stringify([filterKey, page, attempt]);
  const projects = results?.filterKey === filterKey ? results.projects : [];
  const total = results?.filterKey === filterKey ? results.total : 0;
  const loading = results?.requestKey !== requestKey;
  const error = !loading ? results.error : '';
  const hasMore = results?.filterKey === filterKey && results.hasMore;

  // Wait for a pause in typing so we don't query on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setRequest(null);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const requestId = ++latestRequest.current;
    const controller = new AbortController();
    const filters = { page, term, searchType, category, sort, range, rangeStart, rangeEnd };

    fetchProjectsPage(filters, controller.signal).then(result => {
      if (requestId !== latestRequest.current) return; // a newer request replaced this one

      const { data, count, error: queryError } = result;

      setResults(previous => {
        const existing = previous?.filterKey === filterKey ? previous.projects : [];
        const items = data ?? [];
        const seen = new Set(existing.map(project => project.id));
        return {
          filterKey,
          requestKey,
          projects: queryError ? existing : page === 1 ? items : [
            ...existing, ...items.filter(project => !seen.has(project.id)),
          ],
          total: queryError ? (previous?.filterKey === filterKey ? previous.total : 0) : count ?? 0,
          error: queryError ? queryError.message : '',
          hasMore: !queryError && items.length > 0 && page * PAGE_SIZE < (count ?? 0),
        };
      });
    });

    return () => {
      latestRequest.current++;
      controller.abort();
    };
  }, [page, term, searchType, category, sort, range, rangeStart, rangeEnd, filterKey, requestKey]);

  useEffect(() => {
    if (loading || error || !hasMore || !loadMoreRef.current || !('IntersectionObserver' in window)) return;

    const preloadDistance = Math.max(800, window.innerHeight);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setRequest({ filterKey, page: page + 1, attempt: 0 });
    }, { rootMargin: `0px 0px ${preloadDistance}px 0px` });
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [loading, error, hasMore, filterKey, page]);
  const filtering = term !== '' || category !== 'all' || range !== 'none';
  const activeSortTab = sortTabs.findIndex(tab => tab.id === sort);

  return (
    <main className="home-page">
        <section className="project-list-section">
          <div className="program-discovery">
            <div className="program-discovery-heading">
              <h1>Programs</h1>
            </div>
            <div className="program-search-panel">
              <div className="program-search-row">
                <div className="program-search-input">
                  <span className="material-symbols-outlined" aria-hidden="true">search</span>
                  <input
                    id="program-search"
                    type="search"
                    placeholder={
                      searchType === 'author'
                        ? 'Search by author'
                        : searchType === 'tag'
                          ? 'Search by tag'
                          : 'Search by title'
                    }
                    aria-label="Search programs"
                    value={search}
                    onChange={event => {
                      setSearch(event.target.value);
                    }}
                  />
                </div>
                <label className="program-search-scope">
                  <span className="sr-only">Search by</span>
                  <select
                    aria-label="Search type"
                    value={searchType}
                    onChange={event => {
                      setSearchType(event.target.value);
                      setRequest(null);
                    }}
                  >
                    <option value="project">Title</option>
                    <option value="author">Author</option>
                    <option value="tag">Tag</option>
                  </select>
                  </label>
                <button
                  className={`advanced-filter-toggle${advancedOpen ? ' is-open' : ''}`}
                  type="button"
                  aria-expanded={advancedOpen}
                  aria-controls="advanced-program-filters"
                  onClick={() => setAdvancedOpen(open => !open)}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">tune</span>
                  Advanced filters
                  <span className="material-symbols-outlined advanced-filter-chevron" aria-hidden="true">
                    expand_more
                  </span>
                </button>
              </div>
                <div
                  className="advanced-filter-grid"
                  id="advanced-program-filters"
                  hidden={!advancedOpen}
                >
                  <label className="program-filter-field">
                    <span>Category</span>
                    <select
                      aria-label="Filter category"
                      value={category}
                      onChange={event => {
                        setCategory(event.target.value);
                        setRequest(null);
                      }}
                    >
                      <option value="all">All programs</option>
                      <option value="regular">Non-contest programs</option>
                      <option value="contests">Contest entries</option>
                    </select>
                  </label>
                  <label className="program-filter-field">
                    <span>Sort by</span>
                    <select
                      aria-label="Sort programs"
                      value={sort}
                      onChange={event => {
                        setSort(event.target.value);
                        setRequest(null);
                      }}
                    >
                      <option value="hot">Hot</option>
                      <option value="recent">Recent</option>
                      <option value="votes">Popular</option>
                      <option value="oldest">Oldest</option>
                      <option value="title">Title (A–Z)</option>
                    </select>
                  </label>
                  <label className="program-filter-field">
                    <span>Filter by</span>
                    <select
                      aria-label="Filter results by"
                      value={range}
                      onChange={event => {
                        setRange(event.target.value);
                        setRangeStart(event.target.value === 'age' ? 'week' : '');
                        setRangeEnd('');
                        setRequest(null);
                      }}
                    >
                      <option value="none">No additional filter</option>
                      <option value="date">Date range</option>
                      <option value="age">Created within</option>
                      <option value="votes">Vote count</option>
                    </select>
                  </label>
                  {range === 'date' && (
                    <div className="program-filter-field program-range-field">
                      <span>Date range</span>
                      <DateRange
                        rangeStart={rangeStart}
                        rangeEnd={rangeEnd}
                        onStartChange={value => {
                          setRangeStart(value);
                          setRequest(null);
                        }}
                        onEndChange={value => {
                          setRangeEnd(value);
                          setRequest(null);
                        }}
                      />
                    </div>
                  )}
                  {range === 'age' && (
                    <label className="program-filter-field">
                      <span>Created within</span>
                      <AgeRange
                        rangeStart={rangeStart}
                        onChange={value => {
                          setRangeStart(value);
                          setRequest(null);
                        }}
                      />
                    </label>
                  )}
                  {range === 'votes' && (
                    <div className="program-filter-field program-range-field">
                      <span>Vote count</span>
                      <VotesRange
                        rangeStart={rangeStart}
                        rangeEnd={rangeEnd}
                        onStartChange={value => {
                          setRangeStart(value);
                          setRequest(null);
                        }}
                        onEndChange={value => {
                          setRangeEnd(value);
                          setRequest(null);
                        }}
                      />
                    </div>
                  )}
                </div>
            </div>
          </div>
          <div id="home-page-tab-content">
          <div className="section-heading">
            <div className="program-results-heading">
              <h2>Browse programs</h2>
              {(!loading || projects.length > 0) && !error && <span>{total.toLocaleString()} {total === 1 ? 'program' : 'programs'}</span>}
            </div>
            <div className="project-controls">
              <div
                className="home-page-main-tabs"
                data-active-index={activeSortTab}
                role="tablist"
                aria-label="Project sort"
              >
                {sortTabs.map(tab => (
                  <button
                    className={`home-page-main-tab${sort === tab.id ? ' is-active' : ''}`}
                    id={`home-page-tab-${tab.id}`}
                    key={tab.id}
                    onClick={() => {
                      setSort(tab.id);
                      setRequest(null);
                    }}
                    role="tab"
                    aria-selected={sort === tab.id}
                    aria-controls="home-page-tab-content"
                  >
                    {tab.label}
                  </button>
              ))}
            </div>
            </div>

          </div>
        {loading && projects.length === 0 && <div className="project-grid">{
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

          <div className="project-load-more" ref={loadMoreRef}>
            <span role="status">{loading && projects.length > 0 ? 'Loading more programs…' : ''}</span>
            {!loading && (error || hasMore) && (
              <button
                className="button-secondary"
                type="button"
                disabled={loading}
                onClick={() => setRequest({
                  filterKey,
                  page: error ? page : page + 1,
                  attempt: error ? attempt + 1 : 0,
                })}
              >
                {error && projects.length === 0 ? 'Retry' : 'Load more'}
              </button>
            )}
          </div>
          </div>
        </section>
    </main>
  );
}
