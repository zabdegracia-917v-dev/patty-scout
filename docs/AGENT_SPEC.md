# AGENT_SPEC — Scout

**Purpose.** Find upcoming events where the growth team can meet the clients it wants, and
put them in front of the team with a clear case for or against the spend.

| Ability               | Function                                                              | Tool                                                                                 | Status                                                                       |
| --------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Know what to look for | Read the input sheet                                                  | `get_input_sheet`                                                                    | Real (Postgres)                                                              |
| Learn from the team   | Past relevance by event type and industry                             | `get_past_relevance`                                                                 | Real                                                                         |
| Plan the search (A1)  | Save 4–8 keyword searches with reasons                                | `save_keyword_searches`                                                              | Real                                                                         |
| Find events (A2)      | Search Google Events (incl. Eventbrite, LinkedIn events via Google)   | `find_upcoming_events` → `resolveEventSearch()`                                      | Real with `SERPAPI_API_KEY` or `SEARCHAPI_API_KEY`; labelled samples without |
| Track events (A3)     | Append to the tracker with score, why and spend case; skip duplicates | `add_events_to_tracker`                                                              | Real                                                                         |
| Report (A4)           | Searches, found, added, duplicates, failures, date                    | run row + reply                                                                      | Real                                                                         |
| Follow the playbook   | Rules the growth lead approved                                        | `get_playbook`                                                                       | Real                                                                         |
| Learn (L1)            | Compare scores with ratings and picks; propose rule changes           | `get_run_for_review`, `save_playbook_proposal`                                       | Real (unverified live: AgentBase credit)                                     |
| Who's there           | Find an event's published speakers, sponsors, exhibitors; mark fit    | `get_event_for_lookup`, `search_web_for_event`, `read_event_page`, `save_whos_there` | Real (unverified live: AgentBase credit); keyword fallback live              |

Rules: event details come only from search results; never edit or remove tracker rows;
never decide attendance. Every write takes the run id the web app created and stops once
that run is over.
