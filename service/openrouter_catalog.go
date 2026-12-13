package service

import (
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/shopspring/decimal"
)

const OpenRouterOption = "OpenRouterCatalog"

type OpenRouterCatalog struct {
	TokenID int               `json:"token_id"`
	Models  []OpenRouterModel `json:"models"`
}

type OpenRouterModel struct {
	ID            string `json:"id"`
	Group         string `json:"group"`
	Enabled       bool   `json:"enabled"`
	Created       int64  `json:"created"`
	Context       int    `json:"context"`
	Output        int    `json:"output"`
	Country       string `json:"country"`
	HuggingFaceID string `json:"hugging_face_id,omitempty"`
}

type OpenRouterOffer struct {
	OpenRouterModel
	OpenRouterRates
	WeekdayPeak *OpenRouterRates
}

type OpenRouterRates struct {
	Prompt, Completion, Cached, ImplicitRead, Write, WriteHour string
}

var countryCode = regexp.MustCompile(`^[A-Z]{2}$`)

func ParseOpenRouterCatalog(raw string) (OpenRouterCatalog, bool) {
	var cfg OpenRouterCatalog
	if common.UnmarshalJsonStr(raw, &cfg) != nil || cfg.TokenID < 0 || cfg.Models == nil || len(cfg.Models) > 500 {
		return OpenRouterCatalog{}, false
	}
	seen := make(map[string]bool)
	for _, m := range cfg.Models {
		if strings.TrimSpace(m.ID) == "" || seen[m.ID] || m.Group == "" || m.Group == "auto" || m.Created <= 0 || m.Output <= 0 || m.Context < m.Output || (m.Country != "" && !countryCode.MatchString(m.Country)) {
			return OpenRouterCatalog{}, false
		}
		seen[m.ID] = true
	}
	return cfg, true
}

// Keep ordinary API requests independent of price refreshes. Each settings
// revision owns its own cache, so an old refresh cannot republish removed IDs.
type catalogSnapshot struct {
	raw string
	OpenRouterCatalog
	mu     sync.Mutex
	minute int64
	offers []OpenRouterOffer
}

var currentCatalog atomic.Pointer[catalogSnapshot]
var emptyCatalog = &catalogSnapshot{}

func CurrentOpenRouterCatalog() *catalogSnapshot {
	common.OptionMapRWMutex.RLock()
	raw := common.OptionMap[OpenRouterOption]
	common.OptionMapRWMutex.RUnlock()
	if raw == "" {
		return emptyCatalog
	}
	if snapshot := currentCatalog.Load(); snapshot != nil && snapshot.raw == raw {
		return snapshot
	}
	cfg, ok := ParseOpenRouterCatalog(raw)
	if !ok {
		return emptyCatalog
	}
	snapshot := &catalogSnapshot{raw: raw, OpenRouterCatalog: cfg}
	currentCatalog.Store(snapshot)
	return snapshot
}

