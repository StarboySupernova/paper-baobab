import React, { useState, useEffect } from "react";
import { ResourceCard, Icon } from "./UI";
import { filterResources } from "../../../shared/review.mjs";
const fields = [
  ["board", "Exam board"],
  ["qualification", "Qualification"],
  ["subject", "Subject"],
  ["syllabus", "Syllabus version"],
  ["year", "Year"],
  ["session", "Session"],
  ["component", "Paper / component"],
  ["kind", "Resource type"],
  ["topic", "Topic"],
];
const EMPTY_FILTERS = Object.freeze({});
export default function Browser({
  resources,
  topics,
  demo,
  initial = EMPTY_FILTERS,
}) {
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setFilters({ ...initial, ...Object.fromEntries(params) });
      setPage(1);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [initial]);
  function update(key, value) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    setPage(1);
    const query = new URLSearchParams(
      Object.entries(next).filter(([, v]) => v),
    );
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (query.size ? "?" + query : ""),
    );
  }
  const found = filterResources(resources, filters),
    limit = 8;
  return (
    <div className="browse-layout">
      <aside className="filter-panel">
        <div className="filter-title">
          <h2>
            <Icon name="filter" /> Refine your search
          </h2>
          <button
            className="link-button"
            onClick={() => {
              setFilters(initial);
              setPage(1);
              window.history.replaceState(null, "", window.location.pathname);
            }}
          >
            Reset
          </button>
        </div>
        <div className="filter-fields">
          {fields.map(([key, label], index) => {
            const options =
              key === "topic"
                ? topics.map((t) => [t.slug, t.title])
                : [...new Set(resources.map((r) => r[key]).filter(Boolean))]
                    .sort()
                    .map((v) => [v, v]);
            return (
              <label
                key={key}
                className={index > 2 && !advanced ? "advanced-filter" : ""}
              >
                {label}
                <select
                  value={filters[key] || ""}
                  onChange={(e) => update(key, e.target.value)}
                >
                  <option value="">All {label.toLowerCase()}</option>
                  {options.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        <button
          className="link-button more-filters"
          onClick={() => setAdvanced(!advanced)}
          aria-expanded={advanced}
        >
          {advanced
            ? "Fewer filters"
            : "More filters · syllabus, year, session & topic"}
        </button>
        <div className="filter-help">
          <Icon name="book" />
          <p>Every resource is free to read and download.</p>
        </div>
      </aside>
      <div className="browse-results">
        <label className="search-input">
          <Icon name="search" />
          <input
            aria-label="Search the resource collection"
            placeholder="Try algebra, calculus or a paper title…"
            type="search"
            value={filters.q || ""}
            onChange={(e) => update("q", e.target.value)}
          />
        </label>
        <div className="results-summary" aria-live="polite">
          <span>
            {found.length} {found.length === 1 ? "resource" : "resources"}
            {filters.q ? " matching “" + filters.q + "”" : ""}
          </span>
          {demo && <span>Review collection · drafts</span>}
        </div>
        <div className="resource-list">
          {found.slice((page - 1) * limit, page * limit).map((r) => (
            <ResourceCard key={r.slug} resource={r} demo={demo} />
          ))}
        </div>
        {!found.length && (
          <div className="empty-state">
            <Icon name="search" size={35} />
            <h2>A little room to grow.</h2>
            <p>
              No resources match these filters yet. Try a broader search or
              visit the official source directory.
            </p>
            <a href="/sources/" className="button">
              Official sources
            </a>
          </div>
        )}
        {found.length > limit && (
          <nav className="pagination" aria-label="Resource pages">
            <button onClick={() => setPage(page - 1)} disabled={page === 1}>
              Previous
            </button>
            <span>
              Page {page} of {Math.ceil(found.length / limit)}
            </span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={page * limit >= found.length}
            >
              Next
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
