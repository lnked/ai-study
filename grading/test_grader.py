from contextlib import closing
import http.client
import json
import threading
import unittest
from unittest.mock import patch

import grader as app

INPUT = {"taskId": "task-01-3", "alternative": False, "answer": "Покажи график работы на главной."}
INPUT["version"] = app.version(app.TASKS[INPUT["taskId"]], False)
GOOD = {"score": 80, "strengths": ["Понятна цель"], "errors": [], "hints": []}


class Tests(unittest.TestCase):
    def setUp(self):
        self.service = app.Grader("fake", ":memory:")
        self.addCleanup(self.service.db.close)

    def test_contract(self):
        self.assertTrue(app.result(json.dumps(GOOD))["passed"])
        weak = dict(GOOD, score=79, errors=["Нет проверки"], hints=["Добавьте шаг"])
        self.assertFalse(app.result(json.dumps(weak))["passed"])
        for d in [dict(GOOD, score=101), dict(GOOD, score=True), dict(GOOD, errors=["Нет"]),
                  dict(GOOD, strengths=[""]), dict(GOOD, score=79), dict(GOOD, hints=["x"]*6)]:
            with self.assertRaises(ValueError):
                app.result(json.dumps(d))

    def test_course(self):
        self.assertEqual(len(app.TASKS), 30)
        for task in app.TASKS.values():
            data = dict(INPUT, taskId=task["id"], answer=task["example"], version=app.version(task, False))
            question = app.assignment(data)
            self.assertEqual(question["starter"], task["starter"])
            self.assertEqual(question["instruction"], task["instruction"])
            if "alternative" in task:
                alt = app.assignment(dict(data, alternative=True, version=app.version(task, True)))
                self.assertEqual(alt["instruction"], task["alternative"]["instruction"])
                self.assertFalse(alt["lesson"])
                self.assertNotIn("reference", alt)
        self.assertEqual(app.assignment(INPUT)["reference"], app.TASKS["task-01-3"]["example"])
        template = app.TASKS["task-15-3"]
        self.assertNotIn("reference", app.assignment(dict(
            INPUT, taskId=template["id"], version=app.version(template, False))))

    @patch("grader.groq")
    def test_mixed_release(self, api):
        for index in (0, 2, 3, 4):
            changed = json.loads(INPUT["version"])
            changed[index] = "другая редакция"
            with self.assertRaises(app.Refusal) as caught:
                self.service.check(dict(INPUT, version=json.dumps(
                    changed, ensure_ascii=False, separators=(",", ":"))), "ip")
            self.assertEqual(caught.exception.status, 409)
        api.assert_not_called()
        self.assertEqual(self.service.db.execute("SELECT count(*) FROM calls").fetchone()[0], 0)

    @patch("grader.groq")
    def test_filter(self, api):
        for change in [dict(answer=x) for x in ("", "   ", "ываываыва", "оо оо оо", "Я "*1501,
                                                "Это gsk_abcdefghijklmnop")] + [
                dict(taskId="task-01-1"), dict(taskId="task-01-2", answer="Сделай красиво.", version=app.version(app.TASKS["task-01-2"], False)),
                dict(taskId="task-01-2", alternative=True), dict(alternative=1), dict(score=100)]:
            with self.assertRaises(app.Refusal):
                self.service.check({**INPUT, **change}, "ip")
        self.service.key = ""
        with self.assertRaises(app.Refusal) as e:
            self.service.check(INPUT, "ip")
        self.assertEqual(e.exception.status, 503)
        api.assert_not_called()

    @patch("grader.groq")
    def test_fallback_and_rate(self, api):
        api.side_effect = [app.Refusal(429, "x"), GOOD, GOOD, GOOD]
        for _ in range(3):
            self.assertEqual(self.service.check(INPUT, "ip"), GOOD)
        with self.assertRaises(app.Refusal) as e:
            self.service.check(INPUT, "ip")
        self.assertEqual(e.exception.status, 429)
        self.assertEqual([c.args[0] for c in api.call_args_list], [app.MODELS[0]] + [app.MODELS[1]]*3)

    @patch("grader.time.time", return_value=100000)
    def test_windows(self, now):
        for i in range(95):
            now.return_value += 61
            self.assertTrue(self.service.reserve(str(i), "one"))
        self.assertFalse(self.service.reserve("new", "one"))
        now.return_value += 86400
        self.assertTrue(self.service.reserve("new", "one"))

    @patch("grader.http.client.HTTPSConnection")
    def test_provider(self, connect):
        response = connect.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = json.dumps({"choices": [{"finish_reason": "stop",
            "message": {"content": json.dumps(GOOD)}}]})
        self.assertTrue(self.service.check(INPUT, "ip")["passed"])
        payload = json.loads(connect.return_value.request.call_args.args[2])
        self.assertEqual(payload["model"], app.MODELS[0])
        fmt = payload["response_format"]
        self.assertEqual(fmt["type"], "json_schema")
        self.assertIs(fmt["json_schema"]["strict"], True)
        schema = fmt["json_schema"]["schema"]
        self.assertFalse(schema["additionalProperties"])
        self.assertEqual(set(schema["required"]), set(GOOD))
        self.assertEqual(set(schema["properties"]), set(GOOD))
        self.assertEqual(json.loads(payload["messages"][1]["content"]), app.assignment(INPUT))
        response.read.return_value = "bad"
        with self.assertRaises(app.Refusal) as e:
            self.service.check(INPUT, "ip")
        self.assertEqual(e.exception.status, 502)
        response.status = 401
        with self.assertRaises(app.Refusal) as e:
            self.service.check(INPUT, "other")
        self.assertEqual(e.exception.status, 503)
        self.assertEqual(connect.call_count, 4)

    @patch("grader.groq", return_value=dict(GOOD, passed=True))
    def test_http(self, api):
        origin = "https://study-int.ru"
        with app.ThreadingHTTPServer(("127.0.0.1", 0), app.Handler) as server:
            server.production, server.origins, server.grader = True, {origin}, self.service
            thread = threading.Thread(target=server.serve_forever, args=(0.02,))
            thread.start()
            try:
                for status, site, data in [(403, "https://example.com", INPUT), (400, origin, {}),
                                            (409, origin, dict(INPUT, version="old")),
                                            (422, origin, dict(INPUT, answer="ываываыва")),
                                            (200, origin, INPUT)]:
                    with closing(http.client.HTTPConnection(*server.server_address, timeout=2)) as conn:
                        conn.request("POST", "/api/grade", json.dumps(data),
                                     {"Origin": site, "Content-Type": "application/json"})
                        reply = conn.getresponse()
                        self.assertEqual(reply.status, status)
                        self.assertEqual(reply.getheader("Cache-Control"), "no-store")
                        self.assertEqual(json.loads(reply.read()).get("passed"), True if status == 200 else None)
                api.assert_called_once()
            finally:
                server.shutdown()
                thread.join()


