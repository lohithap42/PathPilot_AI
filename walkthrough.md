# Security Summary

**Reviewed Files**: 12
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unsafe External URLs | `src/components/OpportunitiesView.tsx` | 465 | Stored opportunity links were placed directly into `<a href>`, allowing `javascript:` or `data:` links if `localStorage` data was altered. | High | Fixed | Added `sanitizeSafeExternalUrl` in `src/utils/careerLogic.ts` (line 61) and enforced it in both `src/utils/storage.ts` (line 190) and `OpportunitiesView.tsx` (line 466) so only `http:` and `https:` URLs can render as links. |
| Unvalidated AI Request Payloads | `server.ts` | 202 | AI endpoints accepted unvalidated request bodies, nested objects, unexpected fields, and oversized arrays before calling Gemini. | Medium | Fixed | Added strict schema validators in `serverSecurity.ts` (lines 226-377) rejecting unexpected keys, non-plain objects, invalid types, oversized strings/arrays, and out-of-range numbers with HTTP `400`. |
| Missing Rate Limiting & Request Timeouts | `server.ts` | 179 | Repeated `/api/ai/*` requests were unrestricted and upstream Gemini calls had no bounded timeout, risking quota exhaustion or hanging connections. | Medium | Fixed | Added `createRateLimiter` (default 20 requests/minute per IP returning HTTP `429` with `Retry-After`) and `withTimeout` (28s limit returning HTTP `504`) in `serverSecurity.ts` (lines 394-441, 550-572). |
| Missing Security Headers & Open Cross-Origin Access | `server.ts` | 121 | Express lacked `helmet` headers, exposed `X-Powered-By`, allowed `1mb` JSON bodies, and did not block untrusted cross-origin API calls. | Medium | Fixed | Configured `helmet` with iframe-compatible CSP directives, disabled `x-powered-by`, tightened JSON limit to `64kb` (HTTP `413`), and added strict origin allowlist CORS blocking untrusted `/api/*` origins with HTTP `403`. |
| Internal Error Text Exposure | `server.ts` | 290 | Unhandled backend or SDK errors could forward raw error messages containing internal hosts or configuration text back to callers. | Medium | Fixed | Routed all endpoint error responses through `extractSafeErrorDetails` (`serverSecurity.ts` line 594) so internal messages and stack traces are never sent to clients. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Key Protection | `server.ts` | `GEMINI_API_KEY` is read exclusively from `process.env` inside `getGeminiClient` (line 39), never included in `/api/health` (lines 187-195), and never referenced in frontend code or browser storage. |
| Browser Storage Hardening | `src/utils/storage.ts` | `sanitizePersistedState` (lines 70-286) validates types, allowlisted enums, array bounds (max 100 goals/opportunities/messages), and external URLs when loading saved state. |
| Safe Data Logging | `server.ts` | Server logs only the startup port message and generic startup failure notice, avoiding student profile data, chat prompts, or raw error dumps. |

## PoC Verification

### Unsafe External URL Injection via Persisted Opportunities

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Link Scheme Rendering |
| Impact | High |
| Affected File | `src/components/OpportunitiesView.tsx:466` |
| Test Scenario | Inject `{"customOpportunities":[{"id":"opp-xss","title":"Malicious Entry","organization":"Attacker","url":"javascript:alert(document.cookie)"}]}` into `localStorage` |

#### How It Was Fixed
Added `sanitizeSafeExternalUrl` (`src/utils/careerLogic.ts:61-74`) to parse URLs and permit only `http:` and `https:` protocols, rejecting `javascript:`, `data:`, and `vbscript:`. Both `sanitizePersistedState` (`src/utils/storage.ts:190`) and `renderOpportunityCard` (`src/components/OpportunitiesView.tsx:466`) apply this filter.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Tampered `localStorage` JSON enters `sanitizePersistedState` (`src/utils/storage.ts:70`) | Custom opportunity entry is parsed |
| 2 | `sanitizeSafeExternalUrl('javascript:alert(document.cookie)')` runs at `src/utils/storage.ts:190` and checks `parsed.protocol` (`src/utils/careerLogic.ts:67`) | Protocol is not `http:` or `https:`, returns `undefined` |
| 3 | Card renders at `src/components/OpportunitiesView.tsx:465-479` where `safeUrl` is `undefined` | **Handled Safely** — no clickable `<a href>` is rendered |

#### Conclusion
**Fix Verified** - Verified in automated security tests (`sanitizePersistedState strips unsafe javascript: URLs from customOpportunities`); `javascript:` and `data:` links are stripped on load and blocked at render time.

### Unvalidated, Oversized, and Rapid-Fire AI Endpoint Requests

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Input Validation, Payload Size Cap, & Rate Limiting |
| Impact | Medium |
| Affected File | `server.ts:152`, `server.ts:197`, `server.ts:202` |
| Test Scenario | Send (a) a >64KB JSON body, (b) `{ profile: { branch: "CSE", careerGoal: "SWE", skills: { "$ne": "" } } }`, and (c) consecutive bursts exceeding the per-IP rate limit to `/api/ai/*` |

#### How It Was Fixed
Enforced `express.json({ limit: '64kb' })` (`server.ts:152`) with a clean JSON `413` / `400` parser middleware (`server.ts:155-177`), per-IP rate limiting on `/api/ai` (`server.ts:197`) returning HTTP `429` with `Retry-After`, and strict allowlisted schema validators (`serverSecurity.ts:226-377`) before calling Gemini.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches CORS check (`server.ts:150`) and `64kb` body parser (`server.ts:152`) | Oversized bodies fail immediately with HTTP `413`; malformed JSON returns HTTP `400` |
| 2 | Request hits `aiRateLimiter` at `server.ts:197` | Requests above the window cap return HTTP `429` with `Retry-After` |
| 3 | Endpoint calls validator (e.g., `validateDiscoverCareersBody` at `server.ts:202`) | Non-array `skills` or extra keys throw `ValidationError` (`400`) before `resolveAiClient()` runs |

#### Conclusion
**Fix Verified** - Verified by live HTTP integration tests against `createApiApp`; malformed JSON (`400`), >64KB bodies (`413`), schema mismatches (`400`), disallowed origins (`403`), and burst requests (`429`) are all rejected without invoking Gemini.

### Internal Error & Secret Redaction on Upstream Failure

#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Error Detail Exposure |
| Impact | Medium |
| Affected File | `serverSecurity.ts:594`, `server.ts:551` |
| Test Scenario | Mock Gemini SDK failure throwing `Error("Unexpected database socket /etc/passwd leak")` or `Error("Internal ECONNREFUSED 10.0.0.5:443 with secret AIzaFakeLeakKey12345")` |

#### How It Was Fixed
All AI route catch blocks delegate error mapping to `extractSafeErrorDetails` (`serverSecurity.ts:594-659`), which translates only known safe conditions (`ValidationError` `400`, `GatewayTimeoutError` `504`, quota `429`, unavailable `503`, invalid key `401`) and returns a static `500` message for all other errors.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Upstream Gemini call rejects inside `POST /api/ai/chat` (`server.ts:530-550`) | Caught at `server.ts:550` |
| 2 | `extractSafeErrorDetails(err)` inspects known error classes and safe status markers (`serverSecurity.ts:594-654`) | Internal host, file path, and key text are ignored |
| 3 | Route returns `res.status(500).json({ error: 'An error occurred while communicating with Gemini AI. Please retry.' })` | **Handled Safely** — zero internal context leaked |

#### Conclusion
**Fix Verified** - Verified in both unit and HTTP integration tests; arbitrary upstream exception messages and internal metadata are never returned in API responses.