func (s *catalogSnapshot) Offers() []OpenRouterOffer {
	if len(s.Models) == 0 {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	minute := time.Now().Unix() / 60
	if minute != s.minute {
		s.offers = OpenRouterOffers(s.OpenRouterCatalog)
		s.minute = minute
	}
	return s.offers
}

func OpenRouterOffers(cfg OpenRouterCatalog) []OpenRouterOffer {
	var offers []OpenRouterOffer
	if !slices.ContainsFunc(cfg.Models, func(m OpenRouterModel) bool { return m.Enabled }) {
		return nil
	}
	pricing := make(map[string]model.Pricing)
	for _, p := range model.GetPricing() {
		pricing[p.ModelName] = p
	}
	ratios := ratio_setting.GetGroupRatioCopy()
	for _, m := range cfg.Models {
		if !m.Enabled {
			continue
		}
		p, ok := pricing[m.ID]
		if !ok || !slices.Contains(p.EnableGroup, m.Group) || !slices.Contains(p.SupportedEndpointTypes, constant.EndpointTypeOpenAI) {
			continue
		}
		if offer, ok := OpenRouterQuote(m, p, ratios[m.Group]); ok {
			offers = append(offers, offer)
		}
	}
	return offers
}

// Accept only pricing shapes that have an unambiguous catalog representation.
// The billing engine still evaluates each price from the configured expression.
const (
	priceNumber  = `[0-9]+(?:\.[0-9]+)?`
	explicitRead = `has(param("messages"), "cache_control") || has(param("system"), "cache_control")`
	hourWrite    = `cc > 0 && cc1h == 0 && ((param("messages") == nil && param("input") != nil && param("prompt_cache_options.ttl") == "1h") || (param("messages.#.content|@flatten|@reverse|#(cache_control.type==\"ephemeral\").cache_control.ttl") == "1h" && (param("prompt_cache_options.ttl") == nil || param("prompt_cache_options.ttl") == "1h")))`
	weekdayPeak  = `weekday("Asia/Shanghai") >= 1 && weekday("Asia/Shanghai") <= 5 && ((hour("Asia/Shanghai") >= 9 && hour("Asia/Shanghai") < 12) || (hour("Asia/Shanghai") >= 14 && hour("Asia/Shanghai") < 18))`
)

var (
	textTerm = `(?:(?:p|cr|c|cc|cc1h)\s*\*\s*` + priceNumber +
		`|(?:cr \* \(` + regexp.QuoteMeta(explicitRead) + `|cc \* \(` + regexp.QuoteMeta(hourWrite) + `) \? ` + priceNumber + ` : ` + priceNumber + `\))`
	textTier       = regexp.MustCompile(`^tier\(\s*"[^"]+"\s*,\s*` + textTerm + `(?:\s*\+\s*` + textTerm + `)*\s*\)$`)
	shortContext   = regexp.MustCompile(`^len\s*<=\s*([0-9]+)$`)
	clockCondition = regexp.MustCompile(`^(?:(?:weekday|hour|minute|month|day)\("[A-Za-z_/+-]+"\)|[\s0-9()<>!=&|])+$`)
)

func OpenRouterQuote(m OpenRouterModel, p model.Pricing, ratio float64) (OpenRouterOffer, bool) {
	offer := OpenRouterOffer{OpenRouterModel: m}
	if ratio <= 0 || math.IsInf(ratio, 0) || math.IsNaN(ratio) {
		return offer, false
	}
	scale := decimal.NewFromFloat(ratio)
	if p.BillingMode == "tiered_expr" {
		_, expr := billingexpr.ParseExprVersion(p.BillingExpr)
		expr = strings.TrimSpace(expr)
		scale = scale.Shift(-6)
		if !textTier.MatchString(expr) {
			first, rest, found := strings.Cut(expr, "?")
			a, b, ok := strings.Cut(rest, ":")
			first, a, b = strings.TrimSpace(first), strings.TrimSpace(a), strings.TrimSpace(b)
			if !found || !ok || !textTier.MatchString(a) || !textTier.MatchString(b) {
				return offer, false
			}
			if match := shortContext.FindStringSubmatch(first); match != nil {
				// Never advertise a single rate across a long-context threshold.
				limit, err := strconv.Atoi(match[1])
				if err != nil || m.Context <= 0 || m.Context > limit {
					return offer, false
				}
				expr = a
			} else if first == weekdayPeak {
				peak, ok := openRouterTierRates(a, scale)
				if !ok || peak.Write != "" || peak.WriteHour != "" {
					return offer, false
				}
				offer.WeekdayPeak = &peak
				expr = b
			} else if !clockCondition.MatchString(first) {
				return offer, false
			}
		}
		rates, ok := openRouterTierRates(expr, scale)
		offer.OpenRouterRates = rates
		return offer, ok
	}
	if p.QuotaType != 0 || p.BillingMode != "" || p.CreateCacheRatio != nil || common.QuotaPerUnit <= 0 {
		return offer, false
	}
	if _, ok, _ := ratio_setting.GetModelRatio(m.ID); !ok {
		return offer, false
	}
	input, output := p.ModelRatio, p.ModelRatio*p.CompletionRatio
	var cache float64
	if p.CacheRatio != nil {
		cache = input * *p.CacheRatio
	}
	scale = scale.DivRound(decimal.NewFromFloat(common.QuotaPerUnit), 24)
	for _, v := range []float64{input, output, cache} {
		if v < 0 || math.IsInf(v, 0) || math.IsNaN(v) {
			return offer, false
		}
	}
	if input == 0 || output == 0 {
		return offer, false
	}
	offer.Prompt = scale.Mul(decimal.NewFromFloat(input)).String()
	offer.Completion = scale.Mul(decimal.NewFromFloat(output)).String()
	if p.CacheRatio != nil {
		offer.Cached = scale.Mul(decimal.NewFromFloat(cache)).String()
	}
	return offer, true
}

func openRouterTierRates(expr string, scale decimal.Decimal) (OpenRouterRates, bool) {
	var rates OpenRouterRates
	var tier string
	explicit := []byte(`{"messages":[{"content":[{"cache_control":{"type":"ephemeral"}}]}]}`)
	hour := []byte(`{"messages":[{"content":[{"cache_control":{"type":"ephemeral","ttl":"1h"}}]}]}`)
	var hourPrice string
	used := billingexpr.UsedVars(expr)
	for _, item := range []struct {
		enabled bool
		field   *string
		params  billingexpr.TokenParams
		body    []byte
	}{
		{true, &rates.Prompt, billingexpr.TokenParams{P: 1}, nil},
		{true, &rates.Completion, billingexpr.TokenParams{C: 1}, nil},
		{used["cr"], &rates.Cached, billingexpr.TokenParams{CR: 1}, explicit},
		{strings.Contains(expr, explicitRead), &rates.ImplicitRead, billingexpr.TokenParams{CR: 1}, nil},
		{used["cc"], &rates.Write, billingexpr.TokenParams{CC: 1}, explicit},
		{used["cc1h"], &rates.WriteHour, billingexpr.TokenParams{CC1h: 1}, hour},
		{strings.Contains(expr, hourWrite), &hourPrice, billingexpr.TokenParams{CC: 1}, hour},
	} {
		if !item.enabled {
			continue
		}
		cost, trace, err := billingexpr.RunExprWithRequest(expr, item.params, billingexpr.RequestInput{Body: item.body})
		if err != nil || cost < 0 || math.IsInf(cost, 0) || math.IsNaN(cost) || (tier != "" && tier != trace.MatchedTier) {
			return rates, false
		}
		tier = trace.MatchedTier
		*item.field = scale.Mul(decimal.NewFromFloat(cost)).String()
	}
	return rates, rates.Prompt != "0" && rates.Completion != "0" && (hourPrice == "" || hourPrice == rates.WriteHour)
}

// Only an auto-group token may switch between explicitly listed, usable groups.
// A fixed-group token and any user-specific discount remain authoritative.
func OpenRouterGroupAllowed(token *model.Token, userGroup string, o OpenRouterOffer) bool {
	group := token.Group
	if group == "" {
		group = userGroup
	}
	if group == "auto" {
		groups := GetUserAutoGroup(userGroup)
		if token.AutoGroups != "" {
			selected, err := token.GetAutoGroups()
			if err != nil {
				return false
			}
			groups = FilterUserTokenAutoGroups(userGroup, selected)
		}
		if !slices.Contains(groups, o.Group) {
			return false
		}
	} else if group != o.Group {
		return false
	}
	return GroupInUserUsableGroups(userGroup, o.Group) && GetUserGroupRatio(userGroup, o.Group) == ratio_setting.GetGroupRatio(o.Group)
}
