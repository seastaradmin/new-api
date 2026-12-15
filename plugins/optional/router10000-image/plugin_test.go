package routerimage_test

import (
	"bytes"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/pluginkit"
	_ "github.com/QuantumNous/new-api/plugins"
	"github.com/QuantumNous/new-api/relay/channel"
	driver "github.com/QuantumNous/new-api/relay/channel/task/jsplugin"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const imageModel = "gpt-image-2.5-flare-2k"

func loadPlugin(t *testing.T) (*jsplugin.LoadedPlugin, *jsplugin.RoutingGeneration) {
	t.Helper()
	source, err := os.ReadFile("plugin.js")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	p, err := registry.Register(string(source), jsplugin.Options{Key: "router10000-image"})
	require.NoError(t, err)
	require.NoError(t, jsplugin.ValidateV1Meta(p.Meta))
	require.NoError(t, jsplugin.PreflightRoutingConflict(jsplugin.DefaultRegistry.Generation(), p))
	return p, registry.Generation()
}

const routerOrigin = "https://10000router.com"

type localRouter struct {
	http.RoundTripper
	host string
}

func (r localRouter) RoundTrip(req *http.Request) (*http.Response, error) {
	if req.URL.Scheme+"://"+req.URL.Host != routerOrigin {
		return nil, fmt.Errorf("unexpected test destination %q", req.URL.Host)
	}
	local := req.Clone(req.Context())
	local.URL.Host = r.host
	return r.RoundTripper.RoundTrip(local)
}

func mockUpstream(t *testing.T, handler http.HandlerFunc) {
	t.Helper()
	server := httptest.NewTLSServer(handler)
	t.Cleanup(server.Close)
	service.InitHttpClient()
	client := service.GetHttpClient()
	transport, secret, address := client.Transport, common.CryptoSecret, system_setting.TaskPublicAddress
	client.Transport = localRouter{server.Client().Transport, server.Listener.Addr().String()}
	common.CryptoSecret, system_setting.TaskPublicAddress = "test-signing-secret", "https://gateway.example"
	t.Cleanup(func() {
		client.Transport, common.CryptoSecret, system_setting.TaskPublicAddress = transport, secret, address
	})
}

func submitImage(t *testing.T, routes *jsplugin.RoutingGeneration, baseURL, publicID string, req *http.Request, expected int) (*relaycommon.RelayInfo, *model.Task) {
	t.Helper()
	submit, ok := routes.LookupDeclaredRoute(req.Method, req.URL.Path)
	require.True(t, ok)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = req
	c.Set(jsplugin.ContextKeyPinnedRoute, jsplugin.PinnedRoute{Generation: routes, Plugin: submit.Plugin, Route: submit.Route})
	middleware.PrepareTaskPluginRoute()(c)
	require.False(t, c.IsAborted(), recorder.Body.String())

	info := &relaycommon.RelayInfo{
		ChannelMeta:     &relaycommon.ChannelMeta{ChannelType: constant.ChannelTypeOpenAI, ChannelBaseUrl: baseURL, ApiKey: "test-key"},
		OriginModelName: c.GetString("resolved_task_model"),
		TaskRelayInfo:   &relaycommon.TaskRelayInfo{Action: c.GetString("task_action"), PublicTaskID: publicID},
	}
	adaptor := driver.New(submit.Plugin)
	adaptor.Init(info)
	require.Nil(t, adaptor.ValidateRequestAndSetAction(c, info))
	assert.EqualValues(t, expected, adaptor.ExtractUsageFacts(c, info)["image_count"])
	request, err := adaptor.BuildRequestBody(c, info)
	require.NoError(t, err)
	resp, err := adaptor.DoRequest(c, info, request)
	require.NoError(t, err)
	defer resp.Body.Close()
	parsed, taskErr := adaptor.ParseResponse(c, resp, info)
	require.Nil(t, taskErr)
	require.NotNil(t, parsed)
	assert.NotContains(t, string(parsed.TaskData), parsed.UpstreamTaskID)
	return info, &model.Task{
		TaskID: info.PublicTaskID, Status: model.TaskStatusSubmitted, Action: info.Action, Data: parsed.TaskData,
		PrivateData: model.TaskPrivateData{UpstreamTaskID: parsed.UpstreamTaskID, PluginState: parsed.PluginState},
	}
}

func TestAsyncImageEdit(t *testing.T) {
	p, routes := loadPlugin(t)
	const path = "/v1/images/edits/async"
	submit, ok := routes.LookupDeclaredRoute("POST", path)
	require.True(t, ok)
	query, ok := routes.LookupDeclaredRoute("GET", "/v1/images/tasks/:task_id")
	require.True(t, ok)
	_, syncRoute := routes.LookupDeclaredRoute("POST", "/v1/images/edits")
	assert.False(t, syncRoute)

	var posts, polls atomic.Int32
	mockUpstream(t, func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "Bearer test-key", r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		switch r.Method + " " + r.URL.RequestURI() {
		case "POST " + path:
			posts.Add(1)
			if !assert.NoError(t, r.ParseMultipartForm(4096)) {
				w.WriteHeader(400)
				return
			}
			defer r.MultipartForm.RemoveAll()
			assert.Equal(t, imageModel, r.FormValue("model"))
			assert.Equal(t, "edit", r.FormValue("prompt"))
			assert.Equal(t, "2", r.FormValue("n"))
			assert.Equal(t, "png", r.FormValue("output_format"))
			for key, values := range map[string][]string{"image": {"ref1", "ref2"}, "mask": {"mask"}} {
				files := r.MultipartForm.File[key]
				if !assert.Len(t, files, len(values)) {
					continue
				}
				for i, file := range files {
					in, err := file.Open()
					if assert.NoError(t, err) {
						got, readErr := io.ReadAll(in)
						in.Close()
						assert.NoError(t, readErr)
						assert.Equal(t, values[i], string(got))
					}
				}
			}
			w.Header().Set("Location", "/other/private-1")
			w.WriteHeader(202)
			_, _ = io.WriteString(w, `{"task_id":"private-1","poll_url":"/jobs/private-1"}`)
		case "GET /jobs/private-1":
			if polls.Add(1) == 1 {
				_, _ = io.WriteString(w, `{"task_id":"private-1","status":"processing"}`)
				return
			}
			_, _ = io.WriteString(w, `{"task_id":"private-1","status":"completed","result":{"data":[{"url":"https://cdn.example/img.png"},{"b64_json":"YWJj"},{"revised_prompt":"x"}]}}`)
		default:
			t.Errorf("unexpected call %s %s", r.Method, r.URL)
			w.WriteHeader(404)
		}
	})
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for field, value := range map[string]string{"model": imageModel, "prompt": "edit", "n": "2", "output_format": "png"} {
		require.NoError(t, form.WriteField(field, value))
	}
	for _, item := range [][2]string{{"image", "ref1"}, {"image", "ref2"}, {"mask", "mask"}} {
		file, err := form.CreateFormFile(item[0], item[1]+".png")
		require.NoError(t, err)
		_, err = io.WriteString(file, item[1])
		require.NoError(t, err)
	}
	require.NoError(t, form.Close())
	req := httptest.NewRequest("POST", path, &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	info, task := submitImage(t, routes, routerOrigin, "task_public", req, 2)
	require.Equal(t, "private-1", task.GetUpstreamTaskID())
	present := func(render string) *httptest.ResponseRecorder {
		t.Helper()
		view, err := service.BuildTaskPluginView(task)
		require.NoError(t, err)
		data, err := common.Marshal(view)
		require.NoError(t, err)
		artifacts, err := driver.RendererArtifacts(p, task, service.BuildTaskArtifactContentURL)
		require.NoError(t, err)
		reply, err := p.Engine.CallMember(t.Context(), "native", render, map[string]any{"artifacts": artifacts}, jsplugin.RawJSON(data))
		require.NoError(t, err)
		out := httptest.NewRecorder()
		ctx, _ := gin.CreateTestContext(out)
		require.NoError(t, middleware.WriteNativeReply(ctx, 200, reply))
		return out
	}
	accepted := present(submit.Route.Render)
	require.Equal(t, 202, accepted.Code)
	assert.Equal(t, "/v1/images/tasks/task_public", accepted.Header().Get("Location"))
	assert.JSONEq(t, `{"task_id":"task_public","status":"queued","poll_url":"/v1/images/tasks/task_public"}`, accepted.Body.String())
	for _, status := range []string{"IN_PROGRESS", "SUCCESS"} {
		// A fresh worker reads only persisted state. The first poll overwrites task.Data.
		worker := driver.New(p)
		worker.Init(info)
		r, err := worker.FetchTask(routerOrigin, "test-key", task, "")
		require.NoError(t, err)
		raw, err := io.ReadAll(r.Body)
		require.NoError(t, r.Body.Close())
		require.NoError(t, err)
		result, err := worker.ParseTaskResult(task, r, raw)
		require.NoError(t, err)
		require.Equal(t, status, result.Status)
		task.Data, task.Status = raw, model.TaskStatus(result.Status)
		out := present(query.Route.Render)
		if status == "IN_PROGRESS" {
			assert.JSONEq(t, `{"task_id":"task_public","status":"processing"}`, out.Body.String())
		} else {
			assert.EqualValues(t, 1, result.UsageFacts["image_count"])
			var reply struct {
				Status string
				Result struct{ Data []struct{ URL string } }
			}
			require.NoError(t, common.Unmarshal(out.Body.Bytes(), &reply))
			assert.Equal(t, "completed", reply.Status)
			require.Len(t, reply.Result.Data, 1)
			link, err := url.Parse(reply.Result.Data[0].URL)
			require.NoError(t, err)
			assert.Equal(t, "https://gateway.example/v1/tasks/task_public/artifacts/image-1/content", link.Scheme+"://"+link.Host+link.Path)
			access := link.Query().Get(service.TaskArtifactAccessQueryParameter)
			assert.True(t, service.VerifyTaskArtifactAccess(access, task.TaskID, "image-1"))
			assert.False(t, service.VerifyTaskArtifactAccess(access, "other-task", "image-1"))
			assert.NotContains(t, out.Body.String(), "private-1")
			assert.NotContains(t, out.Body.String(), "test-key")
		}
	}
	adaptor := driver.New(p)
	adaptor.Init(info)
	content, err := adaptor.BuildContentRequest(t.Context(), task, "image-1", channel.TaskArtifactClientRequest{Method: "GET"})
	require.NoError(t, err)
	assert.Equal(t, "https://cdn.example/img.png", content.URL)
	assert.True(t, content.Credentialless)
	assert.Empty(t, content.Headers)
	assert.EqualValues(t, 1, posts.Load())
	assert.EqualValues(t, 2, polls.Load())
}

func TestRouterTaskEnvelope(t *testing.T) {
	p, routes := loadPlugin(t)
	const upstreamID = "task_0123456789abcdef0123456789abcdef"
	const endpoint = "/v1/images/generations/async"
	mockUpstream(t, func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "Bearer test-key", r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		switch r.Method + " " + r.URL.RequestURI() {
		case "POST " + endpoint:
			_, _ = fmt.Fprintf(w, `{"code":"success","message":"","data":%q}`, upstreamID)
		case "GET /v1/video/generations/" + upstreamID:
			_, _ = fmt.Fprintf(w, `{"code":"success","message":"","data":{"task_id":%q,"status":"SUCCESS","result_url":"https://cdn.example/disk.png"}}`, upstreamID)
		default:
			t.Errorf("unexpected request %s %s", r.Method, r.URL)
			w.WriteHeader(404)
		}
	})
	req := httptest.NewRequest("POST", endpoint, strings.NewReader(`{"model":"gpt-image-2.5-flare-1k","prompt":"disk"}`))
	req.Header.Set("Content-Type", "application/json")
	info, task := submitImage(t, routes, routerOrigin, "task_public", req, 1)
	require.Equal(t, upstreamID, task.GetUpstreamTaskID())
	worker := driver.New(p)
	worker.Init(info)
	resp, err := worker.FetchTask(routerOrigin, "test-key", task, "")
	require.NoError(t, err)
	defer resp.Body.Close()
	data, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	result, err := worker.ParseTaskResult(task, resp, data)
	require.NoError(t, err)
	require.Equal(t, "SUCCESS", result.Status)
	require.EqualValues(t, 1, result.UsageFacts["image_count"])
	task.Status, task.Data = model.TaskStatusSuccess, data
	artifacts, err := worker.ListArtifacts(task)
	require.NoError(t, err)
	require.Len(t, artifacts, 1)
	download, err := worker.BuildContentRequest(t.Context(), task, artifacts[0].Key, channel.TaskArtifactClientRequest{Method: "GET"})
	require.NoError(t, err)
	assert.Equal(t, "https://cdn.example/disk.png", download.URL)
	assert.True(t, download.Credentialless)
	assert.Empty(t, download.Headers)
	view, err := service.BuildTaskPluginView(task)
	require.NoError(t, err)
	raw, err := common.Marshal(view)
	require.NoError(t, err)
	links, err := driver.RendererArtifacts(p, task, service.BuildTaskArtifactContentURL)
	require.NoError(t, err)
	reply, err := p.Engine.CallMember(t.Context(), "native", "status", map[string]any{"artifacts": links}, jsplugin.RawJSON(raw))
	require.NoError(t, err)
	rendered, err := common.Marshal(reply)
	require.NoError(t, err)
	assert.Contains(t, string(rendered), "/v1/tasks/task_public/artifacts/image-1/content")
	assert.NotContains(t, string(rendered), upstreamID)
	assert.NotContains(t, string(rendered), "cdn.example")
	task.PrivateData.UpstreamTaskID = "task_unrelated"
	_, err = worker.BuildContentRequest(t.Context(), task, artifacts[0].Key, channel.TaskArtifactClientRequest{Method: "GET"})
	require.Error(t, err)
	for _, body := range []map[string]any{
		{"code": "error", "data": upstreamID},
		{"code": "success", "data": "task_../unrelated"},
		{"code": "success", "data": "unrelated"},
	} {
		_, err = p.CallParseSubmitResponse(t.Context(), map[string]any{"baseUrl": routerOrigin}, pluginkit.SubmitResponse{StatusCode: 200, Body: body})
		require.Error(t, err)
	}
}

