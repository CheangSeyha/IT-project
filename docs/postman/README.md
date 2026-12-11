# API test collection (Postman)

Automated tests for **sign-in, roles and CRUD** on the OpportunityHub API: 75 requests, each with its own tests.

| File | What it is |
|---|---|
| `OpportunityHub.postman_collection.json` | The requests and their tests |
| `OpportunityHub-Local.postman_environment.json` | Settings for a backend running on your machine |

## What it covers

| Folder | Checks |
|---|---|
| 00 Health | The API is up |
| 01 Sign-in | Sign in as each role (admin, teacher, staff, student); wrong password, unknown email, missing or invalid token; sign-up, duplicate email, weak password, bad email; sign-up can never grant admin; update own profile |
| 02 Roles & permissions | Teacher request → admin approval flow; every protected area returns **401** when signed out and **403** for the wrong role (users, posting, analytics, curated lists, scraper sources) |
| 03 CRUD: Opportunities | List, filter, counts, create, read, update, delete; validation errors (422); only the owner or an admin can edit or delete; only an admin can change verification |
| 04 CRUD: Users (admin) | Create, search, change role, delete; duplicate email, unknown role, missing user, admin cannot delete themself |
| 05 CRUD: Application tracker | A student tracks, lists, updates and deletes an application; other users cannot touch it |
| 99 Cleanup | Deletes the accounts the run created |

## Before you run it

1. Start the backend: `cd backend` then `uvicorn app.main:app --reload --port 8000`
2. The database must have the seeded development accounts. A new database gets them automatically when the backend starts:

   | Role | Email | Password |
   |---|---|---|
   | admin | admin@opphub.kh | password123 |
   | teacher | teacher@opphub.kh | password123 |
   | staff | staff@opphub.kh | password123 |
   | student | student@opphub.kh | password123 |

> The run creates a test listing, test users and a tracker entry, then deletes them. It is still best to run it against a local or test database, not production.

## Run it in Postman

1. **Import**: in Postman, click **Import** and drop both JSON files in.
2. Pick the **OpportunityHub - Local** environment (top right).
3. Right-click the collection → **Run collection** → **Run**. Keep the folder order: later requests use the tokens and ids that earlier ones save.

To run one request on its own, run **01 Sign-in** first so the tokens are set.

**Backend on another address?** Change `host` in the environment (for example `http://localhost:8010`).

## Run it from the command line

```bash
npm install -g newman
newman run docs/postman/OpportunityHub.postman_collection.json \
  -e docs/postman/OpportunityHub-Local.postman_environment.json
```

## Sharing with the team

The files live in the repo, so everyone gets the same version with `git pull`. If you also use a Postman team workspace, import the files there. When you change the collection in Postman, **Export** it (Collection v2.1) over `OpportunityHub.postman_collection.json` and commit it, so the repo stays the source of truth.

## Adding a test

Copy a similar request, change the URL and body, and edit its **Tests** tab. Save new ids with `pm.collectionVariables.set("name", value)` and use them as `{{name}}`. If the request creates data, add a delete step to **99 Cleanup**.