def coach_request(lesson, index, mode):
    step = lesson["steps"][index]
    context = [lesson["title"], lesson["goal"], step["title"], step["text"]]
    return dict(kind="coach", lessonId=lesson["id"], step=index, mode=mode,
                answer=INPUT["answer"] if mode == "review" else "",
                version=json.dumps(context, ensure_ascii=False, separators=(",", ":")))


def trainer_request(index):
    brief = app.TRAINING["tasks"][index]["brief"]
    criteria = [[c["label"], c["max"], c["check"]] for c in app.TRAINING["criteria"]]
    return dict(kind="trainer", task=index, answer="Напиши короткое сообщение клиентам.",
                version=json.dumps([brief, criteria], ensure_ascii=False, separators=(",", ":")))


class CoachTests(unittest.TestCase):
    def setUp(self):
        self.service = app.Grader("fake", ":memory:")
        self.addCleanup(self.service.db.close)
        self.coach = coach_request(app.LESSONS["lesson-01"], 0, "simple")
        self.trainer = trainer_request(0)

    def test_steps_and_tasks(self):
        for lesson in app.LESSONS.values():
            for i, step in enumerate(lesson["steps"]):
                for mode in app.MODES:
                    question = app.coaching(coach_request(lesson, i, mode))
                    self.assertEqual(question["lesson"][-1], step["text"])
                    self.assertEqual("answer" in question, mode == "review")
                    self.assertNotIn("tasks", question)
        for i, task in enumerate(app.TRAINING["tasks"]):
            self.assertEqual(app.coaching(trainer_request(i))["brief"], task["brief"])
        self.assertEqual(len(app.TRAINING["criteria"]), 6)
        self.assertEqual(sum(c["max"] for c in app.TRAINING["criteria"]), 100)

    @patch("grader.groq")
    def test_reject_before_reserving(self, provider):
        for data in [dict(self.coach, **changes) for changes in [
                dict(mode="unknown"), dict(step=True), dict(step=-1), dict(lessonId="missing"),
                dict(answer="не отправлять"), dict(mode="review"), dict(version="old")]] + [
                dict(self.trainer, **changes) for changes in [
                dict(answer="Это gsk_abcdefghijklmnop"), dict(answer=" "), dict(task=-1),
                dict(task=True), dict(version="old"), dict(score=100), dict(kind="bogus")]]:
            with self.assertRaises(app.Refusal):
                self.service.check(data, "ip")
        self.assertEqual(self.service.db.execute("SELECT count(*) FROM calls").fetchone()[0], 0)
        self.service.key = ""
        with self.assertRaises(app.Refusal) as caught:
            self.service.check(self.trainer, "ip")
        self.assertEqual(caught.exception.status, 503)
        provider.assert_not_called()

    @patch("grader.http.client.HTTPSConnection")
    def test_provider_and_shared_limit(self, connect):
        response = connect.return_value.getresponse.return_value
        response.status = 200
        points = [c["max"] for c in app.TRAINING["criteria"]]
        feedback = {"reply": "Уточните адрес."}
        full = dict(feedback, **{f"points{i}": n for i, n in enumerate(points, 1)})
        for data, raw, expected in [(self.coach, feedback, feedback),
                                    (self.trainer, full, dict(feedback, points=points))]:
            message = {"content": json.dumps(raw)}
            response.read.return_value = json.dumps({"choices": [{"finish_reason": "stop", "message": message}]})
            self.assertEqual(self.service.check(data, "ip"), expected)
            payload = json.loads(connect.return_value.request.call_args.args[2])
            self.assertEqual(set(payload["response_format"]["json_schema"]["schema"]["required"]), set(raw))
        for invalid in [dict(full, points1=True), dict(full, points2=16), dict(full, points3=-1),
                        dict(full, reply=" "), dict(full, passed=True), feedback]:
            with self.assertRaises(ValueError):
                app.coach_result("trainer", json.dumps(invalid))
        message["refusal"] = "denied"
        response.read.return_value = json.dumps({"choices": [{"finish_reason": "stop", "message": message}]})
        with self.assertRaises(app.Refusal) as caught:
            self.service.check(self.trainer, "ip")
        self.assertEqual(caught.exception.status, 502)
        with self.assertRaises(app.Refusal) as caught:
            self.service.check(INPUT, "ip")
        self.assertEqual(caught.exception.status, 429)