// Submit all six before polling in reverse order to check task isolation.
func TestSixOutstandingGenerations(t *testing.T) {
	p, routes := loadPlugin(t)
	const path = "/v1/images/generations/async"
	var posts atomic.Int32
	mockUpstream(t, func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "Bearer test-key", r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		if r.Method == "POST" && r.URL.Path == path {
			id := fmt.Sprintf("job-%d", posts.Add(1))
			body, err := io.ReadAll(r.Body)
			assert.NoError(t, err)
			assert.JSONEq(t, fmt.Sprintf(`{"model":%q,"prompt":%q,"n":1}`, imageModel, id), string(body))
			w.Header().Set("Location", "/tasks/"+id)
			w.WriteHeader(202)
			_, _ = fmt.Fprintf(w, `{"id":%q}`, id)
			return
		}
		assert.Equal(t, "GET", r.Method)
		assert.EqualValues(t, 6, posts.Load())
		id := strings.TrimPrefix(r.URL.Path, "/tasks/")
		_, _ = fmt.Fprintf(w, `{"task_id":%q,"status":"completed","image_url":"https://cdn.example/%s.png"}`, id, id)
	})
	var tasks [6]*model.Task
	for i := range tasks {
		body := fmt.Sprintf(`{"model":%q,"prompt":"job-%d"}`, imageModel, i+1)
		req := httptest.NewRequest("POST", path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		_, tasks[i] = submitImage(t, routes, routerOrigin, fmt.Sprintf("task_%d", i), req, 1)
	}
	require.EqualValues(t, 6, posts.Load())
	for i := len(tasks) - 1; i >= 0; i-- {
		task := tasks[i]
		worker := driver.New(p)
		worker.Init(&relaycommon.RelayInfo{ChannelMeta: &relaycommon.ChannelMeta{ChannelType: constant.ChannelTypeOpenAI, ChannelBaseUrl: routerOrigin, ApiKey: "test-key"}})
		r, err := worker.FetchTask(routerOrigin, "test-key", task, "")
		require.NoError(t, err)
		data, err := io.ReadAll(r.Body)
		require.NoError(t, r.Body.Close())
		require.NoError(t, err)
		result, err := worker.ParseTaskResult(task, r, data)
		require.NoError(t, err)
		require.Equal(t, "SUCCESS", result.Status)
		task.Status, task.Data = model.TaskStatusSuccess, data
		content, err := worker.BuildContentRequest(t.Context(), task, "image-1", channel.TaskArtifactClientRequest{Method: "GET"})
		require.NoError(t, err)
		assert.Equal(t, fmt.Sprintf("https://cdn.example/job-%d.png", i+1), content.URL)
	}
}

