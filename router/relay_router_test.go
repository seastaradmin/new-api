package router

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/plugins"
	"github.com/QuantumNous/new-api/service"
	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/go-redis/redis/v8"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestListModelsSupportsOpenAIAndGeminiAuthentication(t *testing.T) {
	setupRelayRouterTestDB(t)

	user := model.User{
		Username: "models-user",
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    100,
	}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{
		UserId:         user.Id,
		Key:            "modelstestkey",
		Status:         common.TokenStatusEnabled,
		ExpiredTime:    -1,
		UnlimitedQuota: true,
	}).Error)

	engine := gin.New()
	SetRelayRouter(engine)

	tests := []struct {
		name           string
		path           string
		headerName     string
		expectedObject string
		expectedField  string
	}{
		{
			name:           "OpenAI bearer token",
			path:           "/v1/models",
			headerName:     "Authorization",
			expectedObject: "list",
			expectedField:  "data",
		},
		{
			name:          "Gemini API key header",
			path:          "/v1/models",
			headerName:    "x-goog-api-key",
			expectedField: "models",
		},
		{
			name:          "Gemini API key query",
			path:          "/v1/models?key=modelstestkey",
			expectedField: "models",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			if test.headerName != "" {
				value := "modelstestkey"
				if test.headerName == "Authorization" {
					value = "Bearer " + value
				}
				request.Header.Set(test.headerName, value)
			}

			engine.ServeHTTP(recorder, request)

			require.Equal(t, http.StatusOK, recorder.Code)
			var payload map[string]any
			require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
			assert.Contains(t, payload, test.expectedField)
			assert.NotContains(t, payload, "error")
			if test.expectedObject != "" {
				assert.Equal(t, test.expectedObject, payload["object"])
			}
		})
	}
}

func TestGeminiRelayHandsLongRunningPredictionToPluginRoute(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	user := model.User{Username: "veo-user", Status: common.UserStatusEnabled, Group: "default", Quota: 100}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{UserId: user.Id, Key: "veotestkey", Status: common.TokenStatusEnabled, ExpiredTime: -1, UnlimitedQuota: true}).Error)

	engine := gin.New()
	SetRelayRouter(engine)
	source, err := plugins.Source("google")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	_, err = registry.RegisterFactory(source, jsplugin.Options{Key: "google"})
	require.NoError(t, err)
	// The plugin route authenticates as in production, then names itself.
	handlers := func(generation *jsplugin.RoutingGeneration, group jsplugin.RouteGroup) []gin.HandlerFunc {
		production := productionPluginRouteHandlers(generation, group)
		return []gin.HandlerFunc{production[0], production[1], production[2], func(c *gin.Context) {
			c.String(http.StatusOK, "plugin %s for user %d", group.Bindings[0].Plugin.Meta.Key, c.GetInt("id"))
		}}
	}
	require.NoError(t, registry.SetGenerationPreparer(newPluginGenerationBuilder(engine.Routes(), nil, handlers).prepare))
	require.Empty(t, registry.RoutingErrors())
	previousRegistry := defaultPluginDispatcher.registry
	defaultPluginDispatcher.registry = registry
	t.Cleanup(func() { defaultPluginDispatcher.registry = previousRegistry })
	engine.NoRoute(defaultPluginDispatcher.dispatch)

	for _, testCase := range []struct {
		method   string
		path     string
		toPlugin bool
	}{
		{method: http.MethodPost, path: "/v1beta/models/veo-3.1-generate-preview:predictLongRunning", toPlugin: true},
		{method: http.MethodGet, path: "/v1beta/models/veo-3.1-generate-preview/operations/task_sample", toPlugin: true},
		{method: http.MethodPost, path: "/v1beta/models/gemini-2.5-flash:generateContent"},
	} {
		t.Run(testCase.path, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, strings.NewReader(`{}`))
			request.Header.Set("x-goog-api-key", "veotestkey")
			recorder := httptest.NewRecorder()
			engine.ServeHTTP(recorder, request)

			if testCase.toPlugin {
				assert.Equal(t, fmt.Sprintf("plugin google for user %d", user.Id), recorder.Body.String())
				return
			}
			// The relay looks for a Gemini channel serving the model; there is none.
			assert.Equal(t, http.StatusNotFound, recorder.Code)
			assert.Contains(t, recorder.Body.String(), `"code":"model_not_found"`)
		})
	}
}

