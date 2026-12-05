"""A small in-memory stand-in for the parts of the Meilisearch HTTP API the backend uses.

Its matching is only "close enough" (each query word must be within one typo of a word in a
searchable field) so tests can check the plumbing; real typo tolerance is tested against a real
Meilisearch in test_search_meilisearch.py.
"""
import json
import re

import httpx

from app.services.search import MeiliSearch, SEARCHABLE

WORD = re.compile(r"\w+")


def within_one_typo(a: str, b: str) -> bool:
    if a == b or (len(a) >= 3 and b.startswith(a)):
        return True
    if abs(len(a) - len(b)) > 1 or len(a) < 5:
        return False
    if len(a) == len(b):
        diff = [i for i in range(len(a)) if a[i] != b[i]]
        return len(diff) == 1 or (len(diff) == 2 and a[diff[0]] == b[diff[1]] and a[diff[1]] == b[diff[0]])
    short, long_ = sorted((a, b), key=len)
    return any(long_[:i] + long_[i + 1:] == short for i in range(len(long_)))


class FakeMeili:
    def __init__(self):
        self.indexes: dict[str, dict[int, dict]] = {}
        self.settings: dict[str, dict] = {}
        self.tasks = 0
        self.down = False
        self.searches = 0

    def client(self) -> MeiliSearch:
        return MeiliSearch("http://meili.test", "test-key", "opportunities", transport=httpx.MockTransport(self.handle))

    def docs(self, index: str = "opportunities") -> dict[int, dict]:
        return self.indexes.get(index, {})

    def _task(self):
        self.tasks += 1
        return httpx.Response(202, json={"taskUid": self.tasks})

    def handle(self, request: httpx.Request) -> httpx.Response:
        if self.down:
            raise httpx.ConnectError("fake Meilisearch is down", request=request)
        assert request.headers["Authorization"] == "Bearer test-key"
        path, method = request.url.path, request.method
        body = json.loads(request.content) if request.content else None

        if path == "/health":
            return httpx.Response(200, json={"status": "available"})
        if m := re.fullmatch(r"/tasks/(\d+)", path):
            return httpx.Response(200, json={"taskUid": int(m[1]), "status": "succeeded"})
        if path == "/indexes" and method == "POST":
            self.indexes.setdefault(body["uid"], {})
            return self._task()
        if path == "/swap-indexes":
            a, b = body[0]["indexes"]
            self.indexes[a], self.indexes[b] = self.indexes[b], self.indexes[a]
            self.settings[a], self.settings[b] = self.settings.get(b, {}), self.settings.get(a, {})
            return self._task()
        m = re.fullmatch(r"/indexes/([^/]+)(/.*)?", path)
        uid, rest = m[1], m[2] or ""
        if rest == "" and method == "GET":
            return httpx.Response(200, json={"uid": uid}) if uid in self.indexes else httpx.Response(404, json={})
        if rest == "" and method == "DELETE":
            self.indexes.pop(uid, None)
            return self._task()
        if rest == "/settings":
            self.settings[uid] = body
            return self._task()
        if rest == "/stats":
            return httpx.Response(200, json={"numberOfDocuments": len(self.docs(uid))}) if uid in self.indexes \
                else httpx.Response(404, json={})
        if rest == "/documents":
            index = self.indexes.setdefault(uid, {})
            for doc in body:
                index[doc["id"]] = doc
            return self._task()
        if rest == "/documents/delete-batch":
            for i in body:
                self.indexes.get(uid, {}).pop(i, None)
            return self._task()
        if rest == "/search":
            self.searches += 1
            return httpx.Response(200, json={"hits": [{"id": i} for i in self._search(uid, body["q"])][: body["limit"]]})
        raise AssertionError(f"FakeMeili does not handle {method} {path}")

    def _search(self, uid: str, q: str) -> list[int]:
        words = WORD.findall(q.lower())
        ranked = []
        for doc in self.docs(uid).values():
            fields = [WORD.findall(str(doc.get(f) or "").lower()) for f in SEARCHABLE]
            best = []
            for w in words:
                hits = [n for n, field in enumerate(fields) if any(within_one_typo(w, x) for x in field)]
                if not hits:
                    break
                best.append(min(hits))
            else:
                if words:
                    ranked.append((sum(best), doc["id"]))
        return [i for _, i in sorted(ranked)]  # a match in an earlier field ranks higher