func TestAsyncGenerationAndPolling(t *testing.T) {
	p, routes := loadPlugin(t)
	route, ok := routes.LookupDeclaredRoute("POST", "/v1/images/generations/async")
	require.True(t, ok)
	ctx := t.Context()
	input := map[string]any{"model": imageModel, "prompt": "draw", "output_compression": 0}
	request := jsplugin.RouteRequestContext{Body: map[string]any{"kind": "json", "value": input}}
	decoded, err := p.CallRouteDecode(ctx, 0, route.Route.Decode, request)
	require.NoError(t, err)
	driverCtx := map[string]any{
		"action": decoded.Result["action"], "requestBody": decoded.Result["requestBody"],
		"model": imageModel, "upstreamModel": "gpt-image-2.5-flare-1k",
		"baseUrl": "https://10000router.com/v1/", "apiKey": "test-key",
	}
	req, err := p.CallRequestDescriptor(ctx, "buildSubmitRequest", driverCtx)
	require.NoError(t, err)
	assert.Equal(t, "https://10000router.com/v1/images/generations/async", req.URL)
	assert.Equal(t, "POST", req.Method)
	assert.Equal(t, "Bearer test-key", req.Headers["Authorization"])
	data, err := common.Marshal(req.Body)
	require.NoError(t, err)
	assert.JSONEq(t, `{"model":"gpt-image-2.5-flare-1k","prompt":"draw","output_compression":0,"n":1}`, string(data))

	for _, tc := range []struct{ name, poll, location, fallback, want string }{
		{"location", "", "https://10000router.com/custom/a1", "", "/custom/a1"},
		{"configured", "", "", "/jobs?task_id={task_id}", "/jobs?task_id=a1"},
		{"external fallback", "https://10000router.com.evil.test/jobs/a1", "", "/jobs/{task_id}", "/jobs/a1"},
		{"no path", "", "", "", ""},
		{"other task", "/jobs/another", "", "", ""},
		{"credentials", "/jobs/a1?key=secret", "", "", ""},
		{"scheme relative", "//other.example/jobs/a1", "", "", ""},
		{"traversal", "/jobs/../a1", "", "", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			driverCtx["config"] = map[string]any{"pollPath": tc.fallback}
			parsed, err := p.CallParseSubmitResponse(ctx, driverCtx, pluginkit.SubmitResponse{StatusCode: 202, Headers: map[string][]string{"Location": {tc.location}}, Body: map[string]any{"id": "a1", "poll_url": tc.poll}})
			require.NoError(t, err)
			require.Equal(t, "a1", parsed.TaskID)
			driverCtx["taskId"], driverCtx["state"] = parsed.TaskID, jsplugin.RawJSON(parsed.State)
			poll, err := p.CallRequestDescriptor(ctx, "buildQueryRequest", driverCtx)
			if tc.want == "" {
				require.Error(t, err)
				assert.Empty(t, poll.URL)
				driverCtx["config"] = map[string]any{"pollPath": "/recovered/{task_id}"}
				poll, err = p.CallRequestDescriptor(ctx, "buildQueryRequest", driverCtx)
				tc.want = "/recovered/a1"
			}
			require.NoError(t, err)
			assert.Equal(t, "GET", poll.Method)
			assert.Equal(t, "https://10000router.com"+tc.want, poll.URL)
			assert.Equal(t, "Bearer test-key", poll.Headers["Authorization"])
		})
	}
	driverCtx["config"] = map[string]any{"pollPath": "https://other.example/{task_id}"}
	_, err = p.CallRequestDescriptor(ctx, "buildSubmitRequest", driverCtx)
	require.Error(t, err)
	delete(driverCtx, "config")
	driverCtx["baseUrl"] = "https://provider.example"
	_, err = p.CallRequestDescriptor(ctx, "buildSubmitRequest", driverCtx)
	require.Error(t, err)
	driverCtx["baseUrl"], driverCtx["apiKey"] = "https://10000router.com", ""
	_, err = p.CallRequestDescriptor(ctx, "buildSubmitRequest", driverCtx)
	require.Error(t, err)
	for _, n := range []any{0, -1, 1.5, 129, "1e2", true, []int{2}} {
		input["n"] = n
		_, err = p.CallRouteDecode(ctx, 0, route.Route.Decode, request)
		assert.Error(t, err, "n=%v", n)
	}
	_, err = p.CallRouteDecode(ctx, 0, "edit", jsplugin.RouteRequestContext{Body: map[string]any{
		"kind": "multipart", "fields": map[string][]string{"model": {imageModel}, "prompt": {"edit"}, "n": {"1", "2"}},
		"files": []map[string]any{{"field": "image", "ref": "request_file:image", "size": 1}},
	}})
	assert.Error(t, err)
}

