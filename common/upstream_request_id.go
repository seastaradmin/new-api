package common

import (
	"net/http"
	"strings"
)

const (
	MaxUpstreamRequestIDLength    = 128
	maxUpstreamRequestIDBodyBytes = 64 << 10
)

// upstreamRequestIDHeaders are checked in priority order so New API-to-New API
// chains keep X-Oneapi-Request-Id while third-party providers fall back to their
// standard correlation headers.
var upstreamRequestIDHeaders = []string{
	RequestIdKey,
	"Openai-Request-Id",
	"X-Openai-Request-Id",
	"X-Request-Id",
	"Request-Id",
	"X-Dashscope-Request-Id",
	"X-Goog-Request-Id",
	"Apim-Request-Id",
	"X-Ms-Request-Id",
	"X-Amzn-Requestid",
	"X-Amz-Request-Id",
	"X-Tt-Logid",
	"Cf-Ray",
}

type upstreamRequestIDPayload struct {
	RequestID      string     `json:"request_id"`
	RequestIDCamel string     `json:"requestId"`
	ReqID          string     `json:"req_id"`
	Error          RawMessage `json:"error"`
	Data           RawMessage `json:"data"`
}

// ExtractUpstreamRequestIDFromHeader returns the first valid upstream request
// ID from h using upstreamRequestIDHeaders precedence.
func ExtractUpstreamRequestIDFromHeader(h http.Header) string {
	if h == nil {
		return ""
	}
	for _, name := range upstreamRequestIDHeaders {
		if id := normalizeUpstreamRequestID(h.Get(name)); id != "" {
			return id
		}
	}
	return ""
}

// ExtractUpstreamRequestID returns the upstream request ID from h, falling back
// to well-known JSON fields in body when no supported header is present.
func ExtractUpstreamRequestID(h http.Header, body []byte) string {
	if id := ExtractUpstreamRequestIDFromHeader(h); id != "" {
		return id
	}
	return extractUpstreamRequestIDFromBody(body)
}

func extractUpstreamRequestIDFromBody(body []byte) string {
	if len(body) == 0 || len(body) > maxUpstreamRequestIDBodyBytes {
		return ""
	}
	var payload upstreamRequestIDPayload
	if err := Unmarshal(body, &payload); err != nil {
		return ""
	}
	if id := firstValidUpstreamRequestID(payload); id != "" {
		return id
	}
	for _, nested := range []RawMessage{payload.Error, payload.Data} {
		if GetJsonType(nested) != "object" {
			continue
		}
		var obj upstreamRequestIDPayload
		if err := Unmarshal(nested, &obj); err != nil {
			continue
		}
		if id := firstValidUpstreamRequestID(obj); id != "" {
			return id
		}
	}
	return ""
}

func firstValidUpstreamRequestID(p upstreamRequestIDPayload) string {
	for _, candidate := range []string{p.RequestID, p.RequestIDCamel, p.ReqID} {
		if id := normalizeUpstreamRequestID(candidate); id != "" {
			return id
		}
	}
	return ""
}

func normalizeUpstreamRequestID(raw string) string {
	id := strings.TrimSpace(raw)
	if id == "" || len(id) > MaxUpstreamRequestIDLength || strings.Contains(id, "://") {
		return ""
	}
	for i := range len(id) {
		ch := id[i]
		if ch < 0x21 || ch > 0x7e {
			return ""
		}
	}
	return id
}
