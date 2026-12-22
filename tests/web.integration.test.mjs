import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));

test("production pages and server-owned authentication", async (t) => {
  let authUnavailable = false;
  let invalidAuthResponse = false;
  let missingRefreshCookie = false;
  let identityInvalidCredentials = false;
  let lastRegistration;
  let mentorRequest;
  let orderRequest;
  let learningRequest;
  let reviewRequest;
  let adminRequest;
  let adminResponseOverride = null;
  const binary = Buffer.from([37,80,68,70,45,0,128,255]);
  let registrationProblem;
  let revoked = false;
  const refreshToken = "fixture+refresh/=";
  const user = {
    id: "test-user",
    email: "mentor@example.test",
    fullName: "Integration Account",
    role: "Mentor",
  };
  const tokenResponse = {
    accessToken: "fixture-access",
    expiresIn: 900,
  };
  const refreshCookie = `refreshToken=${encodeURIComponent(refreshToken)}`;
  const backend = createServer(async (request, response) => {
    if (/^\/api\/v1\/(learning|messaging)\//.test(request.url)) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      learningRequest = {method:request.method, path:request.url, body:Buffer.concat(chunks), headers:request.headers};
      if (request.url.endsWith("/download")) {
        response.writeHead(200, {"Content-Type":"application/pdf","Content-Disposition":"attachment","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox"}).end(binary);
      } else response.writeHead(204).end();
      return;
    }
    let body = "";
    for await (const chunk of request) body += chunk;
    const input = body ? JSON.parse(body) : {};
    response.setHeader("Content-Type", "application/json");
    if (request.url.startsWith("/api/v1/reviews")) {
      reviewRequest = {path:request.url,method:request.method,input,token:request.headers.authorization};
      if (request.method === "PUT" || request.url.endsWith("/reply")) response.writeHead(204).end();
      else response.writeHead(request.method === "POST" ? 201 : 200).end(JSON.stringify(input));
      return;
    }
    if (/^\/api\/v1\/(booking|payments)\//.test(request.url)) {
      orderRequest = {
        path: request.url, method: request.method, input,
        key: request.headers["idempotency-key"],
        authenticated: request.headers.authorization === "Bearer " + tokenResponse.accessToken,
      };
      if (request.method === "POST" && !request.url.endsWith("/create-payment") && !request.url.endsWith("/reschedule")) {
        response.writeHead(204).end();
      } else {
        response.writeHead(200).end(JSON.stringify(input));
      }
      return;
    }
    if (adminResponseOverride && request.url.startsWith("/api/v1/")) {
      const override = adminResponseOverride;
      response.writeHead(override.status, { "Content-Type": "application/problem+json" }).end(JSON.stringify(override.body ?? {}));
      return;
    }
    if (/^\/api\/v1\/identity\/users(?!\/me)/.test(request.url) || request.url.startsWith("/api/v1/recommendations/")) {
      adminRequest = {
        path: request.url,
        method: request.method,
        input,
        authenticated: request.headers.authorization === "Bearer " + tokenResponse.accessToken,
      };
      if (request.method === "PUT") {
        response.writeHead(204).end();
      } else {
        response.writeHead(200).end(JSON.stringify({ ok: true, path: request.url }));
      }
      return;
    }
    if (/^\/api\/v1\/(profiles|catalog|scheduling)\//.test(request.url)) {
      mentorRequest = {
        path: request.url, method: request.method, input,
        version: request.headers["if-match"],
        authenticated: request.headers.authorization === "Bearer " + tokenResponse.accessToken,
      };
      if (
        (request.method === "PUT" && /^\/api\/v1\/profiles\/mentors\/[^/]+\/verification$/.test(request.url)) ||
        (request.method === "PUT" && /^\/api\/v1\/catalog\/(categories|skills)\//.test(request.url)) ||
        request.method === "DELETE"
      ) {
        response.writeHead(204).end();
      } else if (
        request.method === "POST" &&
        /^\/api\/v1\/catalog\/(categories|skills|tags)$/.test(request.url)
      ) {
        response.writeHead(201).end(JSON.stringify({ id: "created-id", ...input }));
      } else {
        response.writeHead(200).end(JSON.stringify(input));
      }
      return;
    }
    if (authUnavailable) {
      response.writeHead(503).end(JSON.stringify({ detail: "Offline" }));
      return;
    }
    if (request.url.endsWith("/auth/login")) {
      if (!["integration-password", "Integration123!"].includes(input.password)) {
        response
          .writeHead(identityInvalidCredentials ? 404 : 401)
          .end(
            JSON.stringify(
              identityInvalidCredentials
                ? { title: "Identity.InvalidCredentials" }
                : {},
            ),
          );
        return;
      }
      if (!missingRefreshCookie)
        response.setHeader("Set-Cookie", `${refreshCookie}; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/identity/auth`);
      response.end(
        JSON.stringify(
          invalidAuthResponse ? { fullName: "Invalid" } : tokenResponse,
        ),
      );
    } else if (request.url.endsWith("/auth/register")) {
      lastRegistration = input;
      if (registrationProblem) {
        response
          .writeHead(registrationProblem.status)
          .end(JSON.stringify(registrationProblem.body));
        return;
      }
      response.writeHead(201).end(JSON.stringify({ id: user.id }));
    } else if (request.url.endsWith("/users/me")) {
      if (request.headers.authorization !== "Bearer fixture-access") {
        response.writeHead(401).end("{}");
        return;
      }
      response.end(
        JSON.stringify({ ...user, createdAtUtc: "2026-01-01T00:00:00Z" }),
      );
    } else if (request.url.endsWith("/auth/refresh")) {
      assert.equal(request.headers.cookie, refreshCookie);
      assert.deepEqual(input, {});
      response.setHeader("Set-Cookie", `${refreshCookie}; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/identity/auth`);
      response.end(JSON.stringify(tokenResponse));
    } else if (request.url.endsWith("/auth/logout")) {
      revoked = request.headers.cookie === refreshCookie && request.headers.authorization === "Bearer fixture-access";
      assert.deepEqual(input, {});
      response.writeHead(204).end();
    } else response.writeHead(404).end("{}");
  });
  await new Promise((resolve) => backend.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    backend.closeAllConnections();
    backend.close();
  });
  const freePort = createServer();
  await new Promise((resolve) => freePort.listen(0, "127.0.0.1", resolve));
  const port = freePort.address().port;
  await new Promise((resolve) => freePort.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const app = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        API_BASE_URL: `http://127.0.0.1:${backend.address().port}`,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  let output = "";
  app.stdout.on("data", (chunk) => {
    output += chunk;
  });
  app.stderr.on("data", (chunk) => {
    output += chunk;
  });
  t.after(async () => {
    if (app.exitCode !== null) return;
    const stopped = new Promise((resolve) => app.once("exit", resolve));
    app.kill();
    await stopped;
  });
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (app.exitCode !== null)
      throw new Error(`App exited before readiness: ${output}`);
    try {
      ready = (await fetch(origin + "/api/health")).ok;
    } catch {
      /* Waiting for owned test server. */
    }
    if (ready) break;
    await delay(250);
  }
  assert.ok(ready, `Production server started: ${output}`);
  const post = (action, data, headers = {}) =>
    fetch(origin + "/api/auth/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin, ...headers },
      body: JSON.stringify(data),
    });
  let cookie = "";

  await t.test(
    "homepage contains no invented statistics or seeded mentor profiles",
    async () => {
      const response = await fetch(origin);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /Đi xa hơn/);
      assert.doesNotMatch(
        html,
        /99\.4%|u-linh|u-admin|Smart Contract Escrow v2\.4|200\+ Tech Lead/,
      );
    },
  );
  await t.test(
    "protected wallet and booking pages do not expose simulations",
    async () => {
      for (const path of [
        "/wallet",
          "/bookings",
          "/bookings/fixture",
          "/bookings/fixture/intake",
        "/checkout/fixture",
        "/bookings/fixture/room",
        "/mentor/sessions/fixture",
        "/messages",
        "/mentor/reputation",
        "/reviews/fixture",
        "/disputes/new",
        "/disputes/fixture",
        "/admin/disputes",
        "/admin/escrow",
        "/admin/users",
        "/admin/catalog",
        "/mentor/wallet",
        "/admin/kyc",
      ]) {
        const response = await fetch(origin + path);
        assert.equal(response.status, 200);
        const html = await response.text();
          if (["/wallet","/mentor/wallet","/bookings","/bookings/fixture","/bookings/fixture/intake","/bookings/fixture/room","/mentor/sessions/fixture","/messages","/reviews/fixture","/mentor/reputation","/disputes/new","/disputes/fixture","/admin/disputes","/admin/escrow","/admin/users","/admin/catalog","/admin/kyc"].includes(path)) {
            assert.match(html, /Đang tải tài khoản/);
          } else {
            assert.match(html, /Hẹn bạn ở bước tiếp theo/);
          }
        assert.doesNotMatch(
          html,
          /Giả Lập Mentee|OTP demo|Cổng thanh toán demo|Đổi nhanh tài khoản demo/,
        );
      }
    },
  );
  await t.test(
    "rejects foreign origins, invalid input and admin registration",
    async () => {
      const requestWithoutSource = await fetch(origin + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password: "integration-password" }),
      });
      assert.equal(requestWithoutSource.status, 403);
      assert.equal(
        (
          await post(
            "login",
            { email: user.email, password: "integration-password" },
            { Origin: "https://untrusted.example" },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await post(
            "login",
            { email: user.email, password: "integration-password" },
            { "Sec-Fetch-Site": "cross-site" },
          )
        ).status,
        403,
      );
      const refererFallback = await fetch(origin + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Referer: origin + "/login" },
        body: JSON.stringify({ email: user.email, password: "wrong-password" }),
      });
      assert.equal(refererFallback.status, 401);
      assert.equal(
        (
          await post("register", {
            name: user.fullName,
            email: user.email,
            password: "integration-password",
            role: "admin",
          })
        ).status,
        400,
      );
      assert.equal(
        (await post("login", { email: 123, password: "value" })).status,
        400,
      );
      const malformed = await fetch(origin + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: "{",
      });
      assert.equal(malformed.status, 400);
    },
  );
  await t.test("incorrect passwords never create a session", async () => {
    const response = await post("login", {
      email: user.email,
      password: "wrong-password",
    });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
  });
  await t.test(
    "Identity invalid-credentials problems become a clear login error",
    async () => {
      identityInvalidCredentials = true;
      try {
        const response = await post("login", {
          email: user.email,
          password: "wrong-password",
        });
        assert.equal(response.status, 401);
        assert.equal(
          (await response.json()).error,
          "Email hoặc mật khẩu không chính xác.",
        );
        assert.equal(response.headers.get("set-cookie"), null);
      } finally {
        identityInvalidCredentials = false;
      }
    },
  );
  await t.test(
    "login keeps server tokens out of the JSON response",
    async () => {
      const response = await post(
        "login",
        { email: user.email, password: "integration-password" },
        { Origin: origin },
      );
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.user.role, "mentor");
      assert.equal(body.accessToken, undefined);
      assert.equal(body.refreshToken, undefined);
      const cookies = response.headers.getSetCookie();
      assert.equal(cookies.length, 2);
      for (const value of cookies) {
        assert.match(value, /HttpOnly/i);
        assert.match(value, /Secure/i);
        assert.match(value, /SameSite=lax/i);
      }
      cookie = cookies.map((value) => value.split(";")[0]).join("; ");
    },
  );
  await t.test("mentor API proxy forwards the session, JSON and service version", async () => {
    for (const [method, path, data, version] of [
      ["GET", "/profiles/mentors/me"],
      ["PUT", "/profiles/mentors/me", { headline: "Kỹ sư", isAcceptingMentees: true }],
      ["GET", "/catalog/services/me?page=1&pageSize=50"],
      ["PUT", "/catalog/services/service-id", { isActive: false }, '"7"'],
      ["DELETE", "/catalog/services/service-id", undefined, '"8"'],
      ["POST", "/scheduling/availability-rules", { dayOfWeek: 0, startTime: "08:00:00", endTime: "10:00:00" }],
      ["POST", "/scheduling/time-offs", { startDate: "2027-02-01", endDate: "2027-02-02" }],
    ]) {
      const response = await fetch(origin + "/api/v1" + path, {
        method,
        headers: { Cookie: cookie, Origin: origin, "Content-Type": "application/json",
          ...(version && { "If-Match": version }) },
        body: JSON.stringify(data),
      });
      assert.equal(response.status, method === "DELETE" ? 204 : 200);
      assert.deepEqual(mentorRequest, {
        path: "/api/v1" + path, method, input: data ?? {}, version, authenticated: true,
      });
    }
  });
  await t.test("authenticated bookings and payments forward bodies, idempotency and 204 results", async () => {
    const base = "/booking/bookings/order";
    for (const [path, data, status, key] of [
      ["/booking/bookings?page=1&pageSize=50", undefined, 200],
      [base, undefined, 200],
      [base + "/audit-logs", undefined, 200],
      [base + "/confirm", {mentorNote:"Đồng ý"}, 204],
      [base + "/cancel", {reason:"Bận"}, 204],
      [base + "/complete", undefined, 204],
      [base + "/reschedule", {bookingSessionId:"session",newSlotId:"new",reason:"Bận"}, 200],
      ["/booking/reschedule-requests/request/respond", {isApproved:false}, 204],
      ["/payments/create-payment", {bookingId:"order",gateway:"PayOS"}, 200, "checkout-order-PayOS"],
      ["/payments/bookings/order/escrow", undefined, 200],
      ["/payments/wallet", undefined, 200],
      ["/payments/wallet/transactions", undefined, 200],
      ["/payments/payouts", undefined, 200],
    ]) {
      const method = data || status === 204 ? "POST" : "GET";
      const result = await fetch(origin + "/api/v1" + path, {
        method, headers: { Cookie: cookie, Origin: origin, "Content-Type":"application/json",
          ...(key && {"Idempotency-Key":key}) },
        body: JSON.stringify(data),
      });
      assert.equal(result.status, status);
      assert.deepEqual(orderRequest, { path:"/api/v1"+path, method, input:data ?? {}, key, authenticated:true });
    }
  });
  await t.test("authenticated learning and messaging requests preserve methods, bytes and headers", async () => {
    const headers = {Cookie:cookie, Origin:origin};
    const session = "/api/v1/learning/sessions/s";
    const chat = "/api/v1/messaging/conversations/c";
    for (const [method,path,input] of [
      ["POST",session+"/join"], ["POST",session+"/leave"],
      ["PUT",session+"/notes/n",{content:"Ghi chú",isPrivate:true}],
      ["PATCH",session+"/action-items/a",{isCompleted:true}],
      ["GET",chat+"/messages?cursor=34&pageSize=30"],
      ["POST",chat+"/read",{messageId:"m"}],
      ["PUT",chat+"/messages/m",{content:"Đã sửa"}],
      ["DELETE",chat+"/messages/m"],
    ]) {
      const body = JSON.stringify(input);
      const result = await fetch(origin+path,{method,headers:{...headers,"Content-Type":"application/json"},body});
      assert.equal(result.status,204);
      assert.equal(learningRequest.path,path);
      assert.equal(learningRequest.method,method);
      assert.equal(learningRequest.headers.authorization,"Bearer "+tokenResponse.accessToken);
      assert.equal(learningRequest.body.toString(),body ?? "");
    }
    const material = origin+session+"/materials";
    const name = encodeURIComponent("Bài tập 01.pdf");
    const upload = await fetch(material,{method:"POST",headers:{...headers,"X-File-Name":name,"Content-Type":"application/pdf"},body:binary});
    assert.equal(upload.status,204);
    assert.equal(learningRequest.headers["x-file-name"],name);
    assert.equal(learningRequest.headers["content-type"],"application/pdf");
    assert.deepEqual(learningRequest.body,binary);
    const download = await fetch(material+"/m/download",{headers});
    assert.equal(download.headers.get("content-disposition"),"attachment");
    assert.equal(download.headers.get("x-content-type-options"),"nosniff");
    assert.equal(download.headers.get("content-security-policy"),"sandbox");
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),binary);
  });
  await t.test("reviews proxy forwards all seven routes and preserves anonymous access", async () => {
    const scores = {overallRating:5,communicationRating:4,expertiseRating:5,helpfulnessRating:3,comment:"Góp ý"};
    for (const [method,path,data,status,anonymous] of [
      ["GET","/my-pending?page=2&pageSize=50",undefined,200],
      ["POST","",{bookingId:"b",mentorId:"m",sessionId:"s",...scores},201],
      ["GET","/r",undefined,200,true],
      ["PUT","/r",scores,204],
      ["POST","/r/reply",{reply:"Cảm ơn bạn"},204],
      ["GET","/mentors/m?page=1&pageSize=50",undefined,200,true],
      ["GET","/mentors/m/summary",undefined,200,true],
    ]) {
      const url = "/api/v1/reviews"+path;
      const result = await fetch(origin+url,{method,headers:{Origin:origin,"Content-Type":"application/json",...(anonymous?{}:{Cookie:cookie})},body:JSON.stringify(data)});
      assert.equal(result.status,status);
      assert.deepEqual(reviewRequest,{path:url,method,input:data ?? {},token:anonymous ? undefined : "Bearer "+tokenResponse.accessToken});
    }
  });
  await t.test("admin proxy forwards verification, identity, catalog, metrics and error statuses without leaking tokens", async () => {
    const authHeaders = { Cookie: cookie, Origin: origin, "Content-Type": "application/json" };

    // Profiles verification + search + detail
    const searchRes = await fetch(origin + "/api/v1/profiles/mentors?verificationStatus=Pending&page=1&pageSize=10", { headers: authHeaders });
    assert.equal(searchRes.status, 200);
    assert.equal(mentorRequest.path, "/api/v1/profiles/mentors?verificationStatus=Pending&page=1&pageSize=10");
    assert.equal(mentorRequest.authenticated, true);

    const detailRes = await fetch(origin + "/api/v1/profiles/mentors/mentor-1", { headers: authHeaders });
    assert.equal(detailRes.status, 200);
    assert.equal(mentorRequest.path, "/api/v1/profiles/mentors/mentor-1");

    const verifyRes = await fetch(origin + "/api/v1/profiles/mentors/mentor-1/verification", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ verificationStatus: "Verified" }),
    });
    assert.equal(verifyRes.status, 204);
    assert.deepEqual(mentorRequest.input, { verificationStatus: "Verified" });
    assert.equal(mentorRequest.authenticated, true);

    // Identity users
    const usersRes = await fetch(origin + "/api/v1/identity/users?page=1&pageSize=10&search=an&role=Mentor&isActive=true", { headers: authHeaders });
    assert.equal(usersRes.status, 200);
    assert.equal(adminRequest.path, "/api/v1/identity/users?page=1&pageSize=10&search=an&role=Mentor&isActive=true");
    assert.equal(adminRequest.authenticated, true);

    const userDetailRes = await fetch(origin + "/api/v1/identity/users/user-1", { headers: authHeaders });
    assert.equal(userDetailRes.status, 200);
    assert.equal(adminRequest.path, "/api/v1/identity/users/user-1");

    const toggleRes = await fetch(origin + "/api/v1/identity/users/user-1/status", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(toggleRes.status, 204);
    assert.deepEqual(adminRequest.input, { isActive: false });
    assert.equal(adminRequest.authenticated, true);

    // Catalog CRUD
    for (const [method, path, body, expectedStatus] of [
      ["POST", "/catalog/categories", { name: "Backend", sortOrder: 1 }, 201],
      ["PUT", "/catalog/categories/cat-1", { name: "Backend", sortOrder: 2, isActive: true }, 204],
      ["DELETE", "/catalog/categories/cat-1", undefined, 204],
      ["POST", "/catalog/skills", { categoryId: "cat-1", name: "Node.js", tagIds: ["tag-1"] }, 201],
      ["PUT", "/catalog/skills/skill-1", { categoryId: "cat-1", name: "Node.js", isActive: true, tagIds: [] }, 204],
      ["POST", "/catalog/tags", { name: "Architecture" }, 201],
    ]) {
      const res = await fetch(origin + "/api/v1" + path, {
        method,
        headers: authHeaders,
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(res.status, expectedStatus);
      assert.equal(mentorRequest.path, "/api/v1" + path);
      assert.equal(mentorRequest.authenticated, true);
    }

    // Recommendations mentor metrics
    const metricsRes = await fetch(origin + "/api/v1/recommendations/mentors/mentor-1/metrics", { headers: authHeaders });
    assert.equal(metricsRes.status, 200);
    assert.equal(adminRequest.path, "/api/v1/recommendations/mentors/mentor-1/metrics");
    assert.equal(adminRequest.authenticated, true);

    // Error status forwarding & no token leaks
    try {
      for (const status of [401, 403, 404, 409, 503]) {
        adminResponseOverride = { status, body: { title: "Err", detail: `Status ${status}` } };
        const res = await fetch(origin + "/api/v1/identity/users/user-1", { headers: authHeaders });
        assert.equal(res.status, status);
        const text = await res.text();
        assert.doesNotMatch(text, new RegExp(tokenResponse.accessToken));
        assert.doesNotMatch(text, /refreshToken/);
        if (status !== 401) {
          assert.equal(res.headers.get("set-cookie"), null);
        }
      }
    } finally {
      adminResponseOverride = null;
    }
  });
  await t.test("session validates the account with the backend", async () => {
    const response = await fetch(origin + "/api/auth/session", {
      headers: { Cookie: cookie },
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.id, user.id);
    assert.match(response.headers.get("cache-control"), /no-store/);
  });
  await t.test(
    "expired access tokens use the server refresh token",
    async () => {
      const response = await fetch(origin + "/api/auth/session", {
        headers: { Cookie: `sb_access=expired; sb_refresh=${encodeURIComponent(refreshToken)}` },
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).user.id, user.id);
      assert.equal(response.headers.getSetCookie().length, 2);
    },
  );
  await t.test(
    "register maps only supported roles to the existing API contract",
    async () => {
      const response = await post("register", {
        name: ` ${user.fullName} `,
        email: user.email,
        password: "Integration123!",
        role: "mentor",
        phoneNumber: " +84 900 000 000 ",
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).user.id, user.id);
      assert.equal(response.headers.getSetCookie().length, 2);
      assert.equal(lastRegistration.role, "Mentor");
      assert.equal(lastRegistration.fullName, user.fullName);
      assert.equal(lastRegistration.phoneNumber, "+84 900 000 000");
      assert.equal(lastRegistration.password, "Integration123!");
    },
  );
  await t.test(
    "registration accepts backend field limits and an optional phone",
    async () => {
      const response = await post("register", {
        name: "A".repeat(200),
        email: "a".repeat(244) + "@sample.test",
        password: "Integration123!",
        role: "mentee",
      });
      assert.equal(response.status, 200);
      assert.equal(lastRegistration.fullName.length, 200);
      assert.equal(lastRegistration.email.length, 256);
      assert.equal(lastRegistration.phoneNumber, undefined);
      assert.equal(lastRegistration.role, "Mentee");
    },
  );
  await t.test(
    "registration enforces each backend password requirement before forwarding",
    async () => {
      const previous = lastRegistration;
      for (const password of [
        "Abc12!",
        "lowercase1!",
        "UPPERCASE1!",
        "Password!!",
        "Password12(",
      ]) {
        const response = await post("register", {
          name: user.fullName,
          email: user.email,
          password,
          role: "mentee",
        });
        assert.equal(response.status, 400, password);
        assert.ok((await response.json()).fieldErrors.password);
        assert.equal(response.headers.get("set-cookie"), null);
        assert.equal(lastRegistration, previous);
      }
    },
  );
  await t.test(
    "registration rejects mismatched confirmPassword when provided",
    async () => {
      const response = await post("register", {
        name: user.fullName,
        email: user.email,
        password: "Integration123!",
        confirmPassword: "DifferentPassword123!",
        role: "mentee",
      });
      assert.equal(response.status, 400);
      assert.equal(
        (await response.json()).fieldErrors.confirmPassword,
        "Mật khẩu xác nhận không khớp.",
      );
    },
  );
  await t.test(
    "registration returns field errors for empty and oversized inputs",
    async () => {
      const empty = await post("register", {
        name: " ",
        email: "",
        password: "",
        role: "mentee",
      });
      assert.equal(empty.status, 400);
      assert.deepEqual(Object.keys((await empty.json()).fieldErrors).sort(), [
        "email",
        "name",
        "password",
      ]);
      const oversized = await post("register", {
        name: "A".repeat(201),
        email: "a".repeat(245) + "@sample.test",
        phoneNumber: "1".repeat(31),
        password: "Integration123!",
        role: "mentee",
      });
      assert.equal(oversized.status, 400);
      assert.deepEqual(
        Object.keys((await oversized.json()).fieldErrors).sort(),
        ["email", "name", "phoneNumber"],
      );
    },
  );
  await t.test(
    "Identity validation and duplicate email errors target the right form fields",
    async () => {
      const input = {
        name: user.fullName,
        email: user.email,
        password: "Integration123!",
        role: "mentee",
      };
      try {
        registrationProblem = {
          status: 400,
          body: {
            title: "Validation.General",
            errors: {
              FullName: ["Tên chưa hợp lệ."],
              Password: ["Mật khẩu chưa hợp lệ."],
              PhoneNumber: ["Số điện thoại chưa hợp lệ."],
            },
          },
        };
        let response = await post("register", input);
        assert.equal(response.status, 400);
        assert.deepEqual((await response.json()).fieldErrors, {
          name: "Tên chưa hợp lệ.",
          password: "Mật khẩu chưa hợp lệ.",
          phoneNumber: "Số điện thoại chưa hợp lệ.",
        });
        registrationProblem = {
          status: 409,
          body: {
            title: "Identity.EmailAlreadyExists",
            detail: "Email này đã được đăng ký trên hệ thống.",
          },
        };
        response = await post("register", input);
        assert.equal(response.status, 409);
        assert.equal(
          (await response.json()).fieldErrors.email,
          registrationProblem.body.detail,
        );
        assert.equal(response.headers.get("set-cookie"), null);
      } finally {
        registrationProblem = undefined;
      }
    },
  );
  await t.test(
    "logout revokes the refresh token and removes both cookies",
    async () => {
      const response = await post("logout", {}, { Cookie: cookie });
      assert.equal(response.status, 200);
      assert.ok(revoked);
      for (const value of response.headers.getSetCookie())
        assert.match(value, /Max-Age=0/);
      const anonymous = await fetch(origin + "/api/auth/session");
      assert.equal((await anonymous.json()).user, null);
    },
  );
  await t.test(
    "backend failures and invalid token responses never fall back to local accounts",
    async () => {
      authUnavailable = true;
      let response = await post("login", {
        email: user.email,
        password: "integration-password",
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("set-cookie"), null);
      authUnavailable = false;
      invalidAuthResponse = true;
      response = await post("login", {
        email: user.email,
        password: "integration-password",
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("set-cookie"), null);
      invalidAuthResponse = false;
      missingRefreshCookie = true;
      response = await post("login", {
        email: user.email,
        password: "integration-password",
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("set-cookie"), null);
    },
  );
});