func TestImageResultValidation(t *testing.T) {
	p, _ := loadPlugin(t)
	for _, tc := range []struct {
		response, status string
		count            int
	}{
		{`{"task_id":"x","status":"pending"}`, "QUEUED", 0},
		{`{"task_id":"x","status":"failed","error":{"message":"private"}}`, "FAILURE", 0},
		{`{"task_id":"other","status":"completed","image_url":"https://cdn.example/a"}`, "UNKNOWN", 0},
		{`{"status":"completed","result":{"data":[{"revised_prompt":"x"}]}}`, "UNKNOWN", 0},
		{`{"status":"unsupported"}`, "UNKNOWN", 0},
		{`{"status":"completed","result":{"data":{"b64_json":"YWJj"}}}`, "SUCCESS", 1},
		{`{"status":"completed","result":{"data":[{"url":"https://cdn.example/a"},{"url":"https://cdn.example/b"}],"usage":{"image_count":99}}}`, "SUCCESS", 0},
	} {
		var body any
		require.NoError(t, common.Unmarshal([]byte(tc.response), &body))
		result, err := p.CallParseTaskResult(t.Context(), map[string]any{"taskId": "x"}, body, map[string]any{"status": 200})
		require.NoError(t, err)
		assert.Equal(t, tc.status, result.Status, tc.response)
		assert.NotContains(t, result.Reason, "private")
		facts, err := p.CallUsage(t.Context(), "extractUsageOnComplete", map[string]any{}, map[string]any{"status": result.Status}, body)
		require.NoError(t, err)
		if tc.count > 0 {
			assert.EqualValues(t, tc.count, facts["image_count"])
		} else {
			assert.Empty(t, facts, tc.response)
		}
	}
}
