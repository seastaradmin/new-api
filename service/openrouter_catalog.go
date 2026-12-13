package service

import (
	"math"
	"regexp"
	"slices"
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
	Prompt, Completion, Cached string
}

var countryCode = regexp.MustCompile(`^[A-Z]{2}$`)

func ParseOpenRouterCatalog(raw string) (OpenRouterCatalog, bool) {
	var cfg OpenRouterCatalog
	if common.UnmarshalJsonStr(raw, &cfg) != nil || cfg.TokenID < 0 || cfg.Models == nil || len(cfg.Models) > 500 {
		return OpenRouterCatalog{}, false
	}
	seen := make(map[string]bool)
	for _, m := range cfg.Models {
		if strings.TrimSpace(m.ID) == "" || seen[m.ID] || m.Group == "" || m.Group == "auto" || m.Created <= 0 || m.Output <= 0 || m.Context < m.Output || !countryCode.MatchString(m.Country) {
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

// A single quote is valid only for linear text prices. Never flatten context,
// per-request or multimodal tiers to an arbitrary sample price.
const textTerm = `(?:p|cr|c)\s*\*\s*[0-9]+(?:\.[0-9]+)?`

var textTier = regexp.MustCompile(`^tier\(\s*"[^"]+"\s*,\s*` + textTerm + `(?:\s*\+\s*` + textTerm + `)*\s*\)$`)
var cachedTerm = regexp.MustCompile(`\bcr\s*\*`)
var clockCondition = regexp.MustCompile(`^(?:(?:weekday|hour|minute|month|day)\("[A-Za-z_/+-]+"\)|[\s0-9()<>!=&|])+$`)

func OpenRouterQuote(m OpenRouterModel, p model.Pricing, ratio float64) (OpenRouterOffer, bool) {
	offer := OpenRouterOffer{OpenRouterModel: m}
	if ratio <= 0 || math.IsInf(ratio, 0) || math.IsNaN(ratio) {
		return offer, false
	}
	var input, output, cache float64
	var cached bool
	scale := decimal.NewFromFloat(ratio)
	if p.BillingMode == "tiered_expr" {
		_, expr := billingexpr.ParseExprVersion(p.BillingExpr)
		first, rest, timed := strings.Cut(expr, "?")
		if timed {
			a, b, ok := strings.Cut(rest, ":")
			if !ok || !clockCondition.MatchString(first) || !textTier.MatchString(strings.TrimSpace(a)) || !textTier.MatchString(strings.TrimSpace(b)) {
				return offer, false
			}
		} else if !textTier.MatchString(strings.TrimSpace(first)) {
			return offer, false
		}
		var tier string
		for i, v := range []billingexpr.TokenParams{{P: 1}, {C: 1}, {CR: 1}} {
			cost, trace, err := billingexpr.RunExpr(p.BillingExpr, v)
			if err != nil || i > 0 && tier != trace.MatchedTier {
				return offer, false
			}
			tier = trace.MatchedTier
			switch i {
			case 0:
				input = cost
			case 1:
				output = cost
			case 2:
				cache = cost
			}
		}
		cached = cachedTerm.MatchString(expr)
		scale = scale.Shift(-6)
	} else {
		if p.QuotaType != 0 || p.BillingMode != "" || p.CreateCacheRatio != nil || common.QuotaPerUnit <= 0 {
			return offer, false
		}
		if _, ok, _ := ratio_setting.GetModelRatio(m.ID); !ok {
			return offer, false
		}
		input, output = p.ModelRatio, p.ModelRatio*p.CompletionRatio
		if p.CacheRatio != nil {
			cached = true
			cache = input * *p.CacheRatio
		}
		scale = scale.DivRound(decimal.NewFromFloat(common.QuotaPerUnit), 24)
	}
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
	if cached {
		offer.Cached = scale.Mul(decimal.NewFromFloat(cache)).String()
	}
	return offer, true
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