func setupRelayRouterTestDB(t *testing.T) {
	t.Helper()

	gin.SetMode(gin.TestMode)
	originalIsMasterNode := common.IsMasterNode
	originalRedisEnabled := common.RedisEnabled
	originalSQLitePath := common.SQLitePath
	originalMainDatabaseType := common.MainDatabaseType()
	originalLogDatabaseType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	common.IsMasterNode = false
	common.RedisEnabled = false
	common.SQLitePath = fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	require.NoError(t, os.Setenv("SQL_DSN", "local"))
	require.NoError(t, model.InitDB())
	model.LOG_DB = model.DB
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.Token{}, &model.Ability{}))

	t.Cleanup(func() {
		if sqlDB, err := model.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
		common.IsMasterNode = originalIsMasterNode
		common.RedisEnabled = originalRedisEnabled
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDatabaseType, originalLogDatabaseType)
		if hadSQLDSN {
			require.NoError(t, os.Setenv("SQL_DSN", originalSQLDSN))
		} else {
			require.NoError(t, os.Unsetenv("SQL_DSN"))
		}
	})
}

func TestOpenRouterModels(t *testing.T) {
	require.NoError(t, i18n.Init())
	setupRelayRouterTestDB(t)
	require.NoError(t, model.DB.AutoMigrate(&model.Channel{}, &model.Model{}, &model.Vendor{}, &model.Option{}))
	model.InvalidatePricingCache()
	t.Cleanup(model.InvalidatePricingCache)
	require.NoError(t, model.DB.Create(&model.Channel{Id: 123, Type: constant.ChannelTypeOpenAI, Name: "private", Status: common.ChannelStatusEnabled}).Error)
	const id = "deepseek-v4-flash"
	require.NoError(t, model.DB.Create(&model.Ability{ChannelId: 123, Model: id, Group: "default", Enabled: true}).Error)
	user := model.User{Username: "catalog-user", Status: common.UserStatusEnabled, Group: "default", Quota: 100}
	require.NoError(t, model.DB.Create(&user).Error)
	token := model.Token{UserId: user.Id, Key: "catalogtest", Status: common.TokenStatusEnabled, ExpiredTime: -1, UnlimitedQuota: true}
	require.NoError(t, model.DB.Create(&token).Error)
	previous := common.OptionMap
	common.OptionMap = map[string]string{}
	t.Cleanup(func() { common.OptionMap = previous })
	r := gin.New()
	SetApiRouter(r)
	r.POST("/v1/chat/completions", middleware.TokenAuth(), func(c *gin.Context) { c.Status(204) })
	r.GET("/v1/models", middleware.TokenAuth(), func(c *gin.Context) { c.Status(204) })
	request := func(method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if path != "/api/openrouter/models" {
			req.Header.Set("Authorization", "Bearer catalogtest")
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w
	}
	const endpoint = "/api/openrouter/models"
	assert.JSONEq(t, `{"data":[]}`, request("GET", endpoint, "").Body.String())
	assert.Equal(t, 204, request("GET", "/v1/models", "").Code)
	const listing = `{"id":"deepseek-v4-flash","group":"default","context":8192,"output":1024,"country":"SG","created":1700000000,"enabled":true}`
	raw := fmt.Sprintf(`{"token_id":%d,"models":[%s]}`, token.Id, listing)
	// Exercise the same option handler the root dashboard uses.
	r.PUT("/settings", controller.UpdateOption)
	optionBody, err := common.Marshal(gin.H{"key": service.OpenRouterOption, "value": raw})
	require.NoError(t, err)
	saved := request("PUT", "/settings", string(optionBody))
	require.JSONEq(t, `{"success":true,"message":""}`, saved.Body.String())
	var stored model.Option
	require.NoError(t, model.DB.Where(&model.Option{Key: service.OpenRouterOption}).First(&stored).Error)
	assert.JSONEq(t, raw, stored.Value)
	response := request("GET", endpoint, "")
	require.Equal(t, 200, response.Code)
	var payload struct {
		Data []map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(response.Body.Bytes(), &payload))
	require.Len(t, payload.Data, 1)
	assert.Equal(t, id, payload.Data[0]["id"])
	assert.Contains(t, response.Body.String(), `"country_code":"SG"`)
	common.OptionMap[service.OpenRouterOption] = strings.Replace(raw, `"SG"`, `""`, 1)
	response = request("GET", endpoint, "")
	assert.Contains(t, response.Body.String(), id)
	assert.NotContains(t, response.Body.String(), "datacenters")
	assert.Contains(t, response.Body.String(), `"utc_start":100`)
	assert.Contains(t, response.Body.String(), `"utc_end":1000`)
	assert.NotContains(t, response.Body.String(), "private")
	assert.NotContains(t, response.Body.String(), "default")
	assert.NotContains(t, response.Body.String(), "token_id")
	assert.Equal(t, 403, request("GET", "/v1/models", "").Code)
	assert.Equal(t, 403, request("POST", "/v1/chat/completions", `{"model":"not-listed"}`).Code)
	assert.Equal(t, 204, request("POST", "/v1/chat/completions", `{"model":"deepseek-v4-flash"}`).Code)
	common.OptionMap[service.OpenRouterOption] = strings.Replace(raw, "true", "false", 1)
	assert.JSONEq(t, `{"data":[]}`, request("GET", endpoint, "").Body.String())
	assert.Equal(t, 403, request("POST", "/v1/chat/completions", `{"model":"deepseek-v4-flash"}`).Code)
	common.OptionMap[service.OpenRouterOption] = raw
	require.NoError(t, model.DB.Model(&token).Update("expired_time", 1).Error)
	assert.Equal(t, 401, request("POST", "/v1/chat/completions", `{"model":"deepseek-v4-flash"}`).Code)
	_, ok := service.ParseOpenRouterCatalog(strings.Replace(raw, listing, listing+","+listing, 1))
	assert.False(t, ok)
}

func TestOpenRouterPublicPrices(t *testing.T) {
	p := model.Pricing{BillingMode: "tiered_expr", BillingExpr: `tier("standard", p * 0.3 + cr * 0.006 + c * 1.2)`}
	offer, ok := service.OpenRouterQuote(service.OpenRouterModel{}, p, 0.525)
	require.True(t, ok)
	assert.Equal(t, "0.0000001575", offer.Prompt)
	assert.Equal(t, "0.00000063", offer.Completion)
	assert.Equal(t, "0.00000000315", offer.Cached)
	p.BillingExpr = `tier("base", p * 1 + c * 4 + cr * (has(param("messages"), "cache_control") || has(param("system"), "cache_control") ? 0.1 : 0.2) + cc * 1.25 + cc1h * 2)`
	offer, ok = service.OpenRouterQuote(service.OpenRouterModel{}, p, 0.6)
	require.True(t, ok)
	assert.Equal(t, "0.00000006", offer.Cached)
	assert.Equal(t, "0.00000012", offer.ImplicitRead)
	assert.Equal(t, "0.00000075", offer.Write)
	assert.Equal(t, "0.0000012", offer.WriteHour)
	p.BillingExpr = strings.Replace(p.BillingExpr, "cache_control", "other_condition", 1)
	_, ok = service.OpenRouterQuote(service.OpenRouterModel{}, p, 0.6)
	assert.False(t, ok)
	p.BillingExpr = `len <= 256000 ? tier("standard", p * 1 + c * 2 + cc * 1.25) : tier("long", p * 3 + c * 6 + cc * 3.75)`
	offer, ok = service.OpenRouterQuote(service.OpenRouterModel{Context: 256000}, p, 0.6)
	require.True(t, ok)
	assert.Equal(t, "0.0000006", offer.Prompt)
	_, ok = service.OpenRouterQuote(service.OpenRouterModel{Context: 256001}, p, 0.6)
	assert.False(t, ok)
	p.BillingExpr = `len > 500 ? tier("long", p * 9 + c * 10) : tier("short", p * 2 + c * 3)`
	_, ok = service.OpenRouterQuote(service.OpenRouterModel{}, p, 1)
	assert.False(t, ok)
}

func TestOpenRouterRateLimit(t *testing.T) {
	previousEnabled, previousClient := common.RedisEnabled, common.RDB
	client := redis.NewClient(&redis.Options{Addr: miniredis.RunT(t).Addr()})
	common.RedisEnabled, common.RDB = true, client
	t.Cleanup(func() { common.RedisEnabled, common.RDB = previousEnabled, previousClient; _ = client.Close() })
	r := gin.New()
	SetApiRouter(r)
	for i := range 61 {
		req := httptest.NewRequest(http.MethodGet, "/api/openrouter/models", nil)
		req.RemoteAddr = "192.0.2.97:1234"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if i < 60 {
			require.Equal(t, http.StatusOK, w.Code)
			continue
		}
		assert.Equal(t, http.StatusTooManyRequests, w.Code)
		assert.NotEmpty(t, w.Header().Get("Retry-After"))
	}
}
